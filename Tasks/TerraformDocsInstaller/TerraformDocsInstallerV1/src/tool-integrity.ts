/**
 * The hashing, platform and cache-integrity primitives shared by the three
 * installer tasks (TerraformInstallerV1, PolicyAgentInstallerV1,
 * TerraformDocsInstallerV1).
 *
 * Kept byte-identical across all three tasks' `src/` directories and guarded by
 * scripts/check-shared-modules.js. Each of these bodies was previously
 * hand-duplicated in every installer with identical content (#996) -- the same
 * drift risk #681 named for the version resolver, on the download-verification
 * path, where a correction landing in one installer and missed in the other two
 * is a security difference rather than a cosmetic one.
 *
 * Neither parity gate could see that duplication while it lived inline:
 * check-shared-modules.js only compares files named in FAMILIES, and
 * check-near-duplicate-modules.js groups candidates by BASENAME, so bodies
 * sitting in terraform-installer.ts, policy-agent-installer.ts and
 * terraform-docs-installer.ts were never compared to one another. Extracting
 * them into one same-named module is what brings them into reach of both.
 *
 * writeCacheIntegrityMarker and verifyCachedTool moved in last (#998):
 * the check-artifact-trust gate used to classify a CACHE-ADMIT site by
 * resolving the call graph within a single file, so moving this pair out on its
 * own would have made every cache-admission site in the three callers report
 * TRUSTS-CACHE-BLINDLY even though the re-verification still happens. That gate
 * now follows same-directory `import`s (see its own header comment), so the pair
 * can live here with the primitives it is built on.
 */

import tasks = require('azure-pipelines-task-lib/task');
import os = require('os');
import fs = require('fs');
import path = require('path');
import crypto = require('crypto');
import { pipeline } from 'stream/promises';
import { VerificationFailure } from '@4cloudguru/pipeline-task-core';

// Ending of the local integrity marker written after a verified download (see
// writeCacheIntegrityMarker / verifyCachedTool below). The marker is kept next to the
// cached tool directory (`x64.installer-verified.sha256` beside `x64`), not in it.
// Versions up to 1.23.0 copied a whole archive into the directory and kept the marker
// there, so an archive could supply the marker itself. Those markers are no longer read:
// such an entry counts as unmarked, and its next use verifies it again.
const CACHE_INTEGRITY_MARKER = ".installer-verified.sha256";

// The markers that versions up to 1.23.0 kept inside the cached directory.
const OLD_MARKER_PATTERN = /^\.installer-verified\.sha256(\..+\.tmp)?$/;

// Licence terms have to stay with the binary. HashiCorp ships EULA.txt and
// TermsOfEvaluation.txt with Sentinel and the Terraform Policy tools.
const LICENCE_FILE_PATTERN = /^(licen[cs]e|eula|termsofevaluation)(\.(txt|md))?$/i;

const SHA256_PATTERN = /^[a-fA-F0-9]{64}$/;

/** What a job asks of a release before it uses it, and where it gets it. */
export interface CacheRequirement {
    /** The release's source, without credentials: `upstream`, `mirror:<url>`, `registry:<url> <mirror name>`. */
    source: string;
    /** A valid signature is required wherever the source offers one (requireGpgSignature, requireCosignVerification). */
    signatureRequired: boolean;
}

/** How a cached release was verified: under which requirement, and with what result. */
export interface CacheTrust extends CacheRequirement {
    /** Its checksum was covered by a signature under a key or identity pinned in this task. */
    signed: boolean;
}

/**
 * A signature is by the publisher, so it counts for every job. A checksum only says that
 * the source served what it meant to serve: it counts for a job that uses the same source
 * and does not ask for more than the job that recorded it.
 */
function satisfies(recorded: CacheTrust, wanted: CacheRequirement): boolean {
    return recorded.signed
        || (recorded.source === wanted.source && (recorded.signatureRequired || !wanted.signatureRequired));
}

/**
 * Reads the second line of a marker, which says how the tool was verified. The first line
 * is the executable's digest. Versions up to 1.23.1 wrote only that, for a signed release
 * and for one with a matching checksum alike.
 */
