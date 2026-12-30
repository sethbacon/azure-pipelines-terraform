import tasks = require('azure-pipelines-task-lib/task');
import tools = require('azure-pipelines-tool-lib/tool');
import path = require('path');
import os = require('os');
import fs = require('fs');

import { randomUUID as uuidV4 } from 'crypto';
import { fetchJson, fetchTextAllow404, downloadToFile, DOWNLOAD_TIMEOUT_MS } from './http-client';
import { getBoolInputDefaultTrue, readUrlInput } from '@4cloudguru/pipeline-task-ado';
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


const toolName = "terraform-docs";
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
 * Downloads the requested terraform-docs version, verifies its SHA256 checksum,
 * caches it via the tool cache, and returns the path to the executable.
 *
 * terraform-docs ships as a .tar.gz (Unix) / .zip (Windows) archive on GitHub
 * releases, each release carrying a single terraform-docs-v{version}.sha256sum
 * file that lists every asset. There is no detached GPG/cosign signature (unlike
 * the HashiCorp binaries), so — like OPA — the checksum and the archive share the
 * same GitHub release origin: this guarantees transport integrity, not authenticity
 * against a poisoned release, with HTTPS + GitHub's release infrastructure as the
 * trust root. A private registry and a custom mirror are also supported for
 * air-gapped or controlled supply chains.
 */
export async function downloadTerraformDocs(inputVersion: string): Promise<string> {
    const downloadSource = tasks.getInput("downloadSource") || "official";

    const resolvedVersion = await resolveVersion(downloadSource, inputVersion);
    const version = tools.cleanVersion(resolvedVersion);
    if (!version) {
        throw new Error(tasks.loc("InputVersionNotValidSemanticVersion", resolvedVersion));
    }

    let cachedToolPath = tools.findLocalTool(toolName, version);
    const cacheHit = !!cachedToolPath;

    let verified = false;
    if (!cachedToolPath) {
        const artifact = await downloadArtifact(downloadSource, version);
        verified = artifact.verified;
        // Every source serves an archive: .tar.gz on Unix, .zip on Windows.
        const toolDir = isWindows ? await tools.extractZip(artifact.path) : await tools.extractTar(artifact.path);
        removeOtherFiles(toolDir, toolName + (isWindows ? ".exe" : ""));
        cachedToolPath = await tools.cacheDir(toolDir, toolName, version);
    } else {
        tasks.setVariable('terraformDocsDownloadedFrom', 'cache');
    }

    const exePath = findExecutable(cachedToolPath, toolName);
    if (!exePath) {
        throw new Error(tasks.loc("TerraformDocsNotFoundInFolder", cachedToolPath));
    }

    if (!isWindows) {
        fs.chmodSync(exePath, "755");
    }

    const requirement = cacheRequirement(downloadSource);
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
        const markerVerified = await verifyCachedTool(cachedToolPath, exePath, `terraform-docs ${version}`, requirement);
        if (!markerVerified || forceReverify) {
            await reverifyUnmarkedCacheEntry(downloadSource, version, cachedToolPath, exePath, requirement, markerVerified ? 'forced' : 'unmarked');
        }
    } else {
        removeCacheIntegrityMarker(cachedToolPath);
        if (verified) {
            await writeCacheIntegrityMarker(cachedToolPath, exePath, { ...requirement, signed: false });
        }
    }

    tasks.setVariable('terraformDocsLocation', exePath);
    return exePath;
}

// --- Version resolution ---

async function resolveVersion(downloadSource: string, inputVersion: string): Promise<string> {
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
        const mirrorName = validateUrlPathSegment("registryMirrorName", tasks.getInput("registryMirrorName", true)! || toolName);
        return resolveVersionFromRegistry(registryUrl, mirrorName, hostname =>
            assertEgressHostAllowed(hostname, parseAllowedHosts(tasks.getInput("registryAllowedHosts", false)), REGISTRY_EGRESS_MESSAGES));
    }

    return resolveLatestFromGitHub();
}

