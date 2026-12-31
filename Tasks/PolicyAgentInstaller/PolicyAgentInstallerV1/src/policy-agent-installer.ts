import tasks = require('azure-pipelines-task-lib/task');
import tools = require('azure-pipelines-tool-lib/tool');
import path = require('path');
import os = require('os');
import fs = require('fs');

import { randomUUID as uuidV4 } from 'crypto';
import { fetchJson, fetchText, fetchTextAllow404, downloadToFile, DOWNLOAD_TIMEOUT_MS } from './http-client';
import { getBoolInputDefaultTrue, readUrlInput } from '@4cloudguru/pipeline-task-ado';
import { verifyGpgSignature } from './gpg-verifier';
import { retryAsync, parseAllowedHosts, assertEgressHostAllowed, EgressHostMessages, validateUrlPathSegment, assertPlainUrlBase, VerificationFailure, discardArtifactOnFailure, extractUrlTokenSecrets, redactUrl, scrubSecretsFromMessage, redactUrlUserInfo } from '@4cloudguru/pipeline-task-core';
import { maskOperatorUrlCredentials, resolveVersionFromRegistry } from './registry-version-resolver';
import { getPlatformString, hashFile, verifySha256, writeCacheIntegrityMarker, verifyCachedTool, removeOtherFiles, admitReverifiedTool, removeCacheIntegrityMarker, CacheRequirement } from './tool-integrity';
import { isSourceUnreachable, reworded } from './fetch-errors';
// Re-exported so this module's public surface is unchanged by the move to the
// shared copy: existing importers and tests keep resolving them here (#996).
export { getPlatformString, verifySha256, writeCacheIntegrityMarker, verifyCachedTool } from './tool-integrity';

// The package does not import the ADO task lib, so the discard's log line is wired here.
const discardLog = { debug: (message: string) => tasks.debug(message) };

/**
 * Localized rejection text for the egress authorization applied to a download
 * destination. assertEgressHostAllowed() itself carries no azure-pipelines-task-lib
 * dependency (it is shared verbatim with the sibling packer extension), so each
 * call site supplies its own message factories naming the offending host and the
 * applicable allowlist input.
 */
const REGISTRY_EGRESS_MESSAGES: EgressHostMessages = {
    notAllowed: (hostname, allowedHosts) => tasks.loc("RegistryDownloadHostNotAllowed", hostname, allowedHosts),
    isPrivate: (hostname) => tasks.loc("RegistryDownloadHostIsPrivate", hostname),
};

const MIRROR_EGRESS_MESSAGES: EgressHostMessages = {
    notAllowed: (hostname, allowedHosts) => tasks.loc("MirrorDownloadHostNotAllowed", hostname, allowedHosts),
    isPrivate: (hostname) => tasks.loc("MirrorDownloadHostIsPrivate", hostname),
};


const isWindows = os.type().match(/^Win/);

/**
 * Bounded retry for the binary download itself (#78): tools.downloadTool performs a
 * single HTTP GET with no retry of its own, so a single transient blip during the
 * largest and slowest fetch of the install failed the whole task. The metadata and
 * checksum fetches already retry inside http-client.ts. Verification is deliberately
 * OUTSIDE the retry -- a checksum or signature failure is deterministic and must
 * never be repeated.
 */
const DOWNLOAD_RETRY = { retries: 2, baseDelayMs: 250, maxBackoffMs: 2000 };

/**
 * The agents HashiCorp publishes: a zip on releases.hashicorp.com named
 * `<agent>_<version>_<os>_<arch>.zip`, beside a GPG-signed SHA256SUMS, with the
 * latest version on the checkpoint API under the same product name. Everything
 * else this task installs is OPA, a raw binary from GitHub releases.
 *
 * `tfpolicy-plugin` is the engine Terraform itself launches for Terraform Policy
 * (`terraform plan -policies=...`, Terraform 1.17+); it is not run directly.
 * `tfpolicy` is Terraform Policy's own CLI, which validates and tests policies
 * (PipelineTerraformPolicyCheck `mode: test`).
 */
const HASHICORP_AGENTS: ReadonlyMap<string, string> = new Map([
    ["sentinel", "Sentinel"],
    ["tfpolicy-plugin", "tfpolicy-plugin"],
    ["tfpolicy", "tfpolicy"],
]);

/**
 * `verified`: the checksum matched. `signed`: that checksum was covered by a valid signature.
 * `sha256`: the matching checksum, when the download is the executable itself (OPA).
 */
interface Artifact { path: string; verified: boolean; signed: boolean; sha256?: string }

/** Terraform reads the path of its policy engine from this variable. */
export const TERRAFORM_POLICY_PLUGIN_AGENT = "tfpolicy-plugin";

function isHashicorpAgent(agent: string): boolean {
    return HASHICORP_AGENTS.has(agent);
}

/**
 * Downloads the requested policy agent (Sentinel, tfpolicy-plugin or OPA),
 * verifies it, caches it via the tool cache, and returns the path to the
 * executable. The HashiCorp agents ship as a GPG-signed zip on
 * releases.hashicorp.com; OPA ships as a raw, sha256-verified binary on GitHub
 * releases. All also support a private registry and custom mirror source.
 */
