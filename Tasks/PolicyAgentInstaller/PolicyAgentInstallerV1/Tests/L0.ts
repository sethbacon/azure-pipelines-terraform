import * as assert from 'assert';
import * as ttm from 'azure-pipelines-task-lib/mock-test';
import * as path from 'path';

// Direct unit tests for the http-client timeout guard.
import './HttpClientL0';
// Direct unit tests for the shared bounded-backoff retry helper (retry.ts), which
// the http-client withRetry now delegates to (#645).
import './RetryL0';
// Direct unit tests for the checksum/platform helpers.
import './InstallerHelpersL0';
// Direct unit tests for the GPG signature gate (real openpgp).
import './GpgVerifierL0';
// Direct unit tests for the registry download-host allowlist.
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
import './RegistrySignatureL0';
import './FetchErrorsL0';

// Table-driven class test for the egress-authorization defect class
// (#161/#191/#200/#201, sibling azure-pipelines-packer #161). Imported for its
// side effect of registering the suite.
import './EgressAuthorizationL0';
// End-to-end coverage for index.ts's SIGTERM/SIGINT/uncaughtException/
// unhandledRejection registration (#1113).
import './SignalHandlerL0';

/**
 * True when `message` names `host` as a whole token.
 *
 * These are task error messages, not URLs, so they cannot be anchor-matched
 * end to end. Split into host-shaped tokens and compare for exact equality:
 * a substring or unanchored-regex test would also accept
 * `evilregistry.example.com` and `registry.example.com.evil.net`.
 */
function messageNamesHost(message: string, host: string): boolean {
    return message
        .split(/[^\w.-]+/)
        .map(token => token.replace(/^[.-]+|[.-]+$/g, ''))
        .includes(host);
}