function parseTrust(line: string | undefined): CacheTrust | undefined {
    let trust: Partial<CacheTrust> | null;
    try { trust = JSON.parse(line ?? ''); } catch { return undefined; }
    if (typeof trust?.signed !== 'boolean' || typeof trust.signatureRequired !== 'boolean' || typeof trust.source !== 'string') return undefined;
    return { signed: trust.signed, signatureRequired: trust.signatureRequired, source: trust.source };
}

/** Whether the marker, if there is one, records a signature for an executable with this digest. */
function recordsSignature(markerPath: string, sha256: string): boolean {
    try {
        const [digest, line] = fs.readFileSync(markerPath, 'utf8').trim().split('\n');
        return digest === sha256 && parseTrust(line)?.signed === true;
    } catch {
        return false;
    }
}

export function getPlatformString(): string {
    switch (os.type()) {
        case "Darwin": return "darwin";
        case "Linux": return "linux";
        case "Windows_NT": return "windows";
        default: throw new Error(tasks.loc("OperatingSystemNotSupported", os.type()));
    }
}

export async function computeSha256Streaming(filePath: string): Promise<string> {
    const hash = crypto.createHash('sha256');
    await pipeline(fs.createReadStream(filePath), hash);
    return hash.digest('hex');
}

export async function hashFile(filePath: string): Promise<string> {
    return computeSha256Streaming(filePath);
}

export async function verifySha256(filePath: string, expectedHash: string): Promise<void> {
    const actualHash = await computeSha256Streaming(filePath);
    if (actualHash.toLowerCase() !== expectedHash.toLowerCase()) {
        throw new VerificationFailure(tasks.loc("Sha256VerificationFailed", expectedHash, actualHash));
    }
    tasks.debug(`SHA256 verification passed: ${actualHash}`);
}

function getMarkerPath(toolDir: string): string {
    return `${toolDir}${CACHE_INTEGRITY_MARKER}`;
}

/**
 * Deletes everything in `toolDir` except the executable and its licence terms, and
 * returns the names. The whole directory goes on PATH, but only the executable is ever
 * verified, so any other file an archive brought along would be run unchecked.
 */
export function removeOtherFiles(toolDir: string, exeName: string): string[] {
    // Windows also finds the executable under a name in another case.
    const comparable = (name: string) => (os.type() === 'Windows_NT' ? name.toLowerCase() : name);
    const others = fs.readdirSync(toolDir)
        .filter(name => comparable(name) !== comparable(exeName) && !LICENCE_FILE_PATTERN.test(name));
    for (const name of others) {
        fs.rmSync(path.join(toolDir, name), { recursive: true, force: true });
    }
    return others;
}

/**
 * Records that the cached executable matched a freshly verified release. That says
 * nothing about the other files in the directory, so those are deleted first.
 */
export async function admitReverifiedTool(toolDir: string, exePath: string, toolLabel: string, trust: CacheTrust): Promise<void> {
    const removed = removeOtherFiles(toolDir, path.basename(exePath)).filter(name => !OLD_MARKER_PATTERN.test(name));
    if (removed.length > 0) {
        tasks.warning(tasks.loc("CachedToolOtherFilesRemoved", toolLabel, removed.map(name => JSON.stringify(name)).join(', ')));
    }
    await writeCacheIntegrityMarker(toolDir, exePath, trust);
}

/**
 * Deletes a marker that outlived the directory it describes, which happens when only the
 * directory was deleted. Best effort: a marker that stays can only fail a later check.
 */
export function removeCacheIntegrityMarker(toolDir: string): void {
    try { fs.unlinkSync(getMarkerPath(toolDir)); } catch { /* usually there is none */ }
}

/**
 * Writes a local integrity marker recording the SHA256 of the just-verified,
 * just-cached executable and how it was verified, so a later job's cache hit for the
 * same tool/version can re-verify it (see verifyCachedTool) without re-downloading
 * anything. A marker that records a signature for these same bytes is kept when `trust`
 * has none: replacing it would make the next job that requires one download again. Best-effort:
 * a write failure must never fail an install that has already been verified — it
 * only means a future cache hit for this tool degrades to the pre-existing
 * trust-the-cache behavior.
 */
