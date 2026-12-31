import * as assert from 'assert';
import * as ttm from 'azure-pipelines-task-lib/mock-test';
import * as path from 'path';
import * as os from 'os';

// Direct unit tests for the cosign verifier (version-bound certificate-identity +
// fail-closed behavior). Registered alongside the integration suite below.
import './CosignVerifierL0';
// The shipped sigstore/cosign pin table the managed verifier install is anchored
// to (#1027/#1118): asset names, digest shape, and the platforms that have no pin.
import './CosignPinsL0';
// Table-driven class test for the "a verification control is satisfiable without
// verifying" defect class (#1027/#1118): which cosign binary each configuration
// would actually execute, with a real stub planted on PATH.
import './ManagedVerifierResolutionL0';
// Direct unit tests for the GPG signature gate exercising the REAL gpg-verifier
// (real openpgp signatures, wrong-key rejection, HashiCorp trust-root canary) — #497.
import './GpgVerifierL0';
// Direct unit tests for the http-client timeout guard.
import './HttpClientL0';
// Direct unit tests for the shared bounded-backoff retry helper (retry.ts), which
// the http-client withRetry now delegates to (#645).
import './RetryL0';
// Direct unit tests for the checksum/sha256/platform helpers exercising a REAL
// computed digest (verifySha256 against real file bytes and real crypto) (#636).
import './InstallerHelpersL0';
// Direct unit tests for the optional registry download_url host allowlist.
import './RegistryAllowedHostsL0';
// Direct unit tests for the shared registry-version-resolver module (#681).
import './RegistryVersionResolverL0';
// Direct unit tests for the shared url-secret-redaction module (#776).
import './UrlSecretRedactionL0';
// Table-driven: what a cache hit that has to be verified again does with each kind of
// answer, and the rule that decides it (fetch-errors.ts).
import './CacheRecheckL0';
import './CacheContentsL0';
import './CacheTrustL0';
import './FetchErrorsL0';

// Table-driven class test for the egress-authorization defect class
// (#161/#191/#200/#201, sibling azure-pipelines-packer #161). Imported for its
// side effect of registering the suite.
import './EgressAuthorizationL0';
// Table-driven class test for the artifact-trust defect class (#65/#78/#136/#198/#204):
// every path by which a binary becomes trusted, across ALL THREE installer tasks, plus
// the failure/edge states of the verification itself.
import './ArtifactTrustL0';
// Table-driven class test for the network-retry-coverage defect class (#879/#891).
import './NetworkRetryClassL0';
// End-to-end coverage for index.ts's SIGTERM/SIGINT/uncaughtException/
// unhandledRejection registration (#1113).
import './SignalHandlerL0';