export async function downloadPolicyAgent(inputVersion: string): Promise<string> {
    const agent = tasks.getInput("policyAgent") || "opa";
    const downloadSource = tasks.getInput("downloadSource") || "official";

    // requireGpgSignature's task.json visibleRule hides it in the UI unless
    // policyAgent=sentinel, but that rule is UI-only -- a YAML pipeline (or a
    // template) can still set it for policyAgent=opa, where it is never read
    // on any code path (OPA has no GPG anchor on any source). Silent, not
    // wrong: nothing breaks, but an operator who set it believing it does
    // something gets no signal that it doesn't (#1030).
    //
    // This used to probe `getInput(...) !== undefined`, reasoning that presence
    // of the key was what mattered. That probe is only valid for an input whose
    // declared defaultValue is empty. requireGpgSignature declares "true", and
    // the agent materializes every declared default into INPUT_* before the task
    // runs, so the input was ALWAYS present and this warned on 100% of OPA
    // installs -- including the shipped default configuration, where the
    // operator had set nothing at all.
    //
    // The original intent -- "did the operator touch this?" -- is not
    // expressible: ADO hands the task one string and erases the difference
    // between "unset, default materialized" and "explicitly set to the default".
    // A DEVIATION from the declared default is the only explicit set that
    // remains detectable, and it is also the one worth reporting: `false` on OPA
    // means an operator tried to switch off something that was never on. Setting
    // it to `true` on OPA is equally inert but indistinguishable from the
    // default, so it goes unreported -- the honest limit of this check.
    const declaredRequireGpgDefault = "true";
    const rawRequireGpg = tasks.getInput("requireGpgSignature", false);
    if (agent === "opa" && rawRequireGpg !== undefined && rawRequireGpg.toLowerCase() !== declaredRequireGpgDefault) {
        tasks.warning(tasks.loc("SignatureToggleInertForAgent", "requireGpgSignature", agent));
    }

    const resolvedVersion = await resolveVersion(agent, downloadSource, inputVersion);
    const version = tools.cleanVersion(resolvedVersion);
    if (!version) {
        throw new Error(tasks.loc("InputVersionNotValidSemanticVersion", resolvedVersion));
    }

    let cachedToolPath = tools.findLocalTool(agent, version);
    const cacheHit = !!cachedToolPath;

    let artifact: Artifact | undefined;
    if (!cachedToolPath) {
        artifact = await downloadArtifact(agent, downloadSource, version);

        const exeName = agent + getExecutableExtension();
        if (isHashicorpAgent(agent)) {
            // HashiCorp agents are distributed as a zip archive.
            const toolDir = await tools.extractZip(artifact.path);
            removeOtherFiles(toolDir, exeName);
            cachedToolPath = await tools.cacheDir(toolDir, agent, version);
        } else {
            // OPA is distributed as a single raw binary.
            cachedToolPath = await tools.cacheFile(artifact.path, exeName, agent, version);
        }
    } else {
        tasks.setVariable('policyAgentDownloadedFrom', 'cache');
    }

    const exePath = findExecutable(cachedToolPath, agent);
    if (!exePath) {
        throw new Error(tasks.loc("PolicyAgentNotFoundInFolder", cachedToolPath));
    }

    if (!isWindows) {
        fs.chmodSync(exePath, "755");
    }

    const requirement = cacheRequirement(agent, downloadSource);
    if (cacheHit) {
        // A version cached by a possibly-earlier job on this (potentially persistent,
        // self-hosted) agent is being reused without re-running the verification this
        // job demands. Re-verify against the local integrity marker recorded when it
        // was originally downloaded and verified — see verifyCachedTool — and, when
        // it does not show the verification this job requires (no marker, or one left by
        // a job with a weaker requirement or another source), re-verify against a freshly
        // downloaded, verified release.
        //
        // forceOnlineReverification (default false) escalates even on a marker PASS:
        // the marker lives in the same tool cache as the executable (see verifyCachedTool's
        // trust-boundary note), so an operator who does not trust that boundary on a
        // given agent can require the online check unconditionally instead.
        const forceReverify = tasks.getBoolInput("forceOnlineReverification", false);
        const markerVerified = await verifyCachedTool(cachedToolPath, exePath, `${agent} ${version}`, requirement);
        if (!markerVerified || forceReverify) {
            await reverifyUnmarkedCacheEntry(agent, downloadSource, version, cachedToolPath, exePath, requirement, markerVerified ? 'forced' : 'unmarked');
        }
    } else {
        removeCacheIntegrityMarker(cachedToolPath);
        if (artifact?.verified) {
            const { sha256 } = artifact;
            if (sha256) {
                try {
                    await discardArtifactOnFailure(exePath, () => verifySha256(exePath, sha256), discardLog);
                } catch (error) {
                    // Without its executable the cached folder would fail every later job.
                    fs.rmSync(cachedToolPath, { recursive: true, force: true });
                    throw error;
                }
            }
            await writeCacheIntegrityMarker(cachedToolPath, exePath, { ...requirement, signed: artifact.signed });
        }
    }

    tasks.setVariable('policyAgentLocation', exePath);
    if (agent === TERRAFORM_POLICY_PLUGIN_AGENT) {
        // Terraform looks for its policy engine here before the PATH, so a later
        // Terraform step in this job runs exactly the binary verified above rather
        // than whichever `tfpolicy-plugin` a PATH lookup happens to reach first.
        tasks.setVariable('TF_POLICY_PLUGIN', exePath);
    }
    return exePath;
}

// --- Version resolution ---

async function resolveVersion(agent: string, downloadSource: string, inputVersion: string): Promise<string> {
    if (inputVersion.toLowerCase() !== 'latest') {
        return inputVersion;
    }

    if (downloadSource === "registry") {
        // registryUrl and mirrorBaseUrl are bases a fixed path is appended to
        // (`${registryUrl}/terraform/binaries/...`), so a query string or fragment in
        // either silently retargets the request while the host -- and so the egress
        // allowlist -- stays the same. assertPlainUrlBase fails closed on that, and on a
        // non-https scheme, at every read (azure-pipelines-terraform#1110 finding 2, the
        // class fix). Userinfo is allowed: a basic-auth mirror is a supported pattern here
        // and is masked/redacted downstream (#586), not refused.
        const registryUrl = assertPlainUrlBase('registryUrl', readUrlInput("registryUrl", true), 'allow');
        const mirrorName = validateUrlPathSegment("registryMirrorName", tasks.getInput("registryMirrorName", true)! || agent);
        return resolveVersionFromRegistry(registryUrl, mirrorName, hostname =>
            assertEgressHostAllowed(hostname, parseAllowedHosts(tasks.getInput("registryAllowedHosts", false)), REGISTRY_EGRESS_MESSAGES));
    }

    if (isHashicorpAgent(agent)) {
        return resolveLatestHashicorp(agent);
    }
    return resolveLatestOpa();
}