export async function writeCacheIntegrityMarker(toolDir: string, exePath: string, trust: CacheTrust): Promise<void> {
    const markerPath = getMarkerPath(toolDir);
    // ATOMIC: write to a temp name in the SAME directory, then rename into place. A
    // plain writeFileSync interrupted mid-write -- agent disk full, job cancellation,
    // a container kill -- leaves a marker that exists and is readable but is empty or
    // truncated, and every later install of that version then compares the real digest
    // against that fragment and fails with a tampering-shaped CachedToolVerificationFailed,
    // permanently bricking the version on that agent (#198). Renaming into place means
    // a reader only ever sees a complete digest or no marker at all.
    const tempPath = `${markerPath}.${crypto.randomUUID()}.tmp`;
    try {
        const executableHash = await hashFile(exePath);
        if (!trust.signed && recordsSignature(markerPath, executableHash)) return;
        fs.writeFileSync(tempPath, [executableHash, JSON.stringify(trust)].join('\n'), 'utf8');
        fs.renameSync(tempPath, markerPath);
    } catch (err) {
        tasks.debug(`Could not write cache integrity marker for ${toolDir}: ${err instanceof Error ? err.message : err}`);
        try { fs.unlinkSync(tempPath); } catch { /* best effort */ }
    }
}

/**
 * On a tool-cache hit, re-verifies the cached executable against the local
 * integrity marker written when it was originally downloaded and verified. This is
 * a purely local, offline comparison (no network call), so it can never break
 * offline/air-gapped cache usage.
 *
 * - No marker (cached before this check existed, or cached by a run where checksum
 *   verification was disabled): returns false — the caller escalates to a remote
 *   re-verification against a freshly downloaded release (see
 *   reverifyUnmarkedCacheEntry), closing the cross-job trust-on-first-use gap.
 * - Marker present but MALFORMED — empty, truncated, or not starting with 64 hex
 *   characters, i.e. an interrupted write (#198): returns false, exactly like a missing marker. An
 *   unverifiable record is not evidence of tampering; feeding the fragment to the
 *   comparison would fail every subsequent install of that version with a
 *   tampering-shaped error and send an operator down a security-incident path for
 *   what is a torn file. The marker is NOT healed here — healing happens only after
 *   the escalated re-verification actually proves the cached executable.
 * - Marker present and it matches the cached executable's current hash: passes
 *   silently, returns true, if what it records is enough for this job (satisfies).
 *   Otherwise returns false, like a missing marker: a job that did not require a
 *   signature, or used another source, must not decide for one that does. A marker
 *   that records no more than the digest (1.23.1 or earlier) is never enough.
 * - Marker present, well-formed, and it does not match: the cached executable changed
 *   since it was verified (tampering or corruption on a shared agent) — fail closed.
 *
 * Trust-boundary note: the marker lives in the same tool cache as the executable, so an
 * attacker who can rewrite the cached binary under the agent account can rewrite
 * the marker to match. This check is defense-in-depth against corruption and
 * cross-job verification-policy mixing, not against an attacker who already has
 * write access to the agent's tool cache (who effectively owns the agent).
 */
export async function verifyCachedTool(toolDir: string, exePath: string, toolLabel: string, wanted: CacheRequirement): Promise<boolean> {
    const markerPath = getMarkerPath(toolDir);
    if (!fs.existsSync(markerPath)) {
        tasks.debug(`Cache hit for ${toolLabel}: no stored integrity marker found (cached before this check existed, or without checksum verification).`);
        return false;
    }
    const recorded = fs.readFileSync(markerPath, 'utf8').trim();
    const [digest, trustLine] = recorded.split('\n');
    if (!SHA256_PATTERN.test(digest)) {
        tasks.debug(`Cache hit for ${toolLabel}: the stored integrity marker does not start with a 64-character SHA256 digest (${recorded.length} character(s) recorded); treating the entry as unverifiable rather than tampered.`);
        return false;
    }
    const actualHash = (await hashFile(exePath)).toLowerCase();
    if (actualHash !== recorded.slice(0, 64).toLowerCase()) {
        throw new Error(tasks.loc("CachedToolVerificationFailed", toolLabel, digest, actualHash));
    }
    const trust = parseTrust(trustLine);
    if (!trust || !satisfies(trust, wanted)) {
        tasks.debug(`Cache hit for ${toolLabel}: the stored integrity marker matches, but does not show the verification this job requires.`);
        return false;
    }
    tasks.debug(`Cache hit for ${toolLabel}: integrity marker verified (${actualHash}).`);
    return true;
}