async function resolveLatestFromGitHub(): Promise<string> {
    console.log(tasks.loc("GettingLatestVersion"));
    let data: { tag_name: string };
    try {
        data = await fetchJson<{ tag_name: string }>('https://api.github.com/repos/terraform-docs/terraform-docs/releases/latest');
    } catch (error) {
        // Fail closed: a caller who explicitly asked for 'latest' (often precisely for
        // security currency) must not be silently handed a stale pinned version on an
        // upstream outage. Surface the failure so they can pin an explicit version or retry.
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`Unable to resolve the latest terraform-docs version from GitHub (${message}). Specify an explicit version instead of 'latest', or retry when the GitHub releases API is reachable.`);
    }
    if (!data.tag_name) {
        throw new Error("GitHub API returned invalid response: missing tag_name");
    }
    // tag_name is like "v0.24.0" — strip the leading "v".
    return data.tag_name.replace(/^v/, '');
}

// --- Download strategies (return the path to the downloaded archive, and
// whether it was actually checksum-verified) ---

/**
 * What this job's inputs ask of the tool, in the terms a cache marker records.
 * terraform-docs releases carry no signature, so only the source can differ.
 */
function cacheRequirement(downloadSource: string): CacheRequirement {
    switch (downloadSource) {
        case "registry": {
            const registryUrl = assertPlainUrlBase('registryUrl', readUrlInput("registryUrl", true), 'allow');
            const mirrorName = validateUrlPathSegment("registryMirrorName", tasks.getInput("registryMirrorName", true)! || toolName);
            return { source: `registry:${redactUrlUserInfo(registryUrl)} ${mirrorName}`, signatureRequired: false };
        }
        case "mirror": {
            const mirrorBaseUrl = assertPlainUrlBase('mirrorBaseUrl', readUrlInput("mirrorBaseUrl", true), 'allow');
            return { source: `mirror:${redactUrlUserInfo(mirrorBaseUrl)}`, signatureRequired: false };
        }
        default:
            return { source: "upstream", signatureRequired: false };
    }
}

async function downloadArtifact(downloadSource: string, version: string): Promise<{ path: string; verified: boolean }> {
    switch (downloadSource) {
        case "registry": {
            const registryUrl = assertPlainUrlBase('registryUrl', readUrlInput("registryUrl", true), 'allow');
            const mirrorName = validateUrlPathSegment("registryMirrorName", tasks.getInput("registryMirrorName", true)! || toolName);
            const result = await downloadFromRegistry(version, registryUrl, mirrorName);
            // Strip any embedded basic-auth userinfo before persisting the source
            // into a downstream-readable pipeline variable (#586).
            tasks.setVariable('terraformDocsDownloadedFrom', `registry:${redactUrlUserInfo(registryUrl)}`);
            return result;
        }
        case "mirror": {
            const mirrorBaseUrl = assertPlainUrlBase('mirrorBaseUrl', readUrlInput("mirrorBaseUrl", true), 'allow');
            const result = await downloadFromMirror(version, mirrorBaseUrl);
            // Strip any embedded basic-auth userinfo before persisting the source
            // into a downstream-readable pipeline variable (#586).
            tasks.setVariable('terraformDocsDownloadedFrom', `mirror:${redactUrlUserInfo(mirrorBaseUrl)}`);
            return result;
        }
        default: { // "official"
            const result = await downloadOfficial(version);
            tasks.setVariable('terraformDocsDownloadedFrom', 'official');
            return result;
        }
    }
}

async function downloadOfficial(version: string): Promise<{ path: string; verified: boolean }> {
    const assetName = getAssetName(version);
    const downloadUrl = `https://github.com/terraform-docs/terraform-docs/releases/download/v${version}/${assetName}`;
    const archivePath = await downloadTo(downloadUrl, `terraform-docs-${version}-${uuidV4()}.${getArchiveExtension()}`);

    const sha256Url = `https://github.com/terraform-docs/terraform-docs/releases/download/v${version}/terraform-docs-v${version}.sha256sum`;
    const verified = await verifyChecksumOrSkip(archivePath, sha256Url, assetName, "official release");
    return { path: archivePath, verified };
}