async function resolveLatestHashicorp(agent: string): Promise<string> {
    const displayName = HASHICORP_AGENTS.get(agent)!;
    console.log(tasks.loc("GettingLatestVersion", displayName));
    // Fail closed: if 'latest' cannot be resolved, throw rather than silently
    // installing a hardcoded stale version (a selective outage of only the version
    // endpoint must not force a silent downgrade). Matches TerraformDocsInstaller.
    let data: { current_version: string };
    try {
        data = await fetchJson<{ current_version: string }>(`https://checkpoint-api.hashicorp.com/v1/check/${agent}`);
    } catch (err) {
        throw new Error(`Failed to resolve the latest ${displayName} version from the HashiCorp checkpoint API (${err instanceof Error ? err.message : err}). Pin an explicit 'version' instead of 'latest', or retry — refusing to silently fall back to a stale version.`);
    }
    if (!data.current_version) {
        throw new Error("HashiCorp checkpoint API returned invalid response: missing current_version");
    }
    return data.current_version;
}

async function resolveLatestOpa(): Promise<string> {
    console.log(tasks.loc("GettingLatestVersion", "OPA"));
    // Fail closed (same as resolveLatestHashicorp): a request failure or malformed
    // response throws rather than silently downgrading to a pinned version.
    let data: { tag_name: string };
    try {
        data = await fetchJson<{ tag_name: string }>('https://api.github.com/repos/open-policy-agent/opa/releases/latest');
    } catch (err) {
        throw new Error(`Failed to resolve the latest OPA version from the GitHub releases API (${err instanceof Error ? err.message : err}). Pin an explicit 'version' instead of 'latest', or retry — refusing to silently fall back to a stale version.`);
    }
    if (!data.tag_name) {
        throw new Error("GitHub API returned invalid response: missing tag_name");
    }
    // tag_name is like "v1.17.1" — strip the leading "v"
    return data.tag_name.replace(/^v/, '');
}

// --- Download strategies (return the path to the downloaded artifact, and
// whether it was actually checksum-verified) ---

/** What this job's inputs ask of the agent, in the terms a cache marker records. */
function cacheRequirement(agent: string, downloadSource: string): CacheRequirement {
    // OPA publishes no signature, so requireGpgSignature says nothing about it.
    const signatureRequired = isHashicorpAgent(agent) && getBoolInputDefaultTrue("requireGpgSignature");
    switch (downloadSource) {
        case "registry": {
            const registryUrl = assertPlainUrlBase('registryUrl', readUrlInput("registryUrl", true), 'allow');
            const mirrorName = validateUrlPathSegment("registryMirrorName", tasks.getInput("registryMirrorName", true)! || agent);
            return { source: `registry:${redactUrlUserInfo(registryUrl)} ${mirrorName}`, signatureRequired };
        }
        case "mirror": {
            const mirrorBaseUrl = assertPlainUrlBase('mirrorBaseUrl', readUrlInput("mirrorBaseUrl", true), 'allow');
            return { source: `mirror:${redactUrlUserInfo(mirrorBaseUrl)}`, signatureRequired };
        }
        default:
            return { source: "upstream", signatureRequired };
    }
}

async function downloadArtifact(agent: string, downloadSource: string, version: string): Promise<Artifact> {
    switch (downloadSource) {
        case "registry": {
            const registryUrl = assertPlainUrlBase('registryUrl', readUrlInput("registryUrl", true), 'allow');
            const mirrorName = validateUrlPathSegment("registryMirrorName", tasks.getInput("registryMirrorName", true)! || agent);
            const result = await downloadFromRegistry(agent, version, registryUrl, mirrorName);
            // Strip any embedded basic-auth userinfo before persisting the source
            // into a downstream-readable pipeline variable (#586).
            tasks.setVariable('policyAgentDownloadedFrom', `registry:${redactUrlUserInfo(registryUrl)}`);
            return result;
        }
        case "mirror": {
            const mirrorBaseUrl = assertPlainUrlBase('mirrorBaseUrl', readUrlInput("mirrorBaseUrl", true), 'allow');
            const result = await downloadFromMirror(agent, version, mirrorBaseUrl);
            // Strip any embedded basic-auth userinfo before persisting the source
            // into a downstream-readable pipeline variable (#586).
            tasks.setVariable('policyAgentDownloadedFrom', `mirror:${redactUrlUserInfo(mirrorBaseUrl)}`);
            return result;
        }
        default: { // "official"
            const result = isHashicorpAgent(agent)
                ? await downloadHashicorpOfficial(agent, version)
                : await downloadOpaOfficial(version);
            tasks.setVariable('policyAgentDownloadedFrom', 'official');
            return result;
        }
    }
}