describe('PolicyAgentInstaller Test Suite', function () {

    before(() => {
        delete process.env.NODE_OPTIONS;
        (ttm.MockTestRunner.prototype as unknown as { getNodePath: () => string }).getNodePath = function () {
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

    function expectSuccess(file: string) {
        it(file, async () => {
            const tp = path.join(__dirname, `${file}.js`);
            const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
            await tr.runAsync();
            runValidations(() => {
                assert(tr.succeeded, 'task should have succeeded');
                assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            }, tr);
        });
    }

    function expectFailure(file: string, reason: string) {
        it(file, async () => {
            const tp = path.join(__dirname, `${file}.js`);
            const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
            await tr.runAsync();
            runValidations(() => {
                assert(tr.failed, 'task should have failed');
                assert(tr.errorIssues.some((e) => e.includes(reason)), `should fail with "${reason}". errors: ${tr.errorIssues}`);
            }, tr);
        });
    }

    // --- Success cases ---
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
                tr.stdout.includes('EntryPoint test: prependPath(' + path.join(path.sep + 'opt', 'hostedtoolcache', 'opa', '0.70.0', 'x64') + ')'),
                'src/index.ts must prepend the install directory to PATH when PATH does not already start with it. stdout: ' + tr.stdout
            );
            assert.ok(
                tr.stdout.includes('Version: 0.70.0'),
                'src/index.ts must run the post-install `opa version` verification. stdout: ' + tr.stdout
            );
        }, tr);
    });

    it('EntryPointVersionLoggingCommandsBlocked — logging commands in `opa version` output never reach the agent', async () => {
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

    // Terraform Policy's engine: published like Sentinel, so it must be fetched and
    // verified like Sentinel -- under its own product name -- and exported where
    // Terraform looks for it.
    it('TfPolicyPluginOfficialLatestSuccess', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'TfPolicyPluginOfficialLatestSuccess.js'));
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
            const base = 'https://releases.hashicorp.com/tfpolicy-plugin/0.5.0/tfpolicy-plugin_0.5.0_';
            for (const expected of [
                'fetchJson(https://checkpoint-api.hashicorp.com/v1/check/tfpolicy-plugin)',
                `downloadTool(${base}linux_amd64.zip)`,
                `fetchText(${base}SHA256SUMS)`,
                `verifyGpgSignature(${base}SHA256SUMS.sig, required=true)`,
                'extractZip(/tmp/tfpolicy-plugin.zip)',
                '##vso[task.setvariable variable=TF_POLICY_PLUGIN;isOutput=false;issecret=false;]/tmp/tfpolicy-plugin-cached/tfpolicy-plugin',
            ]) {
                assert.ok(tr.stdout.includes(expected), `expected stdout to include ${expected}. stdout: ${tr.stdout}`);
            }
            assert.ok(!/sentinel|open-policy-agent/i.test(tr.stdout), 'must not touch another agent\'s artifacts. stdout: ' + tr.stdout);
        }, tr);
    });

    it('TfPolicyCliOfficialLatestSuccess', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'TfPolicyCliOfficialLatestSuccess.js'));
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
            const base = 'https://releases.hashicorp.com/tfpolicy/0.5.0/tfpolicy_0.5.0_';
            for (const expected of [
                'fetchJson(https://checkpoint-api.hashicorp.com/v1/check/tfpolicy)',
                `downloadTool(${base}linux_amd64.zip)`,
                `fetchText(${base}SHA256SUMS)`,
                `verifyGpgSignature(${base}SHA256SUMS.sig, required=true)`,
                'extractZip(/tmp/tfpolicy.zip)',
            ]) {
                assert.ok(tr.stdout.includes(expected), `expected stdout to include ${expected}. stdout: ${tr.stdout}`);
            }
            // The CLI is not the engine Terraform launches.
            assert.ok(!tr.stdout.includes('TF_POLICY_PLUGIN'), 'only tfpolicy-plugin sets TF_POLICY_PLUGIN. stdout: ' + tr.stdout);
            assert.ok(!/tfpolicy-plugin|sentinel|open-policy-agent/i.test(tr.stdout), 'must not touch another agent\'s artifacts. stdout: ' + tr.stdout);
        }, tr);
    });

    it('EntryPointTfPolicyPluginVerify', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'EntryPointTfPolicyPluginVerify.js'));
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
        }, tr);
    });

    it('SentinelOfficialSuccess does not export TF_POLICY_PLUGIN', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'SentinelOfficialSuccess.js'));
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
            assert.ok(!tr.stdout.includes('TF_POLICY_PLUGIN'), 'only tfpolicy-plugin is Terraform\'s policy engine. stdout: ' + tr.stdout);
        }, tr);
    });

    expectSuccess('SentinelOfficialSuccess');
    expectSuccess('OpaOfficialSuccess');
    expectSuccess('OpaLatestSuccess');
    expectSuccess('OpaRegistrySuccess');
    expectSuccess('RegistrySentinelSuccess');
    expectSuccess('MirrorSentinelSuccess');
    expectSuccess('MirrorOpaSuccess');
    // #799: a private-IP mirror host explicitly pinned via mirrorAllowedHosts is
    // accepted (the air-gapped escape hatch), not refused by the default baseline.
    expectSuccess('MirrorAllowedHostAccept');

    // #1024: Sentinel's official and mirror sources verify SHA256SUMS against the
    // pinned HashiCorp GPG key; a registry may advertise no signature. A
    // checksum-verified registry install must then disclose that no signature was
    // verified, not read identically to a GPG-anchored one (RegistrySignatureL0.ts
    // covers a registry that does advertise it).
    it('registry sentinel: should warn that the trust anchor is checksum-only even when the checksum verifies (#1024)', async () => {
        const tp = path.join(__dirname, 'RegistrySentinelSuccess.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'the install still succeeds -- this is a disclosure, not a failure');
            assert(
                tr.warningIssues.some(w => w.includes('loc_mock_RegistryTrustAnchorIsChecksumOnly')),
                'a checksum-verified Sentinel registry install must disclose that no signature was verified. warnings: '
                + tr.warningIssues,
            );
        }, tr);
    });

    // OPA has no upstream GPG/cosign signature on ANY source -- official, mirror, or
    // registry -- so it must NOT get the disclosure: there is no stronger anchor for
    // this path to have fallen away from, and warning otherwise would be misleading.
    it('registry opa: should NOT emit the trust-anchor disclosure (OPA has no signature anchor on any path)', async () => {
        const tp = path.join(__dirname, 'OpaRegistrySuccess.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(
                !tr.warningIssues.some(w => w.includes('RegistryTrustAnchorIsChecksumOnly')),
                'OPA has no signature anchor to lose; this disclosure must be Sentinel-only. warnings: '
                + tr.warningIssues,
            );
        }, tr);
    });

    // #1030: requireGpgSignature's visibleRule hides it in the UI for
    // policyAgent=opa, but a YAML pipeline can still set it -- where it is
    // never read on any OPA code path. Silent inertness must not read
    // identically to "nothing was set."
    it('opa: warns when requireGpgSignature is set to a non-default value (#1030)', async () => {
        const tp = path.join(__dirname, 'OpaRequireGpgSignatureInertWarns.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'the install still succeeds -- this is a disclosure, not a failure');
            assert(
                tr.warningIssues.some(w => w.includes('loc_mock_SignatureToggleInertForAgent')),
                'setting requireGpgSignature for policyAgent=opa must warn that it has no effect. warnings: '
                + tr.warningIssues,
            );
        }, tr);
    });

    // THE ROW THAT MATTERS: what a real agent sends. task.json declares
    // requireGpgSignature defaultValue "true" and the agent materializes every
    // declared default into INPUT_*, so this input is present on every OPA run
    // whether or not the operator wrote it. The previous presence probe
    // (`getInput(...) !== undefined`) was therefore true on 100% of runs of the
    // shipped default configuration, and this task warned on every install.
    //
    // The negative control below it cannot catch that, because its fixture sets
    // only three inputs and so asserts in an input environment no agent produces.
    // It is kept -- it still pins the no-input case -- but this row is the one
    // that fails if the probe regresses.
    it('opa: does NOT warn when the agent materialized the declared default', async () => {
        const tp = path.join(__dirname, 'OpaDefaultsMaterialized.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(
                !tr.warningIssues.some(w => w.includes('SignatureToggleInertForAgent')),
                'the operator set nothing; a warning here fires on every default run. warnings: ' + tr.warningIssues,
            );
        }, tr);
    });

    // Negative control for the row above: requireGpgSignature simply UNSET must not
    // warn -- the check fires on the key being explicitly present, not on its value.
    it('opa: does NOT warn about requireGpgSignature when it was never set', async () => {
        const tp = path.join(__dirname, 'OpaOfficialSuccess.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(
                !tr.warningIssues.some(w => w.includes('SignatureToggleInertForAgent')),
                'must not warn about a toggle the operator never touched. warnings: ' + tr.warningIssues,
            );
        }, tr);
    });

    // Second negative control: requireGpgSignature IS meaningful for Sentinel --
    // setting it explicitly must not trigger the OPA-scoped inert warning. Without
    // this, the "agent === opa" scoping in policy-agent-installer.ts could be
    // dropped entirely (warn for every agent) and nothing would catch it.
    it('sentinel: does NOT warn about requireGpgSignature when explicitly set (it is not inert here)', async () => {
        const tp = path.join(__dirname, 'SentinelRequireGpgSignatureNotInert.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(
                !tr.warningIssues.some(w => w.includes('SignatureToggleInertForAgent')),
                'requireGpgSignature is NOT inert for Sentinel; must not warn. warnings: ' + tr.warningIssues,
            );
        }, tr);
    });

    // #786: end-to-end Sentinel GPG-signature scenarios mirroring TerraformInstallerV1's
    // terraform GPG scenario set (the underlying gpg-verifier.ts is byte-identical, but
    // only the terraform path previously had task-flow-level bad/missing-signature proof).
    it('SentinelGpgSignatureUnavailable — a missing .sig with requireGpgSignature=false succeeds with a warning', async () => {
        const tp = path.join(__dirname, 'SentinelGpgSignatureUnavailable.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
        }, tr);
    });

    // M12 mutation-coverage gap: the sentinel/official call site's
    // `if (!gpgVerified)` disclosure guard was never asserted against its own
    // message -- SentinelGpgSignatureUnavailable above only asserts
    // tr.succeeded, so a mutation forcing gpgVerified to always read true
    // survived unnoticed.
    it('sentinel official: discloses checksum-only trust when GPG verification was permitted to be skipped (#1024/21, M12)', async () => {
        const tp = path.join(__dirname, 'SentinelGpgOptOutDisclosesWarning.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'the install still succeeds -- this is a disclosure, not a failure');
            assert(
                tr.warningIssues.some(w => w.includes('loc_mock_GpgVerificationSkippedChecksumOnly')),
                'a sentinel official install whose GPG verification was permitted to be skipped must still disclose checksum-only trust. warnings: '
                + tr.warningIssues,
            );
        }, tr);
    });

    // M13 mutation-coverage gap: the sentinel/mirror call site's
    // `if (!mirrorGpgVerified)` disclosure guard was never asserted against its
    // own message -- MirrorSentinelSuccess is registered only via
    // expectSuccess(), which never inspects warningIssues.
    it('sentinel mirror: discloses checksum-only trust when GPG verification was permitted to be skipped (#1024/21, M13)', async () => {
        const tp = path.join(__dirname, 'SentinelMirrorGpgOptOutDisclosesWarning.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'the install still succeeds -- this is a disclosure, not a failure');
            assert(
                tr.warningIssues.some(w => w.includes('loc_mock_GpgVerificationSkippedChecksumOnly')),
                'a sentinel mirror install whose GPG verification was permitted to be skipped must still disclose checksum-only trust. warnings: '
                + tr.warningIssues,
            );
        }, tr);
    });

    it('SentinelGpgVerificationFail — an invalid SHA256SUMS signature fails the task closed', async () => {
        const tp = path.join(__dirname, 'SentinelGpgVerificationFail.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some((e) => /GPG signature/i.test(e)),
                'should fail via the GPG signature check. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    it('SentinelGpgSignatureRequiredButMissing — a missing .sig fails when requireGpgSignature is in effect', async () => {
        const tp = path.join(__dirname, 'SentinelGpgSignatureRequiredButMissing.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some((e) => /GPG signature file unavailable/i.test(e)),
                'should fail via the required-but-missing GPG signature check. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    it('OpaOfficialChecksumSkip warns when the .sha256 is unavailable', async () => {
        const tp = path.join(__dirname, 'OpaOfficialChecksumSkip.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            assert(tr.stdout.includes('verification skipped'), 'should warn that SHA256 verification was skipped');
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
    // NO stored marker is re-downloaded through the normal verified path and
    // compared against the cached executable — failing closed on a mismatch, and
    // degrading gracefully (warn + trust the cache) only when the source is
    // unreachable, so offline/air-gapped cache reuse keeps working. ---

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

  
  // #198: a TRUNCATED integrity marker (an interrupted write: disk full, cancelled
  // job, container kill) is UNVERIFIABLE, not a mismatch. Feeding the fragment to the
  // hash comparison used to fail every subsequent install of that version with a
  // tampering-shaped CachedToolVerificationFailed. It must instead be treated exactly
  // like a missing marker: escalate, and degrade with a warning when the source is
  // unreachable. Sibling of the same row in TerraformInstallerV1's class test.
  it('cache hit, TRUNCATED marker, source unreachable: degrades instead of reporting tampering (#198)', async () => {
    const tp = path.join(__dirname, 'CacheHitTruncatedMarkerDegrades.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();
    runValidations(() => {
      assert(tr.succeeded, 'task should have succeeded');
      assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
      assert(
        !tr.stdout.includes('CachedToolVerificationFailed'),
        'a torn marker must never be reported as tampering. stdout: ' + tr.stdout
      );
      assert(
        tr.warningIssues.some((w) => w.includes('CachedToolReverificationUnavailable')),
        'should degrade through the unavailable-re-verification warning. warnings: ' + tr.warningIssues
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

    it('cache hit, no marker (OPA): re-downloads, matches, writes the integrity marker', async () => {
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

    it('cache hit, no marker (OPA): cached binary mismatches the verified release, rejects it', async () => {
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

    it('cache hit, no marker (Sentinel): cached executable mismatches the verified release, rejects it', async () => {
        const tp = path.join(__dirname, 'SentinelCacheHitReverifyMismatch.js');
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

    // #589: reverify fails closed when a REACHABLE source withholds required material
    // (distinct from an unreachable source, which still degrades — CacheHitHashUnavailable
    // above). Exercises the real reverify classification (subject module not mocked).
    it('cache hit, no marker: reachable source withholds required checksum, fails closed (not degraded)', async () => {
        const tp = path.join(__dirname, 'CacheHitReverifyWithheld.js');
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

    // #586: an operator mirror URL with basic-auth userinfo is masked and stripped
    // from the persisted policyAgentDownloadedFrom variable.
    it('mirror URL with userinfo: strips credentials from the output variable and masks them', async () => {
        const tp = path.join(__dirname, 'MirrorUserInfoRedacted.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
            assert(
                tr.stdout.includes('##vso[task.setsecret]s3cr3t'),
                'the embedded password should be registered as a secret. stdout: ' + tr.stdout
            );
            assert(
                tr.stdout.includes('mirror:https://mirror.example.com'),
                'policyAgentDownloadedFrom should store the userinfo-stripped mirror URL. stdout: ' + tr.stdout
            );
        }, tr);
    });

    it('OpaRegistryEmptySha256Warns', async () => {
        const tp = path.join(__dirname, 'OpaRegistryEmptySha256Warns.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            assert(tr.stdout.includes('skipping local verification'), 'should warn that local verification was skipped');
        }, tr);
    });

    // --- Registry pre-signed download-URL token masking ---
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
                'AWSSIGNATUREtoken1111',
                'AWSCREDENTIALtoken2222',
                'AWSSECURITYtoken3333',
                'GOOGSIGNATUREtoken4444',
                'GOOGCREDENTIALtoken5555',
                'AZURESIGtoken6666',
            ];
            for (const token of maskedTokens) {
                assert(
                    tr.stdout.includes('##vso[task.setsecret]' + token),
                    `expected ##vso[task.setsecret] for token ${token}. stdout: ${tr.stdout}`,
                );
            }
            assert(!tr.stdout.includes('##vso[task.setsecret]20260703T000000Z'),
                'benign X-Amz-Date must not be registered as a secret');
            assert(!tr.stdout.includes('##vso[task.setsecret]host'),
                'benign X-Amz-SignedHeaders must not be registered as a secret');
        }, tr);
    });

    // --- Failure cases ---
    expectFailure('InsecureUrlReject', 'mirrorBaseUrl must use https://');
    // #1110 finding 2 (class fix): registryUrl / mirrorBaseUrl are bases a fixed
    // path is concatenated onto, so '?' or '#' in them retargets the request while
    // the host allowlist sees nothing. Asserted on the guard's own message: the
    // fixtures also mock the client to throw, so bare failure would pass without it.
    for (const [fixture, input] of [['RegistryUrlQueryReject', 'registryUrl'], ['MirrorBaseUrlFragmentReject', 'mirrorBaseUrl']] as const) {
      it(`${fixture}: a query string or fragment in ${input} is refused before any request (#1110)`, async () => {
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(path.join(__dirname, `${fixture}.js`));
        await tr.runAsync();
        runValidations(() => {
          assert.ok(tr.failed, 'task should have failed');
          assert.ok(
            tr.errorIssues.some(e => e.includes(`${input} must not carry a query string or fragment`)),
            'should fail via assertPlainUrlBase. errors: ' + tr.errorIssues,
          );
        }, tr);
      });
    }
    expectFailure('Sha256Fail', 'Sha256VerificationFailed');
    expectFailure('MirrorSentinel5xxFail', 'HTTP 503 fetching SHA256SUMS');
    expectFailure('InvalidVersionFail', 'InputVersionNotValidSemanticVersion');
    expectFailure('OpaRegistryInsecureUrl', 'InsecureUrlRejected');
    expectFailure('OpaRegistryEmptySha256RequireChecksum', 'Checksum verification is required but the registry did not provide a sha256');

    it('registry host resolves to a private address: should reject on the DEFAULT (no allowlist) path (#769)', async () => {
        const tp = path.join(__dirname, 'OpaRegistryHostResolvesPrivate.js');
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
        const tp = path.join(__dirname, 'OpaRegistryUrlHostAuthorizedBeforeMetadataFetch.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            // M2 mutation-coverage gap: the mocked dns.lookup returns the metadata
            // address for ANY hostname, so a mutated guard checking a hardcoded,
            // wrong constant host would still trip a generic
            // "RegistryDownloadHostIsPrivate" message. Require the message to name
            // the REAL registryUrl host, or a guard checking the wrong value passes
            // this assertion undetected.
            assert(
                tr.errorIssues.some(
                    e =>
                        e.includes('RegistryDownloadHostIsPrivate') &&
                        messageNamesHost(e, 'registry.example.com'),
                ),
                'should fail via the private-address check on registryUrl\'s OWN host (registry.example.com), before any metadata fetch. errors: ' + tr.errorIssues,
            );
            assert(
                !tr.errorIssues.some(e => e.includes('fetchJson must not be called')),
                'fetchJson must never be reached once registryUrl host authorization has failed. errors: ' + tr.errorIssues,
            );
        }, tr);
    });

    it('registry default path redirects to a private/metadata address: should reject the redirect hop (#729 follow-up)', async () => {
        const tp = path.join(__dirname, 'OpaRegistryDefaultPathRedirectToPrivate.js');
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
        const tp = path.join(__dirname, 'OpaRegistryDefaultPathRedirectDnsResolvesPrivate.js');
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

    it('mirror host is a private/link-local address: should reject before downloading (#799)', async () => {
        const tp = path.join(__dirname, 'MirrorHostIsPrivateReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some(e => e.includes('MirrorDownloadHostIsPrivate')),
                'should fail via the mirror private-address check. errors: ' + tr.errorIssues,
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
                tr.errorIssues.some(e => e.includes('MirrorDownloadHostIsPrivate')),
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
                tr.errorIssues.some(e => e.includes('MirrorDownloadHostIsPrivate')),
                'should fail via the mirror private-address check on the DNS-resolved redirect hop. errors: ' + tr.errorIssues,
            );
        }, tr);
    });
});