async function downloadFromRegistry(version: string, registryUrl: string, mirrorName: string): Promise<{ path: string; verified: boolean }> {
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

    const data = await fetchJson<{ download_url: string; sha256: string; shasums_url?: string }>(infoUrl);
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

    const fileName = `terraform-docs-${version}-${uuidV4()}.${getArchiveExtension()}`;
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
        throw reworded(exception, tasks.loc("TerraformDocsDownloadFailed", safeUrl, safeMsg));
    }

    if (data.sha256) {
        await discardArtifactOnFailure(filePath, () => verifySha256(filePath, data.sha256), discardLog);
        return { path: filePath, verified: true };
    } else if (getBoolInputDefaultTrue("requireChecksum")) {
        // Empty sha256 means no local integrity check is possible. Fail closed when
        // the operator requires checksum verification rather than trusting the archive.
        // Typed as VerificationFailure so the cache-hit re-verification path re-throws
        // (fail closed) instead of degrading to the cached archive (#589).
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
    return { path: filePath, verified: false };
}

async function downloadFromMirror(version: string, mirrorBaseUrl: string): Promise<{ path: string; verified: boolean }> {
    // mirrorBaseUrl may embed basic-auth userinfo; mask it before it can reach a log
    // via the rejection message or any derived download URL below (#586).
    maskOperatorUrlCredentials(mirrorBaseUrl);
    if (!mirrorBaseUrl.startsWith('https://')) {
        throw new Error(tasks.loc("InsecureUrlRejected", redactUrlUserInfo(mirrorBaseUrl)));
    }
    // The sidecar sha256sum fetch below was reaching the network authorized only by
    // the fact that downloadFromMirrorUrl() happens to run first on the same host.
    // Authorizing here makes it a property of the URL rather than of call ordering.
    await assertEgressHostAllowed(
        new URL(mirrorBaseUrl).hostname,
        parseAllowedHosts(tasks.getInput("mirrorAllowedHosts", false)),
        MIRROR_EGRESS_MESSAGES);
    const assetName = getAssetName(version);
    const downloadUrl = `${mirrorBaseUrl}/${version}/${assetName}`;
    const archivePath = await downloadFromMirrorUrl(downloadUrl, `terraform-docs-${version}-${uuidV4()}.${getArchiveExtension()}`);

    const sha256Url = `${mirrorBaseUrl}/${version}/terraform-docs-v${version}.sha256sum`;
    const verified = await verifyChecksumOrSkip(archivePath, sha256Url, assetName, "mirror");
    return { path: archivePath, verified };
}

/**
 * Fetches the sha256sum file, verifies the archive, and applies the requireChecksum
 * policy consistently across the official and mirror paths: when the checksum file
 * is unavailable and requireChecksum is false, warn and skip; otherwise fail closed.
 * Returns whether the archive was actually checksum-verified.
 */
async function verifyChecksumOrSkip(filePath: string, sha256Url: string, assetName: string, sourceLabel: string): Promise<boolean> {
    const requireChecksum = getBoolInputDefaultTrue("requireChecksum");
    // Only a genuine 404 (fetchTextAllow404 returns null) counts as "no checksum file
    // published". Any other non-2xx / network / TLS failure propagates fatally,
    // regardless of requireChecksum, instead of being classified by error-string.
    const sumsBody = await fetchTextAllow404(sha256Url);
    if (sumsBody === null) {
        if (requireChecksum) {
            // Reachable source (genuine 404) withholding a required checksum is a
            // deterministic policy failure — typed so the cache-hit re-verification
            // path fails closed instead of degrading to the cached archive (#589).
            throw new VerificationFailure(`Checksum verification is required but no SHA256SUMS file is published for the ${sourceLabel} download (${sha256Url}).`);
        }
        tasks.warning(`SHA256 verification skipped for ${sourceLabel} download: no checksum file published at ${sha256Url}.`);
        return false;
    }
    // The checksum file exists: a missing asset entry or a hash mismatch is always
    // fatal — and DELETES the archive rather than leaving a rejected, possibly
    // tampered artifact in the agent's temp directory (#204).
    await discardArtifactOnFailure(filePath, () => verifySha256(filePath, parseSha256(sumsBody, assetName)), discardLog);
    return true;
}