async function downloadHashicorpOfficial(agent: string, version: string): Promise<Artifact> {
    const osPlatform = getPlatformString();
    const arch = getArchString();
    const zipFileName = `${agent}_${version}_${osPlatform}_${arch}.zip`;
    const downloadUrl = `https://releases.hashicorp.com/${agent}/${version}/${zipFileName}`;

    const zipPath = await downloadTo(downloadUrl, `${agent}-${version}-${uuidV4()}.zip`);

    const sha256SumsUrl = `https://releases.hashicorp.com/${agent}/${version}/${agent}_${version}_SHA256SUMS`;
    const sha256SumsContent = await fetchText(sha256SumsUrl);
    const requireGpg = getBoolInputDefaultTrue("requireGpgSignature");
    // A failed signature or checksum check DELETES the zip rather than leaving a
    // rejected — possibly tampered — artifact in the agent's temp directory (#204).
    let gpgVerified = false;
    await discardArtifactOnFailure(zipPath, async () => {
        gpgVerified = await verifyGpgSignature(sha256SumsContent, `${sha256SumsUrl}.sig`, requireGpg);
        await verifySha256(zipPath, parseSha256(sha256SumsContent, zipFileName));
    }, discardLog);
    if (!gpgVerified) {
        // The .sig was genuinely absent and requireGpgSignature is false: the
        // SHA256SUMS content was never authenticated, so this reaches the same
        // checksum-only trust level as the mirror disclosure and must say so
        // rather than reporting a bare success that reads identically to a real
        // GPG-anchored verification (#1024/21).
        tasks.warning(tasks.loc("GpgVerificationSkippedChecksumOnly"));
    }
    return { path: zipPath, verified: true, signed: gpgVerified };
}

async function downloadOpaOfficial(version: string): Promise<Artifact> {
    const assetName = getOpaAssetName();
    const downloadUrl = `https://github.com/open-policy-agent/opa/releases/download/v${version}/${assetName}`;

    const binaryPath = await downloadTo(downloadUrl, `opa-${version}-${uuidV4()}${isWindows ? '.exe' : ''}`);

    // OPA publishes a per-asset .sha256 file containing the hex digest.
    // Accepted limitation: OPA ships no detached GPG/cosign signature like the
    // HashiCorp (Sentinel/Terraform) path, so this checksum and the binary come from
    // the same GitHub release origin — it guarantees transport integrity, not
    // authenticity against a poisoned release. requireChecksum (default true) keeps
    // the check mandatory; HTTPS + GitHub's release infrastructure is the trust root.
    const sha256Url = `${downloadUrl}.sha256`;
    const requireChecksum = getBoolInputDefaultTrue("requireChecksum");
    // Only a genuine 404 (fetchTextAllow404 returns null) means "no checksum
    // published". Any other non-2xx / network / TLS failure is fatal regardless of
    // requireChecksum, rather than being classified by matching an error string.
    const sha256Body = await fetchTextAllow404(sha256Url);
    if (sha256Body === null) {
        if (requireChecksum) {
            // Reachable release (genuine 404) withholding a required checksum is a
            // deterministic policy failure — typed so the cache-hit re-verification
            // path fails closed instead of degrading to the cached binary (#589).
            throw new VerificationFailure(`Checksum verification is required but no .sha256 is published for the OPA download (${sha256Url}).`);
        }
        tasks.warning(`SHA256 verification skipped for OPA download: no checksum file published at ${sha256Url}.`);
        return { path: binaryPath, verified: false, signed: false };
    }
    await discardArtifactOnFailure(binaryPath, () => verifySha256(binaryPath, parseFirstSha256(sha256Body, assetName)), discardLog);
    return { path: binaryPath, verified: true, signed: false, sha256: parseFirstSha256(sha256Body, assetName) };
}

/**
 * Verifies an archive against the signed SHA256SUMS that the registry advertises for it.
 * Returns whether the signature was there and valid; it can be absent only without
 * requireGpgSignature. Both URLs come from the registry, like the download URL.
 */
async function verifyRegistrySums(zipPath: string, sumsUrl: string, signatureUrl: string, zipFileName: string, allowedHosts: string[]): Promise<boolean> {
    let signed = false;
    await discardArtifactOnFailure(zipPath, async () => {
        for (const url of [sumsUrl, signatureUrl]) {
            extractUrlTokenSecrets(url).forEach(secret => tasks.setSecret(secret));
            if (!url.startsWith('https://')) {
                throw new Error(tasks.loc("InsecureUrlRejected", redactUrl(url)));
            }
            await assertEgressHostAllowed(new URL(url).hostname, allowedHosts, REGISTRY_EGRESS_MESSAGES);
        }
        const sums = await fetchText(sumsUrl);
        signed = await verifyGpgSignature(sums, signatureUrl, getBoolInputDefaultTrue("requireGpgSignature"));
        // The name holds the requested version, so the signed sums of another version do not match.
        await verifySha256(zipPath, parseSha256(sums, zipFileName));
    }, discardLog);
    return signed;
}

