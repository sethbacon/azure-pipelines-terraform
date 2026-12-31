import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as crypto from 'crypto';
import { execFileSync } from 'child_process';
import { sharedGate } from './shared-gate';
import * as ttm from 'azure-pipelines-task-lib/mock-test';
import { verifySha256, verifyCachedTool, writeCacheIntegrityMarker } from '../src/terraform-installer';
import { discardArtifactOnFailure } from '@4cloudguru/pipeline-task-core';
import { VerificationFailure } from '@4cloudguru/pipeline-task-core';

/**
 * CLASS TEST — artifact trust (#65 / #78 / #136 / #198 / #204), sibling of
 * azure-pipelines-packer's Tests/ArtifactTrustL0.ts.
 *
 * Defect class: an installed artifact is trusted without the verification the task
 * advertises, or the verification's failure/edge state leaves the install path
 * unrecoverable or silently degraded.
 *
 * Three tables:
 *   A. SITE_ROWS — every trust site the re-runnable signature enumerates across
 *      the WHOLE repo: all three installer tasks, not just this one. A new download
 *      strategy or cache path in any of them shows up here automatically and fails
 *      the enumeration assertion until it is accounted for. This repository no
 *      longer carries that signature: it is the shared `check-artifact-trust`
 *      composite action in 4cloudguru/shared-workflows, which this job `uses:` by
 *      SHA before the suite runs, so the bytes asserted below are the bytes the pin
 *      names.
 *   B. the failure/edge STATES themselves, driven through the real exported helpers:
 *      a checksum mismatch (the artifact must be gone), a zero-length / truncated /
 *      non-hex cache marker, a marker that matches, a marker that does not.
 *   C. the same states end-to-end through the task.
 *
 * Every row is mutation-provable: inverting the guard it exercises turns that row —
 * and only that row's group — RED.
 */

const REPO_ROOT = path.resolve(__dirname, '../../../..');

const TF = 'Tasks/TerraformInstaller/TerraformInstallerV1/src/terraform-installer.ts';
const PA = 'Tasks/PolicyAgentInstaller/PolicyAgentInstallerV1/src/policy-agent-installer.ts';
const TD = 'Tasks/TerraformDocsInstaller/TerraformDocsInstallerV1/src/terraform-docs-installer.ts';
// writeCacheIntegrityMarker/verifyCachedTool live in the shared tool-integrity.ts
// beside the hashing primitives they are built on (#998), one per task's own
// src/ directory (kept byte-identical, guarded by check-shared-modules.js).
const TF_TI = 'Tasks/TerraformInstaller/TerraformInstallerV1/src/tool-integrity.ts';
// The VERIFIER itself is now an installed, verified artifact (#1027/#1118), so it
// is a trust site in its own right: the managed cosign is downloaded, hashed
// against the shipped pin, discarded on a mismatch, and cached with an integrity
// marker exactly like the tools it goes on to verify.
const TF_COS = 'Tasks/TerraformInstaller/TerraformInstallerV1/src/cosign-verifier.ts';
// The GPG verification DECISION is not written in this repository at all:
// verifyDetached is imported from @4cloudguru/pipeline-task-core/gpg, so the
// verifier that was reviewed and the verifier that actually runs are the same
// thing only while that dependency stays pinned at or above the floor the gate
// carries (sethbacon/azure-pipelines-packer#399, where the detector was written).
// Two tasks import it; both are trust sites in their own right.
const TF_GPG = 'Tasks/TerraformInstaller/TerraformInstallerV1/src/gpg-verifier.ts';
const PA_GPG = 'Tasks/PolicyAgentInstaller/PolicyAgentInstallerV1/src/gpg-verifier.ts';
const PA_TI = 'Tasks/PolicyAgentInstaller/PolicyAgentInstallerV1/src/tool-integrity.ts';
const TD_TI = 'Tasks/TerraformDocsInstaller/TerraformDocsInstallerV1/src/tool-integrity.ts';

type SiteRow = { file: string; fn: string; kind: string; verdict: string };

/**
 * Table A. Grouped by task. `VERIFIED` acquisition + `DISCARDS-ON-FAILURE`
 * verification is the shape every fresh-download path must have; the EXEMPT verdicts
 * are the code-verified exceptions, each of which is a real difference in the source's
 * trust root (see the notes on the SUMS-ABSENT rows) rather than a hole.
 */