// --- Helpers ---

async function downloadTo(url: string, fileName: string): Promise<string> {
    try {
        return await retryAsync(() => tools.downloadTool(url, fileName), DOWNLOAD_RETRY);
    } catch (exception) {
        // A mirror download URL can embed operator basic-auth userinfo; strip it from
        // the interpolated message (no-op for the official GitHub release URLs) (#586).
        throw reworded(exception, tasks.loc("TerraformDocsDownloadFailed", redactUrlUserInfo(url), exception));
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
        throw reworded(exception, tasks.loc("TerraformDocsDownloadFailed", redactUrlUserInfo(url), exception));
    }
    return destPath;
}

export function parseSha256(sha256SumsContent: string, fileName: string): string {
    for (const line of sha256SumsContent.split('\n')) {
        // Format: "<hex-hash>  <filename>"; the optional leading "*" marks binary mode.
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
 *   fails verification (checksum mismatch), or that requireChecksum makes mandatory but
 *   the source withholds (empty registry sha256, a 404'd-but-required sha256sum),
 *   surfaces as a typed VerificationFailure.
 *   Also an answer that cannot be used (a login page, a malformed checksum, a version
 *   that is no longer published), a refused host, or a local failure such as a full disk.
 * - Cached executable differs from the freshly verified release: fail closed.
 * - Match: write the integrity marker so future cache hits verify locally
 *   (offline, one-time healing of pre-existing cache entries).
 */
async function reverifyUnmarkedCacheEntry(downloadSource: string, version: string, toolDir: string, cachedExePath: string, requirement: CacheRequirement, reason: 'unmarked' | 'forced' = 'unmarked'): Promise<void> {
    const toolLabel = `terraform-docs ${version}`;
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
    let artifact: { path: string; verified: boolean };
    try {
        // Reuses the full fresh-install strategy (same inputs, same toggles, same
        // trust roots). Under requireChecksum=true the strategies either verify or
        // throw — they never return an unverified artifact.
        artifact = await downloadArtifact(downloadSource, version);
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
        tasks.setVariable('terraformDocsDownloadedFrom', 'cache');
    }
    const freshDir = isWindows ? await tools.extractZip(artifact.path) : await tools.extractTar(artifact.path);
    const freshExePath = findExecutable(freshDir, toolName);
    if (!freshExePath) {
        throw new Error(tasks.loc("TerraformDocsNotFoundInFolder", freshDir));
    }
    const freshHash = (await hashFile(freshExePath)).toLowerCase();
    const cachedHash = (await hashFile(cachedExePath)).toLowerCase();
    if (freshHash !== cachedHash) {
        throw new Error(tasks.loc("CachedToolReverificationMismatch", toolLabel, freshHash, cachedHash));
    }
    await admitReverifiedTool(toolDir, cachedExePath, toolLabel, { ...requirement, signed: false });
    console.log(tasks.loc("CachedToolReverified", toolLabel));
}

/** terraform-docs publishes amd64, arm64 and arm builds only (no 386). */
export function getArchString(): string {
    switch (os.arch()) {
        case "x64": return "amd64";
        case "arm64": return "arm64";
        case "arm": return "arm";
        default: throw new Error(tasks.loc("ArchitectureNotSupported", os.arch()));
    }
}

/** terraform-docs archives are .zip on Windows, .tar.gz everywhere else. */
export function getArchiveExtension(): string {
    return isWindows ? "zip" : "tar.gz";
}

/** Builds the release asset file name for the current platform/architecture. */
export function getAssetName(version: string): string {
    return `terraform-docs-v${version}-${getPlatformString()}-${getArchString()}.${getArchiveExtension()}`;
}

function findExecutable(rootFolder: string, exeName: string): string {
    const execPath = path.join(rootFolder, exeName + (isWindows ? ".exe" : ""));
    const allPaths = tasks.find(rootFolder);
    const matchingResultFiles = tasks.match(allPaths, execPath, rootFolder);
    return matchingResultFiles[0];
}