async function downloadFromRegistry(agent: string, version: string, registryUrl: string, mirrorName: string): Promise<Artifact> {
    // registryUrl may embed basic-auth userinfo; mask it before it can reach a log
    // via infoUrl in any error/warning below (#586).
    maskOperatorUrlCredentials(registryUrl);
    const osPlatform = getPlatformString();
    const arch = getArchString();
    const infoUrl = `${registryUrl}/terraform/binaries/${mirrorName}/versions/${version}/${osPlatform}/${arch}`;

    // Egress authorization for the metadata call itself: previously this was only
    // ever enforced on the 'latest' resolution path, so a pinned-version install
    // reached registryUrl with no allowlist or private-address check at all
    // (#1104/20). Authorizing here makes the decision a property of the URL rather
    // than of which resolution path ran.
    const allowedHosts = parseAllowedHosts(tasks.getInput("registryAllowedHosts", false));
    await assertEgressHostAllowed(new URL(registryUrl).hostname, allowedHosts, REGISTRY_EGRESS_MESSAGES);

    const data = await fetchJson<{ download_url: string; sha256: string; shasums_url?: string; shasums_signature_url?: string }>(infoUrl);
    if (!data.download_url) {
        throw new Error(`Registry API returned invalid response: missing download_url from ${infoUrl}`);
    }
    // The pre-signed download_url carries a live, read-scoped storage credential in
    // its query string. tools.downloadTool logs the URL at INFO and only auto-redacts
    // Azure `sig=`, so AWS X-Amz-Signature/X-Amz-Credential/X-Amz-Security-Token and
    // GCS X-Goog-Signature/X-Goog-Credential would otherwise print unredacted on every
    // normal registry run. Register each token component as a secret FIRST -- before
    // ANY emission that can carry this URL, including the https-pin rejection below,
    // which used to interpolate the raw pre-signed URL into its message while this
    // registration still sat further down the function (#66/#98).
    const urlTokenSecrets = extractUrlTokenSecrets(data.download_url);
    for (const secret of urlTokenSecrets) {
        tasks.setSecret(secret);
    }
    // The download URL is registry-controlled and fetched outside fetchJson's HTTPS
    // guard, so pin it to HTTPS before downloading — as the mirror path already does.
    if (!data.download_url.startsWith('https://')) {
        throw new Error(tasks.loc("InsecureUrlRejected", redactUrl(data.download_url)));
    }

    // Optional opt-in host pin: a compromised registry could still point download_url
    // at an arbitrary HTTPS host, so an operator can constrain the trusted storage
    // host(s) via registryAllowedHosts. Default (empty) preserves the
    // trust-the-registry behavior.
    const initialHost = new URL(data.download_url).hostname;
    // Egress authorization for the download destination -- ONE decision
    // (assertEgressHostAllowed) applied to the initial URL here and, via
    // downloadToFile below, to every redirect hop. With an explicit allowlist
    // only the pin is enforced (an operator may deliberately pin a private,
    // air-gapped host); with none, a host that IS or RESOLVES TO a private/
    // link-local/reserved address is refused. Addresses are classified
    // numerically, so `127.1`, `2130706433`, `[::ffff:127.0.0.1]` and
    // 100.64.0.0/10 cannot walk past a dotted-quad pattern (#161). The DNS
    // step resolves at check time and does not pin the address into the
    // connection, so it is defense-in-depth against a statically-private
    // host, not a complete DNS-rebinding defense.
    await assertEgressHostAllowed(initialHost, allowedHosts, REGISTRY_EGRESS_MESSAGES);

    const ext = isHashicorpAgent(agent) ? ".zip" : (isWindows ? ".exe" : "");
    const fileName = `${agent}-${version}-${uuidV4()}${ext}`;
    let filePath: string;
    try {
        // tools.downloadTool() follows redirects with no way to re-validate or
        // disable that, so a compromised registry could return an initially
        // acceptable download_url that itself 302s to an arbitrary host --
        // bypassing an explicit registryAllowedHosts pin, or reaching the
        // private/metadata address the initial-host check just cleared
        // (#679/#729/#769). Route through the manual-redirect downloadToFile(),
        // which re-applies the SAME assertEgressHostAllowed decision on every
        // hop. The pinned and default-deny paths share one branch now: the
        // allowlist-vs-blocklist choice lives inside the helper, so it can no
        // longer be made differently for the initial host and for a hop (#161).
        const destDir = tasks.getVariable("Agent.TempDirectory") || os.tmpdir();
        filePath = path.join(destDir, fileName);
        await downloadToFile(data.download_url, filePath, DOWNLOAD_TIMEOUT_MS, hostname =>
            assertEgressHostAllowed(hostname, allowedHosts, REGISTRY_EGRESS_MESSAGES));
    } catch (exception) {
        // download_url is a pre-signed URL whose query string carries the signing
        // token; drop the whole query (redactUrl) and scrub the raw URL out of the
        // tool-lib exception text so the live credential never reaches the build
        // log via the failure message.
        const safeUrl = redactUrl(data.download_url);
        const safeMsg = scrubSecretsFromMessage(
            String(exception instanceof Error ? exception.message : exception),
            data.download_url,
            urlTokenSecrets,
        );
        throw reworded(exception, tasks.loc("PolicyAgentDownloadFailed", safeUrl, safeMsg));
    }

    // The registry's own sha256 is only its assertion about the artifact, so the signed
    // SHA256SUMS of a HashiCorp agent goes first when the registry has it (#1393).
    if (isHashicorpAgent(agent) && data.shasums_url && data.shasums_signature_url) {
        const signed = await verifyRegistrySums(filePath, data.shasums_url, data.shasums_signature_url,
            `${agent}_${version}_${osPlatform}_${arch}.zip`, allowedHosts);
        if (!signed) tasks.warning(tasks.loc("GpgVerificationSkippedChecksumOnly"));
        return { path: filePath, verified: true, signed };
    }

    if (data.sha256) {
        await discardArtifactOnFailure(filePath, () => verifySha256(filePath, data.sha256), discardLog);
        if (!isHashicorpAgent(agent)) {
            return { path: filePath, verified: true, signed: false, sha256: data.sha256 };
        }
        // OPA has no signature on ANY source, so this disclosure is only for the agents
        // that HashiCorp signs: warning OPA users about a signature they never had would
        // be misleading (#1024).
        tasks.warning(tasks.loc("RegistryTrustAnchorIsChecksumOnly", infoUrl));
        return { path: filePath, verified: true, signed: false };
    } else if (getBoolInputDefaultTrue("requireChecksum")) {
        // Empty sha256 means no local integrity check is possible. Fail closed when
        // the operator requires checksum verification rather than trusting the binary.
        // Typed as VerificationFailure so the cache-hit re-verification path re-throws
        // (fail closed) instead of degrading to the cached binary (#589).
        // Deliberately NOT falling back to data.shasums_url: it is served from the same host
        // as download_url, whereas sha256 is the registry's own hash of the artifact recorded at
        // ingest from upstream. Taking the checksum from the artifact's own host would collapse
        // the two authorities and stop detecting a tampered artifact.
        throw new VerificationFailure(
            `Checksum verification is required but the registry did not provide a sha256 for ${infoUrl}.`
            + (data.shasums_url
                ? ` The registry did advertise a shasums_url for this version, so it holds the checksum but left the sha256 field empty -- a registry-side data problem, not a missing upstream checksum.`
                : ``)
            + ` Populate sha256 in the registry, or set downloadSource to "official" to install from the upstream release instead.`,
        );
    } else {
        tasks.warning(`SHA256 not provided by registry for ${infoUrl}; skipping local verification (trusting the registry's server-side verification only). Set requireChecksum to enforce a local check.`);
    }
    return { path: filePath, verified: false, signed: false };
}