const SITE_ROWS: SiteRow[] = [
    // Every discardArtifactOnFailure() call site, once per enclosing function. The
    // discard now lives in @4cloudguru/pipeline-task-core, which cannot import the
    // ADO task lib, so the log line naming the deleted artifact is an injected
    // argument — REPORTS-DISCARD means that sink is still being passed.
    { file: TF, fn: 'downloadZipFromHashiCorp', kind: 'DISCARD', verdict: 'REPORTS-DISCARD' },
    // Two discardArtifactOnFailure() calls now (#1024 follow-up): the GPG-verified
    // branch (registry advertises shasums_url + shasums_signature_url) and the
    // checksum-only fallback branch each wrap their own.
    { file: TF, fn: 'downloadZipFromRegistry', kind: 'DISCARD', verdict: 'REPORTS-DISCARD' },
    { file: TF, fn: 'downloadZipFromRegistry', kind: 'DISCARD', verdict: 'REPORTS-DISCARD' },
    { file: TF, fn: 'downloadZipFromMirror', kind: 'DISCARD', verdict: 'REPORTS-DISCARD' },
    { file: TF, fn: 'downloadZipFromOpenTofu', kind: 'DISCARD', verdict: 'REPORTS-DISCARD' },
    { file: PA, fn: 'downloadHashicorpOfficial', kind: 'DISCARD', verdict: 'REPORTS-DISCARD' },
    { file: PA, fn: 'downloadPolicyAgent', kind: 'DISCARD', verdict: 'REPORTS-DISCARD' },
    { file: PA, fn: 'verifyRegistrySums', kind: 'DISCARD', verdict: 'REPORTS-DISCARD' },
    { file: PA, fn: 'downloadOpaOfficial', kind: 'DISCARD', verdict: 'REPORTS-DISCARD' },
    { file: PA, fn: 'downloadFromRegistry', kind: 'DISCARD', verdict: 'REPORTS-DISCARD' },
    { file: PA, fn: 'downloadFromMirror', kind: 'DISCARD', verdict: 'REPORTS-DISCARD' },
    { file: PA, fn: 'verifyMirrorChecksum', kind: 'DISCARD', verdict: 'REPORTS-DISCARD' },
    { file: TD, fn: 'downloadFromRegistry', kind: 'DISCARD', verdict: 'REPORTS-DISCARD' },
    { file: TD, fn: 'verifyChecksumOrSkip', kind: 'DISCARD', verdict: 'REPORTS-DISCARD' },
    { file: TF_COS, fn: 'resolveManagedCosign', kind: 'DISCARD', verdict: 'REPORTS-DISCARD' },

    // ---------------- TerraformInstallerV1: the cosign VERIFIER itself (#1118) -----
    // OpenTofu's authenticity anchor is an external binary, so that binary is an
    // artifact this task installs and must therefore verify like any other. These
    // four rows are the whole point of the managed default: acquire it, hash it
    // against the shipped pin, delete it on a mismatch, and never admit a cache
    // entry that does not match.
    { file: TF_COS, fn: 'resolveManagedCosign', kind: 'CACHE-ADMIT', verdict: 'REVERIFIES-AND-GATES' },
    { file: TF_COS, fn: 'resolveManagedCosign', kind: 'ACQUIRE', verdict: 'VERIFIED' },
    { file: TF_COS, fn: 'resolveManagedCosign', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },

    // ---------------- the delegated GPG verifier itself --------------------------
    // PINNED-DELEGATE means the importing task declares a range for
    // @4cloudguru/pipeline-task-core whose floor is at or above the one the gate
    // enforces (0.9.3), and resolves to a single copy -- so the detached-signature
    // decision that runs is the one that was reviewed. These two rows were invisible
    // to this repository's own copy of the gate until it was synced to canonical:
    // the detector was written in azure-pipelines-packer and finds twice as many
    // sites here as there.
    { file: TF_GPG, fn: 'verifyDetached', kind: 'DELEGATED-VERIFY', verdict: 'PINNED-DELEGATE' },
    { file: PA_GPG, fn: 'verifyDetached', kind: 'DELEGATED-VERIFY', verdict: 'PINNED-DELEGATE' },

    // ---------------- TerraformInstallerV1: terraform (GPG) + OpenTofu (cosign) ----
    { file: TF, fn: 'downloadTerraform', kind: 'CACHE-ADMIT', verdict: 'REVERIFIES-AND-GATES' },
    { file: TF, fn: 'resolveVersionFromHashiCorp', kind: 'LATEST', verdict: 'FAILS-CLOSED' },
    { file: TF, fn: 'downloadZipFromHashiCorp', kind: 'ACQUIRE', verdict: 'VERIFIED' },
    { file: TF, fn: 'downloadZipFromHashiCorp', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: TF, fn: 'downloadZipFromHashiCorp', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: TF, fn: 'downloadZipFromRegistry', kind: 'ACQUIRE', verdict: 'VERIFIED' },
    // GPG-verified branch (#1024 follow-up): verifyGpgSignature authenticates the
    // fetched SHA256SUMS against the pinned HashiCorp key, then verifySha256 checks
    // the zip against the checksum PARSED from that verified content -- both wrapped
    // in the same discardArtifactOnFailure() call, matching downloadZipFromHashiCorp's
    // shape.
    { file: TF, fn: 'downloadZipFromRegistry', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: TF, fn: 'downloadZipFromRegistry', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    // Checksum-only fallback branch: unchanged from before #1024 follow-up, reached
    // only when the registry does not advertise both URLs above.
    { file: TF, fn: 'downloadZipFromRegistry', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: TF, fn: 'downloadZipFromMirror', kind: 'ACQUIRE', verdict: 'VERIFIED' },
    // The reported site of #65 in this repo: a mirror that publishes no SHA256SUMS
    // also publishes nothing for the .sig to sign, so requireGpgSignature is read on
    // that branch too.
    { file: TF, fn: 'downloadZipFromMirror', kind: 'SUMS-ABSENT', verdict: 'HONORS-SIGNATURE-TOGGLE' },
    { file: TF, fn: 'downloadZipFromMirror', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: TF, fn: 'downloadZipFromMirror', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    // The OpenTofu branch of the same discard closure: verifyCosignSignature takes the
    // place verifyGpgSignature has for Terraform, so the function now carries a third
    // verify call, still inside the one discardArtifactOnFailure().
    { file: TF, fn: 'downloadZipFromMirror', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: TF_TI, fn: 'writeCacheIntegrityMarker', kind: 'RECORD-WRITE', verdict: 'ATOMIC-WRITE' },
    { file: TF_TI, fn: 'verifyCachedTool', kind: 'RECORD-READ', verdict: 'VALIDATES-RECORD' },
    { file: TF, fn: 'downloadTofu', kind: 'CACHE-ADMIT', verdict: 'REVERIFIES-AND-GATES' },
    { file: TF, fn: 'resolveVersionFromOpenTofu', kind: 'LATEST', verdict: 'FAILS-CLOSED' },
    { file: TF, fn: 'downloadZipFromOpenTofu', kind: 'ACQUIRE', verdict: 'VERIFIED' },
    { file: TF, fn: 'downloadZipFromOpenTofu', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: TF, fn: 'downloadZipFromOpenTofu', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },

    // ---------------- PolicyAgentInstallerV1: Sentinel (GPG) + OPA (sha256 only) ---
    { file: PA, fn: 'downloadPolicyAgent', kind: 'CACHE-ADMIT', verdict: 'REVERIFIES-AND-GATES' },
    { file: PA, fn: 'downloadPolicyAgent', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: PA, fn: 'downloadHashicorpOfficial', kind: 'ACQUIRE', verdict: 'VERIFIED' },
    { file: PA, fn: 'downloadHashicorpOfficial', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: PA, fn: 'downloadHashicorpOfficial', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: PA, fn: 'downloadOpaOfficial', kind: 'ACQUIRE', verdict: 'VERIFIED' },
    // OPA ships no detached signature — its trust root is the sha256 published beside
    // the asset on the same GitHub release. There is no signature toggle to honor
    // here, and flattening this into the HashiCorp shape would invent one.
    { file: PA, fn: 'downloadOpaOfficial', kind: 'SUMS-ABSENT', verdict: 'EXEMPT-NO-SIGNATURE-TRUST-ROOT' },
    { file: PA, fn: 'downloadOpaOfficial', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: PA, fn: 'downloadFromRegistry', kind: 'ACQUIRE', verdict: 'VERIFIED' },
    { file: PA, fn: 'downloadFromRegistry', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: PA, fn: 'verifyRegistrySums', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: PA, fn: 'verifyRegistrySums', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: PA, fn: 'downloadFromMirror', kind: 'ACQUIRE', verdict: 'VERIFIED' },
    { file: PA, fn: 'downloadFromMirror', kind: 'SUMS-ABSENT', verdict: 'EXEMPT-NO-SIGNATURE-TRUST-ROOT' },
    { file: PA, fn: 'downloadFromMirror', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    // Sentinel IS GPG-rooted, so the same mirror branch that is exempt for OPA above
    // must honor requireGpgSignature here. Same file, two different trust roots.
    { file: PA, fn: 'verifyMirrorChecksum', kind: 'SUMS-ABSENT', verdict: 'HONORS-SIGNATURE-TOGGLE' },
    { file: PA, fn: 'verifyMirrorChecksum', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: PA, fn: 'verifyMirrorChecksum', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: PA, fn: 'downloadTo', kind: 'ACQUIRE', verdict: 'EXEMPT-DELEGATES-TO-CALLER' },
    { file: PA, fn: 'downloadFromMirrorUrl', kind: 'ACQUIRE', verdict: 'EXEMPT-DELEGATES-TO-CALLER' },
    { file: PA_TI, fn: 'writeCacheIntegrityMarker', kind: 'RECORD-WRITE', verdict: 'ATOMIC-WRITE' },
    { file: PA_TI, fn: 'verifyCachedTool', kind: 'RECORD-READ', verdict: 'VALIDATES-RECORD' },

    // ---------------- TerraformDocsInstallerV1: sha256 only, no signature ----------
    { file: TD, fn: 'downloadTerraformDocs', kind: 'CACHE-ADMIT', verdict: 'REVERIFIES-AND-GATES' },
    { file: TD, fn: 'downloadOfficial', kind: 'ACQUIRE', verdict: 'VERIFIED' },
    { file: TD, fn: 'downloadFromRegistry', kind: 'ACQUIRE', verdict: 'VERIFIED' },
    { file: TD, fn: 'downloadFromRegistry', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: TD, fn: 'downloadFromMirror', kind: 'ACQUIRE', verdict: 'VERIFIED' },
    // terraform-docs publishes a .sha256sum and no signature at all: same legitimate
    // exemption as OPA.
    { file: TD, fn: 'verifyChecksumOrSkip', kind: 'SUMS-ABSENT', verdict: 'EXEMPT-NO-SIGNATURE-TRUST-ROOT' },
    { file: TD, fn: 'verifyChecksumOrSkip', kind: 'VERIFY', verdict: 'DISCARDS-ON-FAILURE' },
    { file: TD, fn: 'downloadTo', kind: 'ACQUIRE', verdict: 'EXEMPT-DELEGATES-TO-CALLER' },
    { file: TD, fn: 'downloadFromMirrorUrl', kind: 'ACQUIRE', verdict: 'EXEMPT-DELEGATES-TO-CALLER' },
    { file: TD_TI, fn: 'writeCacheIntegrityMarker', kind: 'RECORD-WRITE', verdict: 'ATOMIC-WRITE' },
    { file: TD_TI, fn: 'verifyCachedTool', kind: 'RECORD-READ', verdict: 'VALIDATES-RECORD' },
];

// --- Table B: the cache-integrity marker's edge states ----------------------

const SIGNED = { source: 'upstream', signatureRequired: true, signed: true };
const SIGNED_LINE = JSON.stringify(SIGNED);

type MarkerRow = {
    what: string;
    /** Marker content; undefined = no marker file. 'MATCH' in it stands for the executable's real digest. */
    marker?: string;
    /** verifyCachedTool outcome: false = unverifiable (escalate), true = verified, 'throws' = real mismatch. */
    expect: true | false | 'throws';
};

/**
 * Rows expecting `false` go RED if the marker's SHA256_PATTERN validation is
 * removed or inverted — they then throw a tampering-shaped CachedToolVerificationFailed,
 * which is exactly the brick #198 describes. The `'throws'` row goes RED if the
 * validation is widened so far that a genuine mismatch stops failing.
 */
const MARKER_ROWS: MarkerRow[] = [
    { what: 'no marker at all (legacy cache entry)', marker: undefined, expect: false },
    { what: 'a zero-length marker (interrupted write)', marker: '', expect: false },
    { what: 'a whitespace-only marker', marker: '   \n', expect: false },
    { what: 'a truncated marker (12 of 64 hex characters)', marker: 'aabbccddeeff', expect: false },
    { what: 'an over-long marker (65 hex characters)', marker: 'a'.repeat(65), expect: false },
    { what: 'a 64-character marker that is not hex', marker: 'z'.repeat(64), expect: false },
    { what: 'a marker carrying a filename as well as a digest', marker: `${'a'.repeat(64)}  terraform`, expect: false },
    { what: 'a record of the verification without a digest', marker: SIGNED_LINE, expect: false },
    { what: 'a digest that is cut off before the record', marker: `${'a'.repeat(63)}\n${SIGNED_LINE}`, expect: false },
    { what: 'a digest alone, which does not say how the tool was verified', marker: 'MATCH', expect: false },
    { what: 'a record cut off in the middle', marker: `MATCH\n${SIGNED_LINE.slice(0, -5)}`, expect: false },
    { what: 'JSON that is not a record', marker: 'MATCH\nnull', expect: false },
    { what: 'a record in which the signature is not a boolean', marker: `MATCH\n${JSON.stringify({ ...SIGNED, signed: 'yes' })}`, expect: false },
    { what: 'a marker of a signed release that matches the cached executable', marker: `MATCH\n${SIGNED_LINE}`, expect: true },
    { what: 'a digest alone that does NOT match (real tampering)', marker: 'b'.repeat(64), expect: 'throws' },
    { what: 'a complete marker that does NOT match (real tampering)', marker: `${'b'.repeat(64)}\n${SIGNED_LINE}`, expect: 'throws' },
    {
        what: 'a marker of an unsigned release that does NOT match', expect: 'throws',
        marker: `${'b'.repeat(64)}\n${JSON.stringify({ ...SIGNED, signed: false, signatureRequired: false })}`,
    },
];

// --- Table C: end-to-end through the task ----------------------------------

/** `failsWith`: the text of the expected error; a row without it must succeed. */
type FlowRow = { fixture: string; what: string; failsWith?: string; forbidText?: string };

const FLOW_ROWS: FlowRow[] = [
    {
        fixture: 'CacheHitVerifyFail',
        what: 'a cache hit whose WELL-FORMED marker does not match the executable (#136)',
        failsWith: 'CachedToolVerificationFailed',
    },
    {
        fixture: 'CacheHitTruncatedMarkerDegrades',
        what: 'a TRUNCATED marker + an unreachable source degrades instead of bricking the version (#198)',
        forbidText: 'CachedToolVerificationFailed',
    },
    {
        fixture: 'CacheHitHashUnavailable',
        what: 'a cache hit with no marker and an unreachable source degrades with a warning (#136 must not over-block)',
    },
    {
        fixture: 'CacheHitReverifyMismatch',
        what: 'a cache hit with no marker whose executable differs from the freshly verified release (#136)',
        failsWith: 'CachedToolReverificationMismatch',
    },
    {
        fixture: 'CacheHitReverifyMirrorWithheld',
        what: 'a reachable MIRROR withholding required material during re-verification — fail closed, not degrade (#136)',
        failsWith: 'Checksum verification is required but the mirror did not publish a SHA256SUMS file',
    },
    {
        fixture: 'CacheHitReverifyRegistryWithheld',
        what: 'a reachable REGISTRY withholding a required sha256 during re-verification — fail closed (#136)',
        failsWith: 'Checksum verification is required but the registry did not provide a sha256',
    },
    {
        fixture: 'CacheHitReverifyGpgFail',
        what: 'a reachable source serving a SHA256SUMS whose signature does not verify during re-verification (#136)',
        failsWith: 'GPG signature verification failed for SHA256SUMS',
    },
    {
        fixture: 'CacheHitVerifyPass',
        what: 'a cache hit whose marker matches installs offline (#136 must not over-block)',
    },
    {
        fixture: 'CacheHitVerifyPassForced',
        what: 'forceOnlineReverification=true escalates online even though the local marker is valid, and still succeeds on a genuine match — the residual #136 reopen names: the marker lives beside the executable it protects, so a valid match alone cannot be trusted as an adversarial control',
        forbidText: 'ReverifyingCachedTool',
    },
];

describe('artifact trust (class test #65/#78/#136/#198/#204)', function () {
    this.timeout(30000);

    // This repository no longer carries the gate: it is the shared composite
    // `check-artifact-trust`, and this job `uses:` it by SHA before the suite runs,
    // which is what makes the bytes asserted here the bytes the pin names.
    // sharedGate() THROWS when it cannot find them — never skips.
    //
    // ONE resolution for BOTH spawn sites in this file: table A points the gate at
    // this repository, describe D below points the SAME binary at a mkdtemp fixture
    // it builds per test. That second spawn is exactly why the composite has to hand
    // the suite a PATH to the gate and not a pre-computed report.
    //
    // Resolved in before() and never at module scope: Tests/L0.ts imports this file
    // among fourteen sibling suites, and a module-level throw prints "Exception
    // during run" and runs ZERO tests in the whole task, hiding every other suite.
    let GATE: string;
    before(() => {
        GATE = sharedGate(REPO_ROOT, 'check-artifact-trust',
            'check-artifact-trust.js', ['lib/package-delegation.js']);
    });

    describe('A. every enumerated trust site in this repo', () => {
        // The signature exits non-zero when it finds residuals, and execFileSync
        // throws on a non-zero exit — capture stdout from the error so a residual
        // fails an ASSERTION below rather than aborting the whole suite at load.
        let report: {
            sites: Array<{ rel: string; fn: string; kind: string; verdict: string; why: string; line: number }>;
            failures: number;
        };
        before(() => {
            let stdout: string;
            try {
                stdout = execFileSync(process.execPath, [GATE, REPO_ROOT, '--json'], { encoding: 'utf8' });
            } catch (err) {
                stdout = String((err as { stdout?: string }).stdout ?? '');
                assert.ok(stdout.trim().startsWith('{'), `signature produced no JSON: ${String(err)}`);
            }
            report = JSON.parse(stdout);
        });

        it('leaves no residual instance of the class anywhere in src/', () => {
            assert.strictEqual(
                report.failures, 0,
                `residual artifact-trust sites:\n${JSON.stringify(report.sites, null, 2)}`,
            );
        });

        it('enumerates exactly the sites this table accounts for', () => {
            const key = (s: { rel?: string; file?: string; kind: string; fn: string; verdict: string }) =>
                `${s.rel ?? s.file}:${s.kind}:${s.fn}:${s.verdict}`;
            assert.deepStrictEqual(
                report.sites.map(key).sort(), SITE_ROWS.map(key).sort(),
                'a trust site appeared, vanished, or changed verdict — add it to SITE_ROWS with its verdict',
            );
        });

        for (const row of SITE_ROWS) {
            it(`${row.file.split('/')[1]} ${row.fn}() [${row.kind}] is ${row.verdict}`, () => {
                const site = report.sites.find(s => s.rel === row.file && s.fn === row.fn && s.kind === row.kind && s.verdict === row.verdict);
                assert.ok(site, `site not found with that verdict: ${row.file} ${row.fn} [${row.kind}] ${row.verdict}`);
            });
        }
    });

    describe('B1. a verification failure discards the artifact (#204)', () => {
        // mkdtempSync creates a unique 0700 directory atomically. A Math.random()
        // name in the shared temp dir is guessable and the write is not O_EXCL, so
        // a local user could pre-plant a symlink at that path and redirect it
        // (CWE-377/378) -- the reason src/ uses secure-temp.ts.
        function tempArtifact(content: string): string {
            const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'artifact-trust-'));
            const file = path.join(dir, 'artifact.zip');
            fs.writeFileSync(file, content);
            return file;
        }

        it('a checksum MISMATCH deletes the downloaded artifact', async () => {
            const artifact = tempArtifact('tampered-zip-bytes');
            try {
                await assert.rejects(
                    discardArtifactOnFailure(artifact, () => verifySha256(artifact, 'a'.repeat(64))),
                    /SHA256|Sha256/,
                );
                assert.ok(!fs.existsSync(artifact), 'a checksum-mismatched artifact must not be left on disk');
            } finally {
                try { fs.unlinkSync(artifact); } catch { /* already gone, which is the point */ }
            }
        });

        it('a SIGNATURE failure deletes the downloaded artifact', async () => {
            const artifact = tempArtifact('unsigned-zip-bytes');
            try {
                await assert.rejects(
                    discardArtifactOnFailure(artifact, async () => { throw new VerificationFailure('GPG signature verification failed for SHA256SUMS'); }),
                    /GPG signature verification failed/,
                );
                assert.ok(!fs.existsSync(artifact), 'an artifact whose signature failed must not be left on disk');
            } finally {
                try { fs.unlinkSync(artifact); } catch { /* already gone */ }
            }
        });

        it('a PASSING verification keeps the artifact (the guard must not delete good downloads)', async () => {
            const artifact = tempArtifact('good-zip-bytes');
            const digest = crypto.createHash('sha256').update(fs.readFileSync(artifact)).digest('hex');
            try {
                await discardArtifactOnFailure(artifact, () => verifySha256(artifact, digest));
                assert.ok(fs.existsSync(artifact), 'a verified artifact must survive');
            } finally {
                try { fs.unlinkSync(artifact); } catch { /* best effort */ }
            }
        });

        it('an unlink failure does not mask the verification error', async () => {
            const missing = path.join(os.tmpdir(), `artifact-trust-absent-${process.pid}.zip`);
            await assert.rejects(
                discardArtifactOnFailure(missing, async () => { throw new VerificationFailure('checksum mismatch'); }),
                /checksum mismatch/,
            );
        });

        it('the discard is reported to the caller-supplied debug sink, naming the artifact', async () => {
            // The sink is the operator's ONLY signal that a rejected artifact was
            // removed. It is injected because the package does not import the ADO
            // task lib, which makes it a parameter a caller can silently omit —
            // exactly the kind of loss no other assertion here would notice.
            const artifact = tempArtifact('tampered-zip-bytes');
            const logged: string[] = [];
            try {
                await assert.rejects(
                    discardArtifactOnFailure(
                        artifact,
                        () => verifySha256(artifact, 'a'.repeat(64)),
                        { debug: (message: string) => { logged.push(message); } },
                    ),
                    /SHA256|Sha256/,
                );
                assert.ok(
                    logged.some(m => m.includes(artifact) && /discard/i.test(m)),
                    `the discard must be reported to the debug sink and name the artifact. logged: ${JSON.stringify(logged)}`,
                );
            } finally {
                try { fs.unlinkSync(artifact); } catch { /* already discarded, which is the point */ }
            }
        });
    });

    describe('B2. the cache-integrity marker\'s edge states (#198/#136)', () => {
        const MARKER = '.installer-verified.sha256';
        let root: string;
        let dir: string;
        let exe: string;

        beforeEach(() => {
            root = fs.mkdtempSync(path.join(os.tmpdir(), 'artifact-trust-cache-'));
            dir = path.join(root, 'x64'); // as in the tool cache: the marker goes beside it
            fs.mkdirSync(dir);
            exe = path.join(dir, 'terraform');
            fs.writeFileSync(exe, 'cached-terraform-binary');
        });
        afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });

        const actualDigest = () => crypto.createHash('sha256').update(fs.readFileSync(exe)).digest('hex');

        for (const row of MARKER_ROWS) {
            it(`${row.expect === 'throws' ? 'fails on' : `reports ${row.expect} for`} ${row.what}`, async () => {
                if (row.marker !== undefined) {
                    fs.writeFileSync(dir + MARKER, row.marker.replace('MATCH', actualDigest()));
                }
                if (row.expect === 'throws') {
                    await assert.rejects(verifyCachedTool(dir, exe, 'terraform 1.9.8', SIGNED));
                    return;
                }
                assert.strictEqual(await verifyCachedTool(dir, exe, 'terraform 1.9.8', SIGNED), row.expect);
            });
        }

        it('writes the marker atomically, leaving no temp file behind', async () => {
            await writeCacheIntegrityMarker(dir, exe, SIGNED);
            assert.strictEqual(fs.readFileSync(dir + MARKER, 'utf8'), `${actualDigest()}\n${SIGNED_LINE}`);
            assert.deepStrictEqual(
                fs.readdirSync(root).filter(f => f.endsWith('.tmp')), [],
                'an atomic write must not leave a temp file behind',
            );
        });

        it('heals a torn marker: re-writing restores a verifiable entry', async () => {
            fs.writeFileSync(dir + MARKER, 'aabbccddeeff');
            assert.strictEqual(await verifyCachedTool(dir, exe, 'terraform 1.9.8', SIGNED), false, 'a torn marker must read as unverifiable');
            await writeCacheIntegrityMarker(dir, exe, SIGNED);
            assert.strictEqual(await verifyCachedTool(dir, exe, 'terraform 1.9.8', SIGNED), true, 're-writing must restore a verifiable entry');
        });
    });

    describe('C. the same states end-to-end through the task', () => {
        before(() => {
            delete process.env.NODE_OPTIONS;
            (ttm.MockTestRunner.prototype as unknown as { getNodePath: () => string }).getNodePath = function () {
                return process.execPath;
            };
        });

        for (const row of FLOW_ROWS) {
            it(`${row.failsWith ? 'fails' : 'installs'} when ${row.what}`, async () => {
                const tr = new ttm.MockTestRunner(path.join(__dirname, `${row.fixture}.js`));
                await tr.runAsync();
                const detail = `\nSTDOUT: ${tr.stdout}\nSTDERR: ${tr.stderr}`;
                if (row.failsWith) {
                    const reason = row.failsWith;
                    assert.ok(tr.failed, `task should have failed (${row.fixture})${detail}`);
                    assert.ok(tr.errorIssues.some((e) => e.includes(reason)), `should fail with "${reason}" (${row.fixture})${detail}`);
                } else {
                    assert.ok(tr.succeeded, `task should have succeeded (${row.fixture})${detail}`);
                    assert.strictEqual(tr.errorIssues.length, 0, `should have no errors (${row.fixture})${detail}`);
                }
                if (row.forbidText) {
                    assert.ok(
                        !tr.stdout.includes(row.forbidText),
                        `"${row.forbidText}" must not appear — an unverifiable marker must not be reported as tampering (${row.fixture})${detail}`,
                    );
                }
            });
        }
    });

    describe('D. cross-file CACHE-ADMIT resolution is not over-widened (#998)', () => {
        // Proves the artifact-trust gate resolving names imported from a
        // sibling module (so writeCacheIntegrityMarker/verifyCachedTool could move
        // into tool-integrity.ts without blinding the gate) did not also make it
        // stop catching a GENUINELY blind cache admission. Two synthetic files a
        // real installer's shape, minus everything not needed for the classification:
        // one whose CACHE-ADMIT function calls a reader imported from a sibling (the
        // capability this issue added) and re-verifies, one whose CACHE-ADMIT
        // function calls nothing at all (still blind, must still fail). A third
        // sibling carries the 64-hex validator pattern the reader imports rather than
        // declares itself, proving hexConsts resolves across the same import too.
        let dir: string;

        beforeEach(() => {
            dir = fs.mkdtempSync(path.join(os.tmpdir(), 'artifact-trust-crossfile-'));
            fs.mkdirSync(path.join(dir, 'src'));
            fs.writeFileSync(path.join(dir, 'src', 'hex-pattern.ts'),
                `export const MARKER_HEX_PATTERN = /^[a-fA-F0-9]{64}$/;\n`);
            fs.writeFileSync(path.join(dir, 'src', 'reader.ts'), [
                `import * as fs from 'fs';`,
                `import { MARKER_HEX_PATTERN } from './hex-pattern';`,
                ``,
                `export function verifyMarker(markerPath: string, expected: string): boolean {`,
                `    const stored = fs.readFileSync(markerPath, 'utf8');`,
                `    if (!MARKER_HEX_PATTERN.test(stored)) return false;`,
                `    return stored === expected;`,
                `}`,
                ``,
                `export function writeMarker(markerPath: string, digestValue: string): void {`,
                `    const tmp = markerPath + '.tmp';`,
                `    fs.writeFileSync(tmp, digestValue);`,
                `    fs.renameSync(tmp, markerPath);`,
                `}`,
                ``,
            ].join('\n'));
            fs.writeFileSync(path.join(dir, 'src', 'admit-crossfile.ts'), [
                `import { verifyMarker, writeMarker } from './reader';`,
                ``,
                `export async function downloadWithCrossFileReverify(markerPath: string, expected: string): Promise<void> {`,
                `    const cached = findLocalTool('thing', '1.0.0');`,
                `    if (cached) {`,
                `        const verified = verifyMarker(markerPath, expected);`,
                `        if (verified) {`,
                `            writeMarker(markerPath, expected);`,
                `        }`,
                `    }`,
                `}`,
                ``,
            ].join('\n'));
            fs.writeFileSync(path.join(dir, 'src', 'admit-blind.ts'), [
                `export async function downloadBlindly(): Promise<void> {`,
                `    const cached = findLocalTool('other-thing', '2.0.0');`,
                `    if (cached) {`,
                `        // no re-verification of any kind`,
                `    }`,
                `}`,
                ``,
            ].join('\n'));
        });
        afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

        function siteFor(fnName: string) {
            // The SAME resolved gate as table A, pointed at the fixture directory
            // instead of at this repository — a report file could not serve this.
            let stdout: string;
            try {
                stdout = execFileSync(process.execPath, [GATE, dir, '--json'], { encoding: 'utf8' });
            } catch (err) {
                // The blind fixture is EXPECTED to fail the gate (exit 1) — that is
                // what this test is proving still happens. Only the JSON on stdout
                // matters here, same as Table A above.
                stdout = String((err as { stdout?: string }).stdout ?? '');
                assert.ok(stdout.trim().startsWith('{'), `signature produced no JSON: ${String(err)}`);
            }
            const report = JSON.parse(stdout) as { sites: Array<{ fn: string; kind: string; verdict: string }> };
            return report.sites.find((s) => s.fn === fnName && s.kind === 'CACHE-ADMIT');
        }

        it('still reports TRUSTS-CACHE-BLINDLY for a cache-admit site with no reverification at all', () => {
            const site = siteFor('downloadBlindly');
            assert.strictEqual(site?.verdict, 'TRUSTS-CACHE-BLINDLY',
                'cross-file resolution must not exonerate a site that calls no reader, local or imported');
        });

        it('reports REVERIFIES-AND-GATES when the reader/writer are imported from a sibling file', () => {
            const site = siteFor('downloadWithCrossFileReverify');
            assert.strictEqual(site?.verdict, 'REVERIFIES-AND-GATES',
                'a cache-admit site that calls an imported reader and gates an imported writer on its result must not read as blind merely because the pair live in another file');
        });
    });
});