describe('TerraformInstaller Test Suite', function () {

    before(() => {
        // Prevent VSCode debug path-with-spaces issue when spawning child processes
        delete process.env.NODE_OPTIONS;
        // Use the current Node executable instead of downloading a versioned one
        (ttm.MockTestRunner.prototype as any).getNodePath = function () {
            return process.execPath;
        };
    });

    after(() => { });

    function runValidations(validator: () => void, tr: ttm.MockTestRunner) {
        try {
            validator();
        } catch (error) {
            console.log("STDERR", tr.stderr);
            console.log("STDOUT", tr.stdout);
            throw error;
        }
    }

    // #189: the two scenarios below point the mock runner at ../src/index.js
    // itself, not at the RunInstaller.js re-implementation, so the declared
    // task.json execution entry point is exercised (and measured — it is no
    // longer excluded in .nycrc.json) on both its success and its fail-closed path.
    it('EntryPointInstallSuccess', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'EntryPointInstallSuccess.js'));
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
            assert.ok(
                tr.stdout.includes('EntryPoint test: prependPath(' + path.join(path.sep + 'opt', 'hostedtoolcache', 'terraform', '1.9.5', 'x64') + ')'),
                'src/index.ts must prepend the install directory to PATH when PATH does not already start with it. stdout: ' + tr.stdout
            );
            assert.ok(
                tr.stdout.includes('Terraform v1.9.5'),
                'src/index.ts must run the post-install `terraform version` verification. stdout: ' + tr.stdout
            );
        }, tr);
    });

    it('EntryPointVersionLoggingCommandsBlocked — logging commands in `terraform version` output never reach the agent', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'EntryPointVersionLoggingCommandsBlocked.js'));
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'an injected task.complete must not fail the install. errors: ' + tr.errorIssues);
            assert.strictEqual(tr.warningIssues.length, 0, 'an injected task.issue must not raise a warning: ' + tr.warningIssues);
            for (const marker of [/^##vso\[task\.setvariable variable=injected/m, /^##vso\[task\.issue type=warning;\]injected/m, /^##vso\[task\.complete result=Failed;\]injected/m]) {
                assert.ok(!marker.test(tr.stdout), marker + ' reached the agent unfiltered');
            }
            assert.ok(tr.stdout.includes('##_vso[task.setvariable variable=injected]pwned'), 'the line stays visible in the log, neutralized');
        }, tr);
    });

    it('EntryPointVerifyFail', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'EntryPointVerifyFail.js'));
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.failed, 'src/index.ts must fail closed when the post-install verification fails');
            assert.ok(tr.errorIssues.some((e) => e.includes('failed with return code: 1')), 'should fail with "failed with return code: 1". errors: ' + tr.errorIssues);
        }, tr);
    });

    // --- HashiCorp download source ---

    it('hashicorp latest: should resolve version from checkpoint API and download', async () => {
        const tp = path.join(__dirname, 'HashiCorpLatestSuccess.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    it('hashicorp specific version: should skip checkpoint API and download directly', async () => {
        const tp = path.join(__dirname, 'HashiCorpSpecificVersionSuccess.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    // --- 'latest' checkpoint resolution: fail closed. Both a transient request
    // failure and a malformed API response are now fatal rather than silently
    // downgrading to a hardcoded pinned version (a selective outage of only the
    // version-resolution endpoint must not force a stale/downgraded install). ---

    it('hashicorp latest checkpoint down: fails closed instead of silently downgrading', async () => {
        const tp = path.join(__dirname, 'HashiCorpLatestCheckpointDownFallback.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed closed');
            assert(
                tr.errorIssues.some((e) => /resolve the latest Terraform version/i.test(e)),
                'should fail because the latest version could not be resolved. errors: ' + tr.errorIssues
            );
        }, tr);
    });

    it('hashicorp latest checkpoint invalid response: fails instead of silently downgrading', async () => {
        const tp = path.join(__dirname, 'HashiCorpLatestCheckpointInvalidResponseFail.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.errorIssues.some((e) => e.includes('missing current_version')), 'should fail with "missing current_version". errors: ' + tr.errorIssues);
        }, tr);
    });

    it('path prepended: installed terraform directory is added to PATH', async () => {
        const tp = path.join(__dirname, 'PathPrependedOnInstall.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(
                tr.stdout.includes('PREPEND_PATH_CALLED:/tmp/terraform-cached'),
                'installed terraform directory should be prepended to PATH so PipelineTerraformTask can find it via tasks.which()',
            );
        }, tr);
    });

    // --- Cache hit ---

    it('cached install: should use cached tool and skip download', async () => {
        const tp = path.join(__dirname, 'CachedInstallSuccess.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    // --- Cache-hit re-verification (#496): a version cached by a possibly-earlier
    // job is re-verified against a local integrity marker recorded at the original
    // verified download, rather than trusted unconditionally on every cache hit. ---

    it('cache hit verify pass: stored integrity marker matches, proceeds silently', async () => {
        const tp = path.join(__dirname, 'CacheHitVerifyPass.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    it('cache hit verify pass, forceOnlineReverification=true: a valid marker is NOT trusted, escalates online anyway', async () => {
        const tp = path.join(__dirname, 'CacheHitVerifyPassForced.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            assert(
                tr.stdout.includes('REVERIFY_DOWNLOAD_CALLED:'),
                'a valid marker must not skip the online check when forced. stdout: ' + tr.stdout
            );
            assert(
                tr.stdout.includes('ForcingOnlineReverification'),
                'must announce this as a FORCED escalation, not the no-marker one. stdout: ' + tr.stdout
            );
            assert(
                !tr.stdout.includes('ReverifyingCachedTool'),
                'must not claim no marker was found when one existed and passed. stdout: ' + tr.stdout
            );
        }, tr);
    });

    it('cache hit verify pass, forceOnlineReverification=true, TOFU: the separate tofu call site is also covered', async () => {
        const tp = path.join(__dirname, 'CacheHitVerifyPassForcedTofu.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            assert(
                tr.stdout.includes('REVERIFY_DOWNLOAD_CALLED:'),
                'a valid marker must not skip the online check when forced. stdout: ' + tr.stdout
            );
            assert(
                tr.stdout.includes('ForcingOnlineReverification'),
                'must announce this as a FORCED escalation, not the no-marker one. stdout: ' + tr.stdout
            );
            assert(
                !tr.stdout.includes('ReverifyingCachedTool'),
                'must not claim no marker was found when one existed and passed. stdout: ' + tr.stdout
            );
        }, tr);
    });

    it('cache hit verify fail: stored integrity marker mismatches, rejects the cached copy', async () => {
        const tp = path.join(__dirname, 'CacheHitVerifyFail.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some((e) => e.includes('CachedToolVerificationFailed')),
                'should fail via the cache integrity re-verification. errors: ' + tr.errorIssues
            );
        }, tr);
    });

    // --- Cache-hit remote re-verification (#496, second half): a cache hit with
    // NO stored marker (cached before markers existed, or cached by a job with
    // verification disabled) is re-downloaded through the normal verified path
    // and compared against the cached executable — failing closed on a mismatch
    // or a signature/checksum verification failure, and degrading gracefully
    // (warn + trust the cache) only when the source is unreachable, so
    // offline/air-gapped cache reuse keeps working. ---

    it('cache hit, no marker, source unreachable: degrades to trusting the cache with a warning', async () => {
        const tp = path.join(__dirname, 'CacheHitHashUnavailable.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            assert(
                tr.stdout.includes('ReverifyingCachedTool'),
                'should announce the re-verification attempt. stdout: ' + tr.stdout
            );
            assert(
                tr.warningIssues.some((w) => w.includes('CachedToolReverificationUnavailable')),
                'should warn that re-verification material was unavailable. warnings: ' + tr.warningIssues
            );
        }, tr);
    });

    it('cache hit, no marker, source unreachable, requireOnlineReverification=true: fails closed instead of degrading (#778)', async () => {
        const tp = path.join(__dirname, 'CacheHitHashUnavailableStrict.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed closed');
            assert(
                tr.errorIssues.some((e) => e.includes('CachedToolReverificationSourceUnreachable')),
                'should fail via the strict-mode source-unreachable error. errors: ' + tr.errorIssues
            );
            assert(
                tr.warningIssues.every((w) => !w.includes('CachedToolReverificationUnavailable')),
                'must NOT also emit the degrade-with-warning message when failing closed. warnings: ' + tr.warningIssues
            );
        }, tr);
    });

    it('cache hit, no marker: re-downloads, matches, writes the integrity marker', async () => {
        const tp = path.join(__dirname, 'CacheHitReverifyPass.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            assert(
                tr.stdout.includes('REVERIFY_DOWNLOAD_CALLED:'),
                'should have re-downloaded the release to re-verify the cache entry. stdout: ' + tr.stdout
            );
            assert(
                tr.stdout.includes('MARKER_WRITTEN:') && tr.stdout.includes('.installer-verified.sha256'),
                'should write the integrity marker after a successful re-verification. stdout: ' + tr.stdout
            );
        }, tr);
    });

    it('cache hit, no marker: cached executable mismatches the verified release, rejects it', async () => {
        const tp = path.join(__dirname, 'CacheHitReverifyMismatch.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some((e) => e.includes('CachedToolReverificationMismatch')),
                'should fail closed via the re-verification mismatch. errors: ' + tr.errorIssues
            );
        }, tr);
    });

    it('cache hit, no marker: re-verification signature failure fails closed (not degraded)', async () => {
        const tp = path.join(__dirname, 'CacheHitReverifyGpgFail.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed closed');
            assert(
                tr.errorIssues.some((e) => e.includes('GPG signature verification failed')),
                'failure should stem from the signature verification. errors: ' + tr.errorIssues
            );
            assert(
                tr.warningIssues.every((w) => !w.includes('CachedToolReverificationUnavailable')),
                'a verification failure must not be degraded to the availability warning. warnings: ' + tr.warningIssues
            );
        }, tr);
    });

    it('cache hit, no marker, requireChecksum=false: skips remote re-verification', async () => {
        const tp = path.join(__dirname, 'CacheHitReverifySkipped.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            assert(
                !tr.stdout.includes('DOWNLOAD_ATTEMPTED:'),
                'should not attempt any download when the operator opted out. stdout: ' + tr.stdout
            );
            assert(
                tr.stdout.includes('skipping remote re-verification'),
                'should log a debug note that re-verification was skipped. stdout: ' + tr.stdout
            );
        }, tr);
    });

    // --- Cache-hit re-verification fails closed when required material is WITHHELD
    // by a REACHABLE source (#589), distinct from an unreachable source (which still
    // degrades — see CacheHitHashUnavailable above). Both exercise the real reverify
    // classification (the subject module is not mocked). ---

    it('cache hit, no marker: reachable registry withholds required sha256, fails closed (not degraded)', async () => {
        const tp = path.join(__dirname, 'CacheHitReverifyRegistryWithheld.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed closed');
            assert(
                tr.errorIssues.some((e) => /Checksum verification is required/i.test(e)),
                'failure should stem from the withheld required checksum. errors: ' + tr.errorIssues
            );
            assert(
                tr.warningIssues.every((w) => !w.includes('CachedToolReverificationUnavailable')),
                'a withheld-material policy failure must NOT be degraded to the availability warning. warnings: ' + tr.warningIssues
            );
        }, tr);
    });

    it('cache hit, no marker: reachable mirror withholds required SHA256SUMS, fails closed (not degraded)', async () => {
        const tp = path.join(__dirname, 'CacheHitReverifyMirrorWithheld.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed closed');
            assert(
                tr.errorIssues.some((e) => /Checksum verification is required|SHA256SUMS/i.test(e)),
                'failure should stem from the withheld required SHA256SUMS. errors: ' + tr.errorIssues
            );
            assert(
                tr.warningIssues.every((w) => !w.includes('CachedToolReverificationUnavailable')),
                'a withheld-material policy failure must NOT be degraded to the availability warning. warnings: ' + tr.warningIssues
            );
        }, tr);
    });

    // --- Operator mirror/registry URL userinfo redaction (#586) ---
    it('mirror URL with userinfo: strips credentials from the output variable and masks them', async () => {
        const tp = path.join(__dirname, 'MirrorUserInfoRedacted.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
            // The credential is registered as a secret so the agent masks it everywhere.
            assert(
                tr.stdout.includes('##vso[task.setsecret]s3cr3t'),
                'the embedded password should be registered as a secret. stdout: ' + tr.stdout
            );
            // The persisted variable must carry the userinfo-stripped URL (a downstream
            // task reads this value directly). If it were NOT stripped, the setvariable
            // value would be mirror:https://user:s3cr3t@... (or masked mirror:https://***@...)
            // and this exact substring would be absent.
            assert(
                tr.stdout.includes('mirror:https://artifacts.example.com/hashicorp/terraform'),
                'terraformDownloadedFrom should store the userinfo-stripped mirror URL. stdout: ' + tr.stdout
            );
        }, tr);
    });

    // --- Registry download source ---

    it('registry specific version: should download from pre-signed URL with SHA256 verification', async () => {
        const tp = path.join(__dirname, 'RegistrySpecificVersionSuccess.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    // #1024: the registry path verifies a checksum the REGISTRY asserts, with no
    // signature verifier anywhere -- unlike the hashicorp and mirror paths, which
    // check SHA256SUMS against the pinned HashiCorp GPG key. A successful install
    // here previously read identically to a GPG-anchored one. requireGpgSignature
    // is hidden on this path by a task.json visibleRule, which is UI-only: a YAML
    // pipeline can set it to true and silently get nothing.
    it('registry specific version: should warn that the trust anchor is checksum-only even when the checksum verifies (#1024)', async () => {
        const tp = path.join(__dirname, 'RegistrySpecificVersionSuccess.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'the install still succeeds -- this is a disclosure, not a failure');
            assert(
                tr.warningIssues.some(w => w.includes('loc_mock_RegistryTrustAnchorIsChecksumOnly')),
                'a checksum-verified registry install must still disclose that no signature was verified. warnings: '
                + tr.warningIssues,
            );
        }, tr);
    });

    // #1024 follow-up: once the registry advertises shasums_url AND
    // shasums_signature_url (terraform-registry-backend v1.2.5+ with GPG
    // verification enabled), the checksum-only disclosure above no longer
    // applies -- the registry path now verifies against the same pinned
    // HashiCorp key the hashicorp/mirror sources use.
    it('registry specific version: GPG-verifies SHA256SUMS and does NOT warn checksum-only when the registry advertises a signature', async () => {
        const tp = path.join(__dirname, 'RegistryGpgVerified.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
            assert(
                !tr.warningIssues.some(w => w.includes('RegistryTrustAnchorIsChecksumOnly')),
                'must not disclose checksum-only trust once a real signature was verified. warnings: ' + tr.warningIssues,
            );
            assert(
                tr.stdout.includes('REGISTRY_GPG_VERIFY_CALLED:https://registry.example.com/storage/1.9.8/SHA256SUMS.terraform.sig?sig=def:required=true:key=hashicorp'),
                'verifyGpgSignature must be called with the registry-advertised shasums_signature_url, requireGpgSignature (default true) and HashiCorp\'s pinned key. stdout: ' + tr.stdout,
            );
            for (const token of ['abc', 'def']) {
                assert(tr.stdout.includes(`##vso[task.setsecret]${token}${os.EOL}`), 'the access tokens in both URLs must be masked. stdout: ' + tr.stdout);
            }
        }, tr);
    });

    // M7 mutation-coverage gap: RegistryGpgVerified above always mocks
    // verifyGpgSignature to return true, so the `if (!gpgVerified)` disclosure
    // guard on this branch was never exercised in its false state. Here the .sig
    // is genuinely absent and requireGpgSignature is false (a permitted skip),
    // so the caller must still disclose RegistryTrustAnchorIsChecksumOnly.
    it('registry specific version: discloses checksum-only trust when GPG verification of a signed SHA256SUMS was permitted to be skipped', async () => {
        const tp = path.join(__dirname, 'RegistryGpgOptOutDisclosesWarning.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'the install still succeeds -- this is a disclosure, not a failure');
            assert(
                tr.warningIssues.some(w => w.includes('loc_mock_RegistryTrustAnchorIsChecksumOnly')),
                'a registry install whose signed SHA256SUMS GPG verification was permitted to be skipped must still disclose checksum-only trust. warnings: '
                + tr.warningIssues,
            );
        }, tr);
    });

    it('registry shasums host: rejects a shasums_url host not in the allowlist, before fetching it', async () => {
        const tp = path.join(__dirname, 'RegistryShasumsHostReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some(e => e.includes('RegistryDownloadHostNotAllowed')),
                'should fail via the same disallowed-host check download_url uses. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    it('registry specific version: fails closed when the registry-advertised signature does not verify', async () => {
        const tp = path.join(__dirname, 'RegistryGpgVerifyFail.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'a signature that fails verification must fail the task, not degrade to checksum-only trust');
            assert(
                tr.errorIssues.some(e => e.includes('signature does not match')),
                'the failure must surface why. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    // M4 mutation-coverage gap: `if (!shasumsUrl.includes(version))` (#1104/17)
    // rejects a registry-advertised shasums_url that names a DIFFERENT version
    // than requested. No existing fixture ever set shasums_url to a mismatched
    // version, so mutating that guard away survived.
    it('registry specific version: rejects a shasums_url that does not reference the requested version (#1104/17, M4)', async () => {
        const tp = path.join(__dirname, 'RegistryShasumsVersionMismatchReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'a shasums_url naming a different version must fail the task');
            assert(
                tr.errorIssues.some(e => e.includes('does not reference the requested version 1.9.8')),
                'the failure must surface the version-mismatch guard\'s own message. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    // M5 mutation-coverage gap: `if (data.filename && data.filename !== expectedZipFileName)`
    // (#1104/17) rejects a registry-supplied filename that does not match the
    // expected zip name for the requested version. No existing fixture ever set
    // data.filename to a mismatched value, so mutating that guard away survived.
    it('registry specific version: rejects a registry-supplied filename that does not match the expected zip name (#1104/17, M5)', async () => {
        const tp = path.join(__dirname, 'RegistryFilenameMismatchReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'a registry-supplied filename that does not match the expected zip name must fail the task');
            assert(
                tr.errorIssues.some(e => e.includes('does not match the expected filename for the requested version 1.9.8')),
                'the failure must surface the filename-mismatch guard\'s own message. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    // --- Registry pre-signed download-URL token masking (#352) ---
    // The registry download_url carries a live storage credential in its query
    // string and tool-lib logs the URL at INFO. Assert every token component is
    // registered as a secret (so the agent masks it) while benign params stay
    // visible.
    it('registry download token masking: sensitive query params are registered as secrets', async () => {
        const tp = path.join(__dirname, 'RegistryDownloadTokenMasked.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            const maskedTokens = [
                'AWSSIGNATUREtoken1111',   // X-Amz-Signature
                'AWSCREDENTIALtoken2222',  // X-Amz-Credential
                'AWSSECURITYtoken3333',    // X-Amz-Security-Token
                'GOOGSIGNATUREtoken4444',  // X-Goog-Signature
                'GOOGCREDENTIALtoken5555', // X-Goog-Credential
                'AZURESIGtoken6666'        // Azure SAS sig
            ];
            for (const token of maskedTokens) {
                assert(
                    tr.stdout.includes('##vso[task.setsecret]' + token),
                    `expected ##vso[task.setsecret] for token ${token}. stdout: ${tr.stdout}`
                );
            }
            // Benign query parameters must NOT be masked (guards against over-redaction).
            assert(!tr.stdout.includes('##vso[task.setsecret]20260703T000000Z'),
                'benign X-Amz-Date must not be registered as a secret');
            assert(!tr.stdout.includes('##vso[task.setsecret]host'),
                'benign X-Amz-SignedHeaders must not be registered as a secret');
        }, tr);
    });

    it('registry allowed host: should succeed when download_url host matches the allowlist', async () => {
        const tp = path.join(__dirname, 'RegistryAllowedHostAccept.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    it('registry disallowed host: should reject a download_url host not in the allowlist', async () => {
        const tp = path.join(__dirname, 'RegistryAllowedHostReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            // Hostname-matching correctness (exact match / *.suffix wildcard, parsed via
            // new URL().hostname rather than a raw substring check) is proven directly by
            // RegistryAllowedHostsL0's isRegistryHostAllowed unit tests; this only needs
            // to confirm the disallowed-host error path is the one that actually fired.
            assert(
                tr.errorIssues.some(e => e.includes('RegistryDownloadHostNotAllowed')),
                'should fail via the disallowed-host check. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    // #1110 finding 2 (class fix): registryUrl / mirrorBaseUrl are bases a fixed
    // path is concatenated onto, so '?' or '#' in them retargets the request while
    // the host allowlist sees nothing. Asserted on the guard's own message: the
    // fixtures also mock the client to throw, so bare failure would pass without it.
    // #1105 finding 1 (class): a credential in a URL input must never reach a
    // log-visible line -- including task-lib's own `<input>=<value>` debug line,
    // which getInput() writes raw at read time. `##vso[task.setsecret]` lines
    // are how the value is registered and never reach the log, so they are
    // excluded; everything else must be free of it.
    it('RegistryUrlUserinfoNotLogged: a credential in registryUrl is registered before any line that could show it (#1105)', async () => {
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(path.join(__dirname, 'RegistryUrlUserinfoNotLogged.js'));
        await tr.runAsync();
        runValidations(() => {
            const visible = (tr.stdout + '\n' + tr.stderr + '\n' + tr.errorIssues.join('\n')).split('\n').filter((l) => !l.includes('task.setsecret'));
            assert(!visible.some((l) => l.includes('PAT-s3cr3t-value')), 'the credential must not appear in any log-visible line. output: ' + visible.join('\n'));
            const debugLine = visible.find((l) => l.includes('registryUrl='));
            assert(debugLine && !debugLine.includes('svc:'), 'the registryUrl= debug line must be written in redacted form. line: ' + debugLine);
        }, tr);
    });

    for (const [fixture, input] of [['RegistryUrlQueryReject', 'registryUrl'], ['MirrorBaseUrlFragmentReject', 'mirrorBaseUrl']] as const) {
        it(`${fixture}: a query string or fragment in ${input} is refused before any request (#1110)`, async () => {
            const tr: ttm.MockTestRunner = new ttm.MockTestRunner(path.join(__dirname, `${fixture}.js`));
            await tr.runAsync();
            runValidations(() => {
                assert(tr.failed, 'task should have failed');
                assert(
                    tr.errorIssues.some(e => e.includes(`${input} must not carry a query string or fragment`)),
                    'should fail via assertPlainUrlBase. errors: ' + tr.errorIssues,
                );
            }, tr);
        });
    }

    it('registryUrl on a private address: should reject during version resolution, before any download_url exists (packer#330 sibling)', async () => {
        // The existing guard covers only the download_url the registry returns.
        // Resolving 'latest' hits the network first, so nothing checked registryUrl's
        // own host -- and it carries the operator's basic-auth credential.
        const tp = path.join(__dirname, 'RegistryLatestUrlPrivateHostReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some(e => e.includes('RegistryDownloadHostIsPrivate')),
                'should fail via the private-address check, not by a mock throwing. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    it('registry host resolves to a private address: should reject on the DEFAULT (no allowlist) path (#769)', async () => {
        // download_url's host is not a literal private IP -- isPrivateOrLinkLocalHost
        // alone would miss it -- but the mocked dns module resolves it to the cloud
        // metadata address 169.254.169.254. No registryAllowedHosts is set, proving
        // this DNS-resolution check runs on the DEFAULT path, not just when an
        // allowlist is configured.
        const tp = path.join(__dirname, 'RegistryHostResolvesPrivateReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some(e => e.includes('RegistryDownloadHostIsPrivate')),
                'should fail via the private-address check. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    it("registryUrl's OWN host is authorized BEFORE the metadata fetch for a SPECIFIC version, not only on the 'latest' resolution branch (#1104/20)", async () => {
        // registryUrl resolves (via the mocked dns module) to the cloud metadata
        // address. fetchJson throws if it is ever invoked, so this distinguishes
        // "refused before any network call" from "attempted and happened to error" --
        // and from the pre-fix defect, where a pinned (non-'latest') version reached
        // fetchJson with no host authorization at all.
        const tp = path.join(__dirname, 'RegistryUrlHostAuthorizedBeforeMetadataFetch.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some(e => e.includes('RegistryDownloadHostIsPrivate')),
                'should fail via the private-address check on registryUrl itself, before any metadata fetch. errors: ' + tr.errorIssues,
            );
            assert(
                !tr.errorIssues.some(e => e.includes('fetchJson must not be called')),
                'fetchJson must never be reached once registryUrl host authorization has failed. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    it('registry default path redirects to a private/metadata address: should reject the redirect hop (#729 follow-up)', async () => {
        // registryAllowedHosts is unset (default path). The initial download_url
        // host is benign, but the (simulated) download follows a redirect to the
        // cloud metadata address -- proving the default path now re-validates
        // every hop via downloadToFile, not just the initial host.
        const tp = path.join(__dirname, 'RegistryDefaultPathRedirectToPrivateReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some(e => e.includes('RegistryDownloadHostIsPrivate')),
                'should fail via the private-address check on the redirect hop. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    it('registry default path redirects to a DNS name resolving to a private/metadata address: should reject the redirect hop (#769)', async () => {
        // The redirect hop's Location host is a DNS name (not a literal private IP),
        // so isPrivateOrLinkLocalHost alone would miss it. Proves the per-hop guard
        // now also performs DNS resolution on the default (no-allowlist) path.
        const tp = path.join(__dirname, 'RegistryDefaultPathRedirectDnsResolvesPrivateReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some(e => e.includes('RegistryDownloadHostIsPrivate')),
                'should fail via the private-address check on the DNS-resolved redirect hop. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    // --- Mirror download source ---

    it('mirror custom URL: should download from mirror at HashiCorp path structure', async () => {
        const tp = path.join(__dirname, 'MirrorCustomUrlSuccess.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    it('mirror SHA256SUMS 5xx (not 404): fails closed instead of skipping verification', async () => {
        const tp = path.join(__dirname, 'MirrorChecksumFetch5xxFail.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed closed on a non-404 checksum fetch error');
            assert(
                tr.errorIssues.some((e) => /503|SHA256SUMS/i.test(e)),
                'failure should stem from the SHA256SUMS fetch error. errors: ' + tr.errorIssues
            );
        }, tr);
    });

    it('mirror host is a private/link-local address: should reject before downloading (#799)', async () => {
        const tp = path.join(__dirname, 'MirrorHostIsPrivateReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some((e) => e.includes('MirrorDownloadHostIsPrivate')),
                'should fail via the mirror private-address check. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    it('mirror host resolves to a private address: should reject via DNS-resolution check, not just literal-IP (#799)', async () => {
        const tp = path.join(__dirname, 'MirrorHostResolvesPrivateReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some((e) => e.includes('MirrorDownloadHostIsPrivate')),
                'should fail via the mirror private-address check on the resolved address. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    it('mirror download redirects to a private/metadata address: should reject the redirect hop (#799)', async () => {
        const tp = path.join(__dirname, 'MirrorRedirectToPrivateReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some((e) => e.includes('MirrorDownloadHostIsPrivate')),
                'should fail via the mirror private-address check on the redirect hop. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    it('mirror download redirects to a DNS name resolving to a private/metadata address: should reject the redirect hop (#769)', async () => {
        // The redirect hop's Location host is a DNS name (not a literal private IP),
        // so isPrivateOrLinkLocalHost alone would miss it. Proves the mirror path's
        // per-hop guard now also performs DNS resolution.
        const tp = path.join(__dirname, 'MirrorRedirectDnsResolvesPrivateReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some((e) => e.includes('MirrorDownloadHostIsPrivate')),
                'should fail via the mirror private-address check on the DNS-resolved redirect hop. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    it('mirror allowed host: should succeed when a private-IP mirror host is explicitly pinned via mirrorAllowedHosts (#799)', async () => {
        const tp = path.join(__dirname, 'MirrorAllowedHostAccept.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    it('registry insecure download_url: should reject a non-https pre-signed URL', async () => {
        const tp = path.join(__dirname, 'RegistryInsecureUrlReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.errorIssues.some((e) => e.includes('InsecureUrlRejected')), 'should fail with "InsecureUrlRejected". errors: ' + tr.errorIssues);
        }, tr);
    });

    it('registry empty sha256 + requireChecksum: should fail closed', async () => {
        const tp = path.join(__dirname, 'RegistryEmptySha256RequireChecksum.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.errorIssues.some((e) => e.includes('Checksum verification is required but the registry did not provide a sha256')), 'should fail with "Checksum verification is required but the registry did not provide a sha256". errors: ' + tr.errorIssues);
        }, tr);
    });

    it('registry empty sha256 (not required): should succeed with a skip warning', async () => {
        const tp = path.join(__dirname, 'RegistryEmptySha256Warns.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            assert(tr.stdout.includes('skipping local verification'), 'should warn that local verification was skipped');
        }, tr);
    });

    // --- Failure cases ---

    it('insecure URL: should reject http:// mirror URL', async () => {
        const tp = path.join(__dirname, 'InsecureUrlReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.errorIssues.some((e) => e.includes('mirrorBaseUrl must use https://')), 'should fail with "mirrorBaseUrl must use https://". errors: ' + tr.errorIssues);
        }, tr);
    });

    it('SHA256 mismatch: should fail when downloaded zip hash does not match registry', async () => {
        const tp = path.join(__dirname, 'Sha256VerificationFail.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.errorIssues.some((e) => e.includes('Sha256VerificationFailed')), 'should fail with "Sha256VerificationFailed". errors: ' + tr.errorIssues);
        }, tr);
    });

    it('invalid version: should fail when version string is not valid semver', async () => {
        const tp = path.join(__dirname, 'InvalidVersionFail.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.errorIssues.some((e) => e.includes('InputVersionNotValidSemanticVersion')), 'should fail with "InputVersionNotValidSemanticVersion". errors: ' + tr.errorIssues);
        }, tr);
    });

    // --- GPG signature verification ---

    it('GPG verification success: should pass when GPG signature is valid', async () => {
        const tp = path.join(__dirname, 'GpgVerificationSuccess.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    it('GPG verification failure: should fail when GPG signature is invalid', async () => {
        const tp = path.join(__dirname, 'GpgVerificationFail.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.errorIssues.some((e) => e.includes('GPG signature verification failed for SHA256SUMS')), 'should fail with "GPG signature verification failed for SHA256SUMS". errors: ' + tr.errorIssues);
        }, tr);
    });

    it('GPG signature unavailable: should succeed with warning when .sig file is missing', async () => {
        const tp = path.join(__dirname, 'GpgSignatureUnavailable.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    // M9 mutation-coverage gap: the hashicorp call site's `if (!gpgVerified)`
    // disclosure guard was never asserted against its own message -- the
    // GpgSignatureUnavailable case above only asserts tr.succeeded, so a
    // mutation forcing gpgVerified to always read true survived unnoticed.
    it('hashicorp: discloses checksum-only trust when GPG verification was permitted to be skipped (#1024/21, M9)', async () => {
        const tp = path.join(__dirname, 'HashiCorpGpgOptOutDisclosesWarning.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'the install still succeeds -- this is a disclosure, not a failure');
            assert(
                tr.warningIssues.some(w => w.includes('loc_mock_GpgVerificationSkippedChecksumOnly')),
                'a hashicorp install whose GPG verification was permitted to be skipped must still disclose checksum-only trust. warnings: '
                + tr.warningIssues,
            );
        }, tr);
    });

    // M11 mutation-coverage gap: the mirror call site's `if (!mirrorGpgVerified)`
    // disclosure guard was never asserted against its own message -- every
    // existing mirror fixture either short-circuits on a null SHA256SUMS body
    // (requireChecksum=false) or mocks verifyGpgSignature truthy.
    it('mirror: discloses checksum-only trust when GPG verification was permitted to be skipped (#1024/21, M11)', async () => {
        const tp = path.join(__dirname, 'MirrorGpgOptOutDisclosesWarning.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'the install still succeeds -- this is a disclosure, not a failure');
            assert(
                tr.warningIssues.some(w => w.includes('loc_mock_GpgVerificationSkippedChecksumOnly')),
                'a mirror install whose GPG verification was permitted to be skipped must still disclose checksum-only trust. warnings: '
                + tr.warningIssues,
            );
        }, tr);
    });

    it('GPG signature required but missing: should fail when requireGpgSignature is true', async () => {
        const tp = path.join(__dirname, 'GpgSignatureRequiredButMissing.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.errorIssues.some((e) => e.includes('signature verification is required')), 'should fail with "signature verification is required". errors: ' + tr.errorIssues);
        }, tr);
    });

    // --- OpenTofu download ---

    it('opentofu latest: should resolve version from GitHub API and download', async () => {
        const tp = path.join(__dirname, 'OpenTofuLatestSuccess.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    it('opentofu specific version: should skip GitHub API and download directly', async () => {
        const tp = path.join(__dirname, 'OpenTofuSpecificVersionSuccess.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    it('opentofu cached: should use cached tool and skip download', async () => {
        const tp = path.join(__dirname, 'OpenTofuCachedSuccess.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    it('opentofu path prepended: installed tofu directory is added to PATH', async () => {
        const tp = path.join(__dirname, 'TofuPathPrependedOnInstall.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(
                tr.stdout.includes('PREPEND_PATH_CALLED:/tmp/tofu-cached'),
                'installed tofu directory should be prepended to PATH so PipelineTerraformTask can find it via tasks.which()',
            );
        }, tr);
    });

    // --- OpenTofu from a private registry or mirror: downloadSource applies to binary=tofu ---

    it('opentofu registry: installs the tofu_ archive from the registry and discloses checksum-only trust when no signature is advertised', async () => {
        const tp = path.join(__dirname, 'OpenTofuRegistrySpecificVersionSuccess.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            assert(
                tr.stdout.includes('DOWNLOADED:https://storage.example.com/signed/tofu_1.11.6_windows_amd64.zip AS tofu-1.11.6-test-uuid-1234.zip'),
                'the registry-supplied download_url should be fetched into a tofu-named temp file',
            );
            assert(tr.stdout.includes('CACHE_DIR_CALLED:tofu@1.11.6'), 'the archive should be cached under the tofu tool name');
            assert(
                tr.warningIssues.some(w => w.includes('loc_mock_OpenTofuRegistryTrustAnchorIsChecksumOnly')),
                'a registry-served OpenTofu has only the registry\'s own sha256 as a trust anchor and must say so. warnings: ' + tr.warningIssues,
            );
            assert(
                !tr.warningIssues.some(w => w.includes('loc_mock_RegistryTrustAnchorIsChecksumOnly')),
                'the Terraform-worded disclosure must not be used for OpenTofu. warnings: ' + tr.warningIssues,
            );
            assert(!tr.stdout.includes('GPG_VERIFY_CALLED'), 'the registry advertised no signature, so there is nothing for the GPG verifier to check');
            assert(!tr.stdout.includes('COSIGN_VERIFY_CALLED'), 'a registry install has no cosign material to verify');
            assert(tr.stdout.includes('MARKER_WRITTEN:'), 'a checksum-verified install should record the cache integrity marker');
            assert(
                /variable=terraformDownloadedFrom[^\]]*\]registry:https:\/\/registry\.example\.com/.test(tr.stdout),
                'terraformDownloadedFrom should record the registry as the source',
            );
        }, tr);
    });

    // A registry that advertises OpenTofu's signed SHA256SUMS (terraform-registry-backend
    // stores the release's detached .gpgsig once it verifies). The installer verifies it under
    // OpenTofu's own embedded release key -- GpgVerifierL0 proves that key verifies real
    // releases; this row proves the install selects it, and takes the checksum from the
    // VERIFIED SHA256SUMS rather than the registry's own (deliberately different) sha256 field.
    it('opentofu registry: GPG-verifies the advertised SHA256SUMS under OpenTofu\'s key and does NOT warn checksum-only', async () => {
        const tp = path.join(__dirname, 'OpenTofuRegistryGpgVerified.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            assert(
                tr.stdout.includes('REGISTRY_GPG_VERIFY_CALLED:https://registry.example.com/storage/1.11.6/SHA256SUMS.opentofu.sig?sig=def:required=true:key=opentofu'),
                'verifyGpgSignature must be called with the registry-advertised shasums_signature_url, requireGpgSignature (default true) and OpenTofu\'s pinned key, never HashiCorp\'s. stdout: ' + tr.stdout,
            );
            assert(
                !tr.warningIssues.some(w => w.includes('RegistryTrustAnchorIsChecksumOnly')),
                'must not disclose checksum-only trust (in either wording) once a real signature was verified. warnings: ' + tr.warningIssues,
            );
            assert(tr.stdout.includes('CACHE_DIR_CALLED:tofu@1.11.6'), 'the verified archive should be cached under the tofu tool name');
            assert(tr.stdout.includes('MARKER_WRITTEN:'), 'a verified install should record the cache integrity marker');
            assert(!tr.stdout.includes('COSIGN_VERIFY_CALLED'), 'a registry stores no cosign certificate, so there is no cosign step');
        }, tr);
    });

    it('opentofu registry: fails closed when the registry-advertised signature does not verify under OpenTofu\'s key', async () => {
        const tp = path.join(__dirname, 'OpenTofuRegistryGpgVerifyFail.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'a signature that fails verification must fail the task, not degrade to checksum-only trust');
            assert(
                tr.errorIssues.some(e => e.includes('signature does not match')),
                'the failure must surface why. errors: ' + tr.errorIssues,
            );
            assert(
                tr.stdout.includes('REGISTRY_GPG_VERIFY_CALLED:https://registry.example.com/storage/1.11.6/SHA256SUMS.opentofu.sig?sig=def:required=true:key=opentofu'),
                'the signature must have been checked against OpenTofu\'s pinned key. stdout: ' + tr.stdout,
            );
            assert(!tr.stdout.includes('CACHE_DIR_CALLED'), 'a rejected archive must never reach the tool cache');
        }, tr);
    });

    it('opentofu registry: discloses checksum-only trust when GPG verification of an advertised SHA256SUMS was permitted to be skipped', async () => {
        const tp = path.join(__dirname, 'OpenTofuRegistryGpgOptOutDisclosesWarning.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'the install still succeeds -- this is a disclosure, not a failure. errors: ' + tr.errorIssues);
            assert(
                tr.stdout.includes('REGISTRY_GPG_VERIFY_CALLED:https://registry.example.com/storage/1.11.6/SHA256SUMS.opentofu.sig?sig=def:required=false:key=opentofu'),
                'requireGpgSignature=false must reach the verifier, still with OpenTofu\'s key. stdout: ' + tr.stdout,
            );
            assert(
                tr.warningIssues.some(w => w.includes('loc_mock_OpenTofuRegistryTrustAnchorIsChecksumOnly')),
                'an OpenTofu registry install whose signed SHA256SUMS was never authenticated must disclose checksum-only trust. warnings: ' + tr.warningIssues,
            );
            assert(
                !tr.warningIssues.some(w => w.includes('loc_mock_RegistryTrustAnchorIsChecksumOnly')),
                'the Terraform-worded disclosure must not be used for OpenTofu. warnings: ' + tr.warningIssues,
            );
        }, tr);
    });

    it('opentofu registry latest: resolves the version through the registry, not the GitHub API', async () => {
        const tp = path.join(__dirname, 'OpenTofuRegistryLatestSuccess.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            assert(tr.stdout.includes('loc_mock_ResolvedVersionFromRegistry'), 'the version should be resolved through the registry');
            assert(!tr.stdout.includes('loc_mock_GettingLatestOpenTofuVersion'), 'the GitHub releases API must not be consulted');
            assert(
                tr.stdout.includes('DOWNLOADED:https://storage.example.com/signed/tofu_1.11.6_windows_amd64.zip'),
                'the resolved version should be downloaded from the registry',
            );
            assert(tr.stdout.includes('CACHE_DIR_CALLED:tofu@1.11.6'), 'the archive should be cached under the tofu tool name');
        }, tr);
    });

    it('opentofu registry: rejects a registry that answers from a Terraform mirror, before downloading', async () => {
        const tp = path.join(__dirname, 'OpenTofuRegistryWrongMirrorReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some(e => e.includes('is not the OpenTofu archive expected') && e.includes('registryMirrorName')),
                'should reject up front and point at registryMirrorName. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    it('opentofu registry, empty sha256 with requireChecksum=false: installs unverified and records no integrity marker', async () => {
        const tp = path.join(__dirname, 'OpenTofuRegistryEmptySha256Unverified.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            assert(
                tr.warningIssues.some(w => w.includes('skipping local verification')),
                'should warn that local verification was skipped. warnings: ' + tr.warningIssues,
            );
            assert(
                !tr.stdout.includes('MARKER_WRITTEN:'),
                'an artifact nothing verified must not be recorded as verified',
            );
        }, tr);
    });

    it('opentofu mirror: installs the tofu_ archive from the mirror and verifies its SHA256SUMS with cosign', async () => {
        const tp = path.join(__dirname, 'OpenTofuMirrorCosignVerifiedSuccess.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        const cosignPin = 'a'.repeat(64);
        const sumsUrl = 'https://artifacts.example.com/opentofu/1.11.6/tofu_1.11.6_SHA256SUMS';
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            assert(
                tr.stdout.includes('DOWNLOADED:https://artifacts.example.com/opentofu/1.11.6/tofu_1.11.6_windows_amd64.zip AS tofu-1.11.6-test-uuid-1234.zip'),
                'the archive should come from the mirror, laid out as {mirrorBaseUrl}/{version}/tofu_{version}_{os}_{arch}.zip',
            );
            assert(
                tr.stdout.includes(`COSIGN_VERIFY_CALLED:${sumsUrl}.sig|${sumsUrl}.pem|1.11.6|required=true|pin=${cosignPin}|source=ambient`),
                'the mirror\'s .sig and .pem should be verified with the operator\'s cosign controls',
            );
            assert(
                tr.stdout.includes('COSIGN_SUMS_BODY:aabbccdd00112233aabbccdd00112233aabbccdd00112233aabbccdd00112233  tofu_1.11.6_windows_amd64.zip'),
                'the SHA256SUMS the mirror served is the content that cosign authenticates',
            );
            assert(
                !tr.stdout.includes('GPG_VERIFY_CALLED'),
                'requireGpgSignature governs Terraform; the HashiCorp GPG verifier must not run for OpenTofu',
            );
            assert(
                !tr.warningIssues.some(w => w.includes('loc_mock_GpgVerificationSkippedChecksumOnly')),
                'a cosign-verified mirror install must not claim GPG verification was skipped. warnings: ' + tr.warningIssues,
            );
            assert(tr.stdout.includes('CACHE_DIR_CALLED:tofu@1.11.6'), 'the archive should be cached under the tofu tool name');
            assert(tr.stdout.includes('MARKER_WRITTEN:'), 'a verified install should record the cache integrity marker');
            assert(
                /variable=terraformDownloadedFrom[^\]]*\]mirror:https:\/\/artifacts\.example\.com\/opentofu/.test(tr.stdout),
                'terraformDownloadedFrom should record the mirror as the source',
            );
        }, tr);
    });

    it('opentofu mirror: a failed cosign verification fails the install before extraction', async () => {
        const tp = path.join(__dirname, 'OpenTofuMirrorCosignVerifyFail.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some(e => e.includes('cosign verification of the OpenTofu SHA256SUMS failed')),
                'failure should stem from the cosign verification. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    it('opentofu mirror, no SHA256SUMS with requireChecksum=false: still fails when cosign verification is required', async () => {
        const tp = path.join(__dirname, 'OpenTofuMirrorCosignRequiredButSumsMissing.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some(e => e.includes('cosign signature verification is required')),
                'failure should name cosign. errors: ' + tr.errorIssues,
            );
            assert(
                !tr.errorIssues.some(e => e.includes('GPG signature verification is required')),
                'requireGpgSignature must not apply to OpenTofu. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    it('opentofu cache hit, no marker, registry: reverify rejects a Terraform archive and fails closed (not degraded)', async () => {
        const tp = path.join(__dirname, 'OpenTofuCacheHitReverifyRegistryWrongMirror.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed closed');
            assert(
                tr.errorIssues.some(e => e.includes('is not the OpenTofu archive expected')),
                'the OpenTofu archive guard should apply to the reverify download. errors: ' + tr.errorIssues,
            );
            assert(
                tr.warningIssues.every(w => !w.includes('CachedToolReverificationUnavailable')),
                'a verification failure must not be degraded to the availability warning. warnings: ' + tr.warningIssues,
            );
        }, tr);
    });

    it('opentofu cache hit, no marker, mirror: reverify uses the tofu_ SHA256SUMS with cosign and heals the marker', async () => {
        const tp = path.join(__dirname, 'OpenTofuCacheHitReverifyMirrorCosign.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        const sumsUrl = 'https://artifacts.example.com/opentofu/1.11.6/tofu_1.11.6_SHA256SUMS';
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            assert(
                tr.stdout.includes('REVERIFY_DOWNLOADED:https://artifacts.example.com/opentofu/1.11.6/tofu_1.11.6_windows_amd64.zip'),
                'the reverify download should be the OpenTofu archive from the mirror',
            );
            assert(
                tr.stdout.includes(`COSIGN_VERIFY_CALLED:${sumsUrl}.sig|${sumsUrl}.pem|1.11.6|required=true`),
                'the reverify download should be authenticated with cosign',
            );
            assert(!tr.stdout.includes('GPG_VERIFY_CALLED'), 'the HashiCorp GPG verifier must not run for OpenTofu');
            assert(tr.stdout.includes('MARKER_WRITTEN:'), 'a successful reverify should heal the integrity marker');
            assert(tr.stdout.includes('loc_mock_CachedToolReverified'), 'should report that the cached tool was reverified');
            assert(
                tr.warningIssues.every(w => !w.includes('CachedToolReverificationUnavailable')),
                'a successful reverify must not warn that it was unavailable. warnings: ' + tr.warningIssues,
            );
        }, tr);
    });
});