async function downloadFromMirror(agent: string, version: string, mirrorBaseUrl: string): Promise<Artifact> {
    // mirrorBaseUrl may embed basic-auth userinfo; mask it before it can reach a log
    // via the rejection message or any derived download URL below (#586).
    maskOperatorUrlCredentials(mirrorBaseUrl);
    if (!mirrorBaseUrl.startsWith('https://')) {
        throw new Error(tasks.loc("InsecureUrlRejected", redactUrlUserInfo(mirrorBaseUrl)));
    }
    // The sidecar SHA256SUMS/.sha256 fetches below were reaching the network
    // authorized only by the fact that downloadFromMirrorUrl() happens to run first
    // on the same host. Authorizing here makes it a property of the URL rather than
    // of call ordering.
    await assertEgressHostAllowed(
        new URL(mirrorBaseUrl).hostname,
        parseAllowedHosts(tasks.getInput("mirrorAllowedHosts", false)),
        MIRROR_EGRESS_MESSAGES);
    const osPlatform = getPlatformString();
    const arch = getArchString();

    if (isHashicorpAgent(agent)) {
        const zipFileName = `${agent}_${version}_${osPlatform}_${arch}.zip`;
        const downloadUrl = `${mirrorBaseUrl}/${version}/${zipFileName}`;
        const zipPath = await downloadFromMirrorUrl(downloadUrl, `${agent}-${version}-${uuidV4()}.zip`);

        const sha256SumsUrl = `${mirrorBaseUrl}/${version}/${agent}_${version}_SHA256SUMS`;
        return { path: zipPath, ...await verifyMirrorChecksum(zipPath, sha256SumsUrl, zipFileName) };
    }

    const assetName = getOpaAssetName();
    const downloadUrl = `${mirrorBaseUrl}/${version}/${assetName}`;
    const binaryPath = await downloadFromMirrorUrl(downloadUrl, `opa-${version}-${uuidV4()}${isWindows ? '.exe' : ''}`);

    const requireChecksum = getBoolInputDefaultTrue("requireChecksum");
    const sha256Url = `${downloadUrl}.sha256`;
    const sha256Body = await fetchTextAllow404(sha256Url);
    if (sha256Body === null) {
        if (requireChecksum) {
            // Reachable mirror (genuine 404) withholding a required checksum is a
            // deterministic policy failure — typed so the cache-hit re-verification
            // path fails closed instead of degrading to the cached binary (#589).
            throw new VerificationFailure(`Checksum verification is required but no .sha256 is published for the mirror download (${sha256Url}).`);
        }
        tasks.warning(`SHA256 verification skipped for mirror download: no checksum file published at ${sha256Url}.`);
        return { path: binaryPath, verified: false, signed: false };
    }
    await discardArtifactOnFailure(binaryPath, () => verifySha256(binaryPath, parseFirstSha256(sha256Body, assetName)), discardLog);
    return { path: binaryPath, verified: true, signed: false, sha256: parseFirstSha256(sha256Body, assetName) };
}

async function verifyMirrorChecksum(filePath: string, sha256SumsUrl: string, fileName: string): Promise<{ verified: boolean; signed: boolean }> {
    // Sentinel-only path. requireGpgSignature (default true) governs whether the
    // mirror's SHA256SUMS must carry a valid HashiCorp GPG signature; previously the
    // mirror path checked only sha256 (which a compromised mirror can recompute), so
    // requireGpgSignature was silently inert here despite its help text implying it
    // applied to mirrors — now the .sig is verified against the pinned HashiCorp key.
    const requireChecksum = getBoolInputDefaultTrue("requireChecksum");
    const requireGpg = getBoolInputDefaultTrue("requireGpgSignature");
    const body = await fetchTextAllow404(sha256SumsUrl);
    if (body === null) {
        // A reachable mirror (genuine 404, not a transport error) withholding a
        // SHA256SUMS it is required to serve is a deterministic policy failure —
        // typed as VerificationFailure so the cache-hit re-verification path fails
        // closed rather than degrading to the cached binary (#589).
        if (requireChecksum) {
            throw new VerificationFailure(`Checksum verification is required but the mirror did not publish a SHA256SUMS file (${sha256SumsUrl}).`);
        }
        if (requireGpg) {
            throw new VerificationFailure(`GPG signature verification is required but the mirror did not publish a SHA256SUMS file to verify (${sha256SumsUrl}). Set requireGpgSignature to false for mirrors that do not serve signed checksums.`);
        }
        tasks.warning(`SHA256 verification skipped for mirror download: no SHA256SUMS published at ${sha256SumsUrl}.`);
        return { verified: false, signed: false };
    }
    // The file exists: verify its GPG signature against HashiCorp's pinned key
    // (a missing .sig is fatal only when requireGpgSignature is set), then verify
    // the hash. A missing asset entry or a hash mismatch is always fatal.
    let mirrorGpgVerified = false;
    await discardArtifactOnFailure(filePath, async () => {
        mirrorGpgVerified = await verifyGpgSignature(body, `${sha256SumsUrl}.sig`, requireGpg);
        await verifySha256(filePath, parseSha256(body, fileName));
    }, discardLog);
    if (!mirrorGpgVerified) {
        // The .sig was genuinely absent and requireGpgSignature is false: disclose
        // the weaker, checksum-only trust level instead of a bare success that
        // reads identically to a real GPG-anchored verification (#1024/21).
        tasks.warning(tasks.loc("GpgVerificationSkippedChecksumOnly"));
    }
    return { verified: true, signed: mirrorGpgVerified };
}

// --- Helpers ---

async function downloadTo(url: string, fileName: string): Promise<string> {
    try {
        return await retryAsync(() => tools.downloadTool(url, fileName), DOWNLOAD_RETRY);
    } catch (exception) {
        // A mirror download URL can embed operator basic-auth userinfo; strip it from
        // the interpolated message (no-op for the official releases/GitHub URLs) (#586).
        throw reworded(exception, tasks.loc("PolicyAgentDownloadFailed", redactUrlUserInfo(url), exception));
    }
}

/**
 * Mirror-only download path (#799, follow-up to #729). mirrorBaseUrl is an
 * operator-configured input (unlike the registry path's dynamically-returned
 * download_url), but a compromised/misconfigured mirror SERVICE could still
 * redirect the actual download at a private/link-local address (notably the
 * cloud metadata service). Checks the initial host up front, then re-validates
 * every redirect hop via downloadToFile() -- unlike downloadTo() above (used
 * for the official/GitHub path, left unchanged), which calls
 * tools.downloadTool() and follows redirects with no way to re-validate them,
 * the same underlying gap #729 closed for the registry path. An operator
 * running a legitimate mirror on a private/internal address (a real,
 * pre-existing use case -- the registry path's own registryAllowedHosts
 * exists for exactly this reason) can opt in via mirrorAllowedHosts,
 * mirroring the registry path's allowlist shape exactly.
 */
async function downloadFromMirrorUrl(url: string, fileName: string): Promise<string> {
    const mirrorAllowedHosts = parseAllowedHosts(tasks.getInput("mirrorAllowedHosts", false));
    const initialHost = new URL(url).hostname;
    // Egress authorization for the download destination -- ONE decision
    // (assertEgressHostAllowed) applied to the initial URL here and, via
    // downloadToFile below, to every redirect hop. With an explicit allowlist
    // only the pin is enforced (an operator may deliberately pin a private,
    // air-gapped host); with none, a host that IS or RESOLVES TO a private/
    // link-local/reserved address is refused. Addresses are classified
    // numerically, so `127.1`, `2130706433`, `[::ffff:127.0.0.1]` and
    // 100.64.0.0/10 cannot walk past a dotted-quad pattern (#161). The DNS
    // step resolves at check time and does not pin the address into the
    // connection, so it is defense-in-depth against a statically-private
    // host, not a complete DNS-rebinding defense.
    await assertEgressHostAllowed(initialHost, mirrorAllowedHosts, MIRROR_EGRESS_MESSAGES);
    const destDir = tasks.getVariable("Agent.TempDirectory") || os.tmpdir();
    const destPath = path.join(destDir, fileName);
    try {
        await downloadToFile(url, destPath, DOWNLOAD_TIMEOUT_MS, hostname =>
            assertEgressHostAllowed(hostname, mirrorAllowedHosts, MIRROR_EGRESS_MESSAGES));
    } catch (exception) {
        // A mirror download URL can embed operator basic-auth userinfo; strip it from
        // the interpolated message (#586).
        throw reworded(exception, tasks.loc("PolicyAgentDownloadFailed", redactUrlUserInfo(url), exception));
    }
    return destPath;
}

// NOTE: the OS/arch/checksum/exec-discovery helpers below are intentionally
// mirrored in TerraformInstallerV1 (each task bundles independently); keep the two
// copies in sync — the parseSha256 binary-mode regex especially.
export function parseSha256(sha256SumsContent: string, fileName: string): string {
    for (const line of sha256SumsContent.split('\n')) {
        // Format: "<hex-hash>  <filename>"; the optional leading "*" marks binary
        // mode (canonical regex shared with TerraformInstaller — keep in sync).
        const match = line.match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
        if (match && match[2].trim() === fileName) {
            return match[1];
        }
    }
    // The checksum file was obtained but does not cover the requested asset —
    // typed as a verification failure so the cache-hit re-verification path
    // fails closed instead of degrading to "material unavailable".
    throw new VerificationFailure(`SHA256 checksum not found for ${fileName}`);
}

/**
 * Extracts the SHA256 digest for `fileName` from a single-asset .sha256 file
 * (OPA official/mirror path). OPA's real per-asset .sha256 file contains just
 * the bare hex digest with no filename, so each line is anchored to be
 * EXACTLY 64 hex characters (nothing else) — this still rejects hex characters
 * embedded in unrelated text and a truncated prefix of a longer (e.g. sha512)
 * digest, since neither is a whole-line 64-hex match. As a defensive fallback
 * (in case a registry/mirror ever serves the multi-asset "SHA256SUMS" shape
 * for this URL instead), a hex+filename line is also accepted, bound to the
 * expected asset filename via parseSha256's ^<64hex>\s+\*?<filename>$ match,
 * so a checksum present only for a different asset is still rejected.
 * Previously this matched the first bare 64-hex run ANYWHERE in the body with
 * no anchoring or filename binding at all (#834).
 */
export function parseFirstSha256(content: string, fileName: string): string {
    for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (/^[a-fA-F0-9]{64}$/.test(trimmed)) {
            return trimmed;
        }
    }
    return parseSha256(content, fileName);
}

/**
 * #496: a cache hit without an integrity marker that satisfies this job means the
 * tool was cached before markers existed (or recorded how a tool was verified), or by
 * a job with a weaker requirement or another source — the cross-job trust gaps in which
 * a persistent agent silently serves a binary to later jobs that demand more. When this job demands verification (requireChecksum, default
 * true), re-download the release through the exact same source/verification path
 * a fresh install would use and require the cached executable to byte-match the
 * freshly verified one:
 *
 * - Source UNREACHABLE (isSourceUnreachable: network/DNS/TLS failure, timeout, 5xx,
 *   429, offline or air-gapped agent): degrade gracefully — warn and fall back to the
 *   pre-existing trust-the-cache behavior. Offline cache reuse keeps working;
 *   requireChecksum=false skips the attempt (and warning) entirely.
 *   requireOnlineReverification or forceOnlineReverification fails the task instead.
 * - ANYTHING ELSE fails closed, never falling back to the cached copy. Material that
 *   fails verification (bad GPG signature, checksum mismatch), or that a require-flag
 *   makes mandatory but the source withholds (empty registry sha256, a
 *   404'd-but-required .sha256/SHA256SUMS or .sig), surfaces as a typed
 *   VerificationFailure.
 *   Also an answer that cannot be used (a login page, a malformed checksum, a version
 *   that is no longer published), a refused host, or a local failure such as a full disk.
 * - Cached executable differs from the freshly verified release: fail closed.
 * - Match: write the integrity marker so future cache hits verify locally
 *   (offline, one-time healing of pre-existing cache entries).
 */
async function reverifyUnmarkedCacheEntry(agent: string, downloadSource: string, version: string, toolDir: string, cachedExePath: string, requirement: CacheRequirement, reason: 'unmarked' | 'forced' = 'unmarked'): Promise<void> {
    const toolLabel = `${agent} ${version}`;
    if (!getBoolInputDefaultTrue("requireChecksum")) {
        tasks.debug(reason === 'forced'
            ? `Cache hit for ${toolLabel}: forceOnlineReverification is enabled but requireChecksum is false; skipping remote re-verification.`
            : `Cache hit for ${toolLabel}: no stored integrity marker and requireChecksum is false; skipping remote re-verification.`);
        return;
    }
    if (reason === 'forced') {
        console.log(tasks.loc("ForcingOnlineReverification", toolLabel));
    } else {
        console.log(tasks.loc("ReverifyingCachedTool", toolLabel));
    }
    let artifact: Artifact;
    try {
        // Reuses the full fresh-install strategy (same inputs, same toggles, same
        // trust roots). Under requireChecksum=true the strategies either verify or
        // throw — they never return an unverified artifact.
        artifact = await downloadArtifact(agent, downloadSource, version);
    } catch (err) {
        if (!isSourceUnreachable(err)) {
            throw err;
        }
        // #778: on a shared persistent agent an operator can opt into failing
        // closed rather than degrading to an unverified cache entry when a
        // required re-verification cannot reach the source. Default (false)
        // preserves the availability-first degrade-with-warning behavior that
        // keeps offline/air-gapped cache reuse working.
        // forceOnlineReverification says that the marker is not enough, so falling back
        // to the cached copy would undo it. The input is read here, not `reason`: that
        // is 'unmarked' for an entry without a marker, also when the input is on.
        if (tasks.getBoolInput("requireOnlineReverification", false) || tasks.getBoolInput("forceOnlineReverification", false)) {
            throw new Error(tasks.loc("CachedToolReverificationSourceUnreachable", toolLabel, err instanceof Error ? err.message : String(err)));
        }
        tasks.warning(tasks.loc("CachedToolReverificationUnavailable", toolLabel, err instanceof Error ? err.message : String(err)));
        return;
    } finally {
        // downloadArtifact records the source it fetched from; the executable this
        // job actually runs still comes from the cache — re-assert that.
        tasks.setVariable('policyAgentDownloadedFrom', 'cache');
    }
    let freshExePath: string;
    if (isHashicorpAgent(agent)) {
        const freshDir = await tools.extractZip(artifact.path);
        freshExePath = findExecutable(freshDir, agent);
        if (!freshExePath) {
            throw new Error(tasks.loc("PolicyAgentNotFoundInFolder", freshDir));
        }
    } else {
        // OPA ships as the raw binary itself — compare it directly.
        freshExePath = artifact.path;
    }
    const freshHash = (await hashFile(freshExePath)).toLowerCase();
    const cachedHash = (await hashFile(cachedExePath)).toLowerCase();
    if (freshHash !== cachedHash) {
        throw new Error(tasks.loc("CachedToolReverificationMismatch", toolLabel, freshHash, cachedHash));
    }
    await admitReverifiedTool(toolDir, cachedExePath, toolLabel, { ...requirement, signed: artifact.signed });
    console.log(tasks.loc("CachedToolReverified", toolLabel));
}

export function getArchString(): string {
    switch (os.arch()) {
        case "x64": return "amd64";
        case "ia32": return "386";
        case "arm64": return "arm64";
        case "arm": return "arm";
        default: throw new Error(tasks.loc("ArchitectureNotSupported", os.arch()));
    }
}

/** OPA only publishes amd64 and arm64 binaries; reject other architectures. */
export function getOpaAssetName(): string {
    const osPlatform = getPlatformString();
    const arch = getArchString();
    if (arch !== "amd64" && arch !== "arm64") {
        throw new Error(tasks.loc("ArchitectureNotSupported", `${arch} (OPA publishes only amd64 and arm64)`));
    }
    return `opa_${osPlatform}_${arch}${isWindows ? '.exe' : ''}`;
}

function findExecutable(rootFolder: string, toolName: string): string {
    const execPath = path.join(rootFolder, toolName + getExecutableExtension());
    const allPaths = tasks.find(rootFolder);
    const matchingResultFiles = tasks.match(allPaths, execPath, rootFolder);
    return matchingResultFiles[0];
}

function getExecutableExtension(): string {
    return isWindows ? ".exe" : "";
}
