import * as assert from 'assert';
import * as ttm from 'azure-pipelines-task-lib/mock-test';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

// Direct unit tests for the reporting helpers (SARIF/JUnit branch coverage).
import './ResultsL0';
// Direct unit tests for sentinel import-name validation (HCL injection guard).
import './SentinelImportNameL0';
// Direct unit tests for sentinel enforcement-level validation (HCL injection guard).
import './SentinelEnforcementLevelL0';
import './HclEscapeL0';
// Direct unit test for the #560 config-dir cleanup-registration reorder.
import './SentinelConfigDirRegistrationL0';
// Direct unit tests for the shared secure-temp writers (#607).
import './SecureTempL0';
// Direct unit tests for the bounded engine-output capture guard (#632).
import './OutputCapL0';
// Direct unit tests for the git-clone credential env + redirect scoping (#779).
import './GitAuthEnvL0';
// Direct unit tests for the bounded subprocess execution wrapper (#782).
import './ExecTimeoutL0';
// Direct unit tests for OPA failMode allowlist validation (#827).
import './OpaFailModeValidationL0';
// End-to-end coverage for index.ts's SIGTERM/SIGINT emergency cleanup (#775).
import './SignalHandlerL0';
// Class test: git-clone retry coverage (#891).
import './CloneRetryL0';
// Class row: credentials embedded in policyRepoUrl reach git's argv, a surface
// the agent masker does not cover (#1105).
import './PolicyRepoUrlUserInfoL0';
// hcpPolicySet: HCP Terraform policy sets, by that platform's rules.
import './PolicySetL0';
// mode: test -- a policy repository's own tests.
import './PolicyTestsL0';
// Sentinel's .sentinel cache is removed around every run.
import './SentinelCacheL0';
// OPA: a bundle manifest below the policy root is refused.
import './OpaNestedManifestL0';
// What opa exec did and did not evaluate, and the names printed about it.
import './OpaInputCoverageL0';
import './ToolPathL0';

describe('TerraformPolicyCheck Test Suite', function () {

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

    // --- OPA engine ---
    expectSuccess('OpaPassPath');
    expectSuccess('RecordedToolPath');
    expectFailure('OpaFailPath', 'Policy check failed with 2 violation(s)');
    expectFailure('OpaFailDefined', 'Policy check failed with 1 violation(s)');

    it('OpaFailNonEmptyScalarDecision — a scalar decision under the default nonEmpty failMode fails loudly instead of passing (audit id19)', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'OpaFailNonEmptyScalarDecision.js'));
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            const output = tr.errorIssues.join('\n') + '\n' + tr.stdout;
            assert(/does not match the 'nonEmpty' failMode/.test(output), `error should name the failMode mismatch; got: ${output}`);
            assert(/failMode to 'defined'/.test(output), `error should point at the fix; got: ${output}`);
        }, tr);
    });

    it('OpaExecError — non-zero opa exit surfaces stderr and the exit code', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'OpaExecError.js'));
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            const output = tr.errorIssues.join('\n') + '\n' + tr.stdout;
            assert(/'opa exec' failed \(exit code 1\)/.test(output), `error should name the exit code; got: ${output}`);
            assert(/rego_parse_error/.test(output), 'error should include the stderr diagnostic');
        }, tr);
    });

    it('OpaMultiResultErrorFail — an error on a later result entry is not silently dropped (#1113)', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'OpaMultiResultErrorFail.js'));
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed on the entry[1] evaluation error');
            const output = tr.errorIssues.join('\n') + '\n' + tr.stdout;
            assert(/OPA evaluation error for 1 of 2 result\(s\)/.test(output), `error should name how many of how many entries errored; got: ${output}`);
            assert(/b\.json/.test(output), 'error should name the path of the errored entry, not just entry[0]');
            assert(/eval_type_error/.test(output), 'error should include the OPA error detail');
        }, tr);
    });

    // --- Sentinel engine (enforcement levels) ---
    expectSuccess('SentinelPassPath');
    expectFailure('SentinelHardFail', 'Policy check failed with 1 violation(s)');
    expectSuccess('SentinelAdvisoryWarn');
    expectSuccess('SentinelSoftOverride');
    expectFailure('SentinelUnrecognizedExitFail', 'Sentinel exited with an unrecognized code (137)');

    for (const [policy, level] of [['unreadable', 'advisory'], ['unreadable', 'soft-mandatory'], ['undefined', 'advisory']]) {
        it(`SentinelNoFailedPolicyNamed — ${policy} policy, ${level} with overrideSoftMandatory (#1394)`, async () => {
            const tr = new ttm.MockTestRunner(path.join(__dirname, 'SentinelNoFailedPolicyNamed.js'));
            Object.assign(process.env, { POLICY: policy, LEVEL: level });
            try {
                await tr.runAsync();
            } finally {
                delete process.env.POLICY;
                delete process.env.LEVEL;
            }
            runValidations(() => {
                if (policy === 'unreadable') {
                    assert(tr.failed, 'the level cannot apply: no policy was evaluated');
                    assert.match(tr.errorIssues.join(), /no policy was evaluated[^]*Error parsing policy: cost\.sentinel:1:15/);
                } else {
                    assert(tr.succeeded, 'an undefined result is a failed policy, which only warns here');
                    assert.match(tr.warningIssues.join(), /Result value was 'undefined'/);
                }
            }, tr);
        });
    }

    it('SentinelLoggingCommandsBlocked — logging commands in engine output never reach the agent', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'SentinelLoggingCommandsBlocked.js'));
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'an injected task.complete must not fail a passing policy check');
            assert.strictEqual(tr.warningIssues.length, 0, `an injected task.issue must not raise a warning: ${tr.warningIssues}`);
            for (const marker of [/^##vso\[task\.setvariable variable=injected/m, /^##vso\[task\.issue type=warning;\]injected/m, /^##vso\[task\.complete result=Failed;\]injected/m]) {
                assert(!marker.test(tr.stdout), `${marker} reached the agent unfiltered`);
            }
            assert(tr.stdout.includes('##_vso[task.setvariable variable=injected]pwned'), 'the line stays visible in the log, neutralized');
        }, tr);
    });

    // mode: test through the real entry point (Tests/PolicyTestsScenario.ts).
    const policyTestScenarios: Array<[string, boolean, string[], string]> = [
        // [scenario, task succeeds, stdout must contain, error issue must contain]
        ['sentinel-pass', true, ['PASS - no-forbidden.sentinel - test/no-forbidden/pass.hcl', 'runTitle=Policy tests (sentinel);', 'variable=policyResult;isOutput=true;issecret=false;]passed', 'variable=violationCount;isOutput=true;issecret=false;]0'], ''],
        ['sentinel-fail', false, ['FAIL - has-tag.sentinel - test/has-tag/wrong-owner.hcl', 'variable=violationCount;isOutput=true;issecret=false;]2'], '2 of 5 policy test(s) failed.'],
        ['opa-pass', true, ['PASS - data.terraform.files_test - test_fine_allowed', 'runTitle=Policy tests (opa);'], ''],
        ['opa-fail', false, ['SKIP - data.terraform.files_test - todo_test_later', 'variable=policyResult;isOutput=true;issecret=false;]failed'], '2 of 4 policy test(s) failed.'],
        ['tfpolicy-pass', true, ['PASS - tests/providers.policytest.hcl - provider.local #2', 'runTitle=Policy tests (tfpolicy);'], ''],
        ['tfpolicy-fail', false, ['FAIL - tests/files.policytest.hcl - resource.local_file.bad_unexpected'], '1 of 5 policy test(s) failed.'],
        ['tfpolicy-evaluate', false, [], "engine tfpolicy is only for mode 'test'"],
        ['regula-evaluate', false, [], "Invalid engine 'regula' for mode 'evaluate'"],
        ['opa-badmode', false, [], "Invalid mode 'audit'"],
    ];
    for (const [scenario, succeeds, stdout, error] of policyTestScenarios) {
        it(`mode test: ${scenario}`, async () => {
            process.env['POLICY_TESTS_SCENARIO'] = scenario;
            try {
                const tr = new ttm.MockTestRunner(path.join(__dirname, 'PolicyTestsScenario.js'));
                await tr.runAsync();
                runValidations(() => {
                    assert.strictEqual(tr.succeeded, succeeds, `task should have ${succeeds ? 'succeeded' : 'failed'}. errors: ${tr.errorIssues}`);
                    for (const text of stdout) assert.ok(tr.stdout.includes(text), `stdout should contain ${text}`);
                    if (error) assert.ok(tr.errorIssues.some(e => e.includes(error)), `an error issue should contain ${error}: ${tr.errorIssues}`);
                    if (succeeds) assert.strictEqual(tr.errorIssues.length, 0, `errors: ${tr.errorIssues}`);
                }, tr);
            } finally {
                delete process.env['POLICY_TESTS_SCENARIO'];
            }
        });
    }

    // hcpPolicySet through the real entry point (Tests/HcpPolicySetScenario.ts).
    const hcpPolicySetScenarios: Array<[string, boolean, string[], string[]]> = [
        // [scenario, task succeeds, stdout must contain, error issues must contain]
        ['sentinel-blocking', false,
            ['FAIL - no-forbidden [hard-mandatory]', 'FAIL - advisory-fail [advisory]', 'PASS - has-files [soft-mandatory]', 'variable=violationCount;isOutput=true;issecret=false;]2', 'variable=policyResult;isOutput=true;issecret=false;]failed'],
            ['[hard-mandatory] Policy failed: no-forbidden.']],
        ['sentinel-advisory', true,
            ['FAIL - advisory-fail [advisory]', 'variable=policyResult;isOutput=true;issecret=false;]passed', 'Policy check passed (1 non-blocking finding(s)).'],
            []],
        ['opa-blocking', false,
            ['FAIL - no-forbidden [mandatory]', 'FAIL - tagging [advisory]', 'variable=violationCount;isOutput=true;issecret=false;]2'],
            ["[mandatory] no-forbidden: local_file.bad: content must not be 'forbidden'"]],
        ['opa-advisory', true,
            ['PASS - no-forbidden [mandatory]', 'FAIL - tagging [advisory]', 'variable=policyResult;isOutput=true;issecret=false;]passed'],
            []],
        ['sentinel-with-config', false,
            [],
            ['hcpPolicySet and sentinelConfigPath cannot be combined']],
    ];
    for (const [scenario, succeeds, stdout, errors] of hcpPolicySetScenarios) {
        it(`hcpPolicySet: ${scenario}`, async () => {
            process.env['HCP_POLICY_SET_SCENARIO'] = scenario;
            try {
                const tr = new ttm.MockTestRunner(path.join(__dirname, 'HcpPolicySetScenario.js'));
                await tr.runAsync();
                runValidations(() => {
                    assert.strictEqual(tr.succeeded, succeeds, `task should have ${succeeds ? 'succeeded' : 'failed'}. errors: ${tr.errorIssues}`);
                    for (const text of stdout) assert.ok(tr.stdout.includes(text), `stdout should contain ${text}`);
                    for (const text of errors) assert.ok(tr.errorIssues.some(e => e.includes(text)), `an error issue should contain ${text}: ${tr.errorIssues}`);
                    if (succeeds) assert.strictEqual(tr.errorIssues.length, 0, `a non-blocking failure must not raise an error: ${tr.errorIssues}`);
                }, tr);
            } finally {
                delete process.env['HCP_POLICY_SET_SCENARIO'];
            }
        });
    }

    // Every Sentinel run whose working directory is the policy source starts
    // without the .sentinel cache the source arrived with, and leaves none
    // behind (Tests/SentinelCacheScenario.ts). The generated-config run works in
    // a directory the task creates, so it has no cache to arrive with.
    for (const scenario of ['hcp-policy-set', 'test-mode', 'own-config']) {
        it(`Sentinel cache: ${scenario} removes the cache the policy source carried`, async () => {
            const root = fs.mkdtempSync(path.join(os.tmpdir(), `tpc-sentinel-cache-${scenario}-`));
            const cacheDir = path.join(root, 'policy', '.sentinel');
            fs.mkdirSync(path.join(cacheDir, 'modules'), { recursive: true });
            fs.mkdirSync(path.join(root, 'agent-temp'), { recursive: true });
            fs.writeFileSync(path.join(cacheDir, 'modules', 'manifest.json'),
                JSON.stringify({ records: [{ key: 'functions', source: '../functions.sentinel', sourceSum: '', dest: '/elsewhere/functions.sentinel' }] }));
            process.env['SENTINEL_CACHE_SCENARIO'] = scenario;
            process.env['SENTINEL_CACHE_ROOT'] = root;
            try {
                const tr = new ttm.MockTestRunner(path.join(__dirname, 'SentinelCacheScenario.js'));
                await tr.runAsync();
                runValidations(() => {
                    assert(tr.succeeded, `task should have succeeded. errors: ${tr.errorIssues}`);
                    assert(tr.stdout.includes(`Removed Sentinel's cache ${cacheDir}`),
                        `the run must report removing the cache it arrived with; stdout: ${tr.stdout}`);
                    assert(!fs.existsSync(cacheDir), 'no .sentinel cache may remain in the policy source');
                }, tr);
            } finally {
                delete process.env['SENTINEL_CACHE_SCENARIO'];
                delete process.env['SENTINEL_CACHE_ROOT'];
                fs.rmSync(root, { recursive: true, force: true });
            }
        });
    }

    it('SentinelConfigTempDir — generated config and results land in Agent.TempDirectory', async () => {
        const agentTemp = path.join(os.tmpdir(), 'tpc-sentinel-tempdir', 'agent-temp');
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'SentinelConfigTempDir.js'));
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            // The generated sentinel.hcl dir must be created under
            // Agent.TempDirectory (job-end purged), not bare os.tmpdir()
            // (issues #503/#505); the cleanup debug line proves where it lived.
            const configDir = path.join(agentTemp, 'sentinel-config-fixed-tempdir-uuid');
            assert(
                tr.stdout.includes(`Cleaned up temp dir: ${configDir}`),
                `sentinel config dir should be created (and cleaned up) under Agent.TempDirectory; stdout: ${tr.stdout}`,
            );
            // The raw-results file must also land under Agent.TempDirectory
            // (issue #487). It is deliberately NOT deleted at step end — later
            // steps consume it via the resultsFilePath output variable, and the
            // agent purges Agent.TempDirectory when the job finishes.
            const resultsFile = path.join(agentTemp, 'policy-results-fixed-tempdir-uuid.txt');
            assert(fs.existsSync(resultsFile), `results file should exist under Agent.TempDirectory at ${resultsFile}`);
            assert(
                tr.stdout.includes(resultsFile),
                'resultsFilePath output variable should point at the Agent.TempDirectory file',
            );
        }, tr);
    });

    // --- Policy source ---
    expectSuccess('GitSourceClone');
    expectFailure('InsecureGitUrlReject', 'InsecureUrlRejected');

    it('GitShaCheckout — SHA checkout succeeds and masks the policy repo token', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'GitShaCheckout.js'));
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
            // Both the raw token and its derived Basic credential must be
            // registered as secrets so the agent masks them in every log line;
            // guards against accidental removal of the setSecret calls in
            // policy-source.ts (issue #510).
            assert(
                tr.stdout.includes('##vso[task.setsecret]secrettoken'),
                'policyRepoToken should be registered as a secret',
            );
            assert(
                tr.stdout.includes(`##vso[task.setsecret]${Buffer.from(':secrettoken').toString('base64')}`),
                'derived Basic credential should be registered as a secret',
            );
        }, tr);
    });

    it('GitRefInjectionReject — a leading-dash ref is rejected before git runs', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'GitRefInjectionReject.js'));
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            const output = tr.errorIssues.join('\n') + '\n' + tr.stdout;
            assert(/loc_mock_InvalidPolicyRepoRef/.test(output), `ref should be rejected; got: ${output}`);
        }, tr);
    });

    it('SubdirTraversalReject — a `../` subdir escaping the clone dir is rejected', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'SubdirTraversalReject.js'));
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            const output = tr.errorIssues.join('\n') + '\n' + tr.stdout;
            assert(/loc_mock_PolicySubdirOutsideRepo/.test(output), `subdir should be rejected; got: ${output}`);
        }, tr);
    });

    it('SubdirSymlinkReject — a subdir that is a link out of the clone is rejected (#1394)', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'SubdirSymlinkReject.js'));
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert.match(tr.errorIssues.join() + tr.stdout, /loc_mock_PolicySubdirOutsideRepo/);
        }, tr);
    });

    it('GitCheckoutFailure — the error says why git could not check out the commit (#1394)', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'GitCheckoutFailure.js'));
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert.match(tr.errorIssues.join(), /128\nfatal: unable to read tree/);
        }, tr);
    });

    it('GitCloneFailure — a non-zero git clone surfaces as a task failure', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'GitCloneFailure.js'));
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert.match(tr.errorIssues.join(), /fatal: could not read from remote repository/);
            // The clone dir must be registered for cleanup as soon as its path is
            // computed, before the clone that can throw -- not only after a
            // successful clone -- so a failed clone doesn't leak the temp dir
            // (issue #560). The fixed-uuid clone dir path is reused here so this
            // stays in sync with GitCloneFailure.ts's computation.
            const cloneDir = path.join(os.tmpdir(), 'policy-repo-fixed-clonefail-uuid');
            assert(
                tr.stdout.includes(`Cleaned up temp dir: ${cloneDir}`),
                `clone dir should be registered for cleanup even when the clone itself fails; stdout: ${tr.stdout}`,
            );
        }, tr);
    });

    it('PolicyRepoUrlUserinfoReject — a credential in policyRepoUrl is refused before git runs and never reaches a log-visible line (#1105)', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'PolicyRepoUrlUserinfoReject.js'));
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.errorIssues.some((e) => e.includes('PolicyRepoUrlUserInfoRejected')),
                'the refusal must come from assertNoUrlUserInfo, not from an unanswered clone. errors: ' + tr.errorIssues,
            );
            // `##vso[task.setsecret]` lines are how the value is REGISTERED with the
            // masker; the agent consumes them and they never reach the log. Every
            // other line -- including task-lib's own `policyRepoUrl=...` debug line,
            // which getInput() would have written raw -- must be free of it.
            const visible = (tr.stdout + '\n' + tr.stderr + '\n' + tr.errorIssues.join('\n'))
                .split('\n')
                .filter((l) => !l.includes('task.setsecret'))
                .join('\n');
            assert(!visible.includes('PAT-s3cr3t-value'), 'the credential must not appear in any log-visible line. output: ' + visible);
            assert(!tr.invokedToolCount, 'git must not have been invoked; tool invocations: ' + tr.invokedToolCount);
        }, tr);
    });

    it('GitCloneCleanupFailureWarns — a cleanup failure on the clone dir surfaces as a warning, not just debug (#766)', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'GitCloneCleanupFailureWarns.js'));
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'the policy check itself should still succeed even though cleanup failed');
            const cloneDir = path.join(os.tmpdir(), 'policy-repo-fixed-cleanupfail-uuid');
            assert(
                tr.warningIssues.some((w) => w.includes(`Failed to clean up ${cloneDir}`)),
                `cleanup failure must be surfaced as a warning; warnings: ${tr.warningIssues}`,
            );
        }, tr);
    });

    it('MissingSubdir — an absent subdir in the clone surfaces a clear error', async () => {
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'MissingSubdir.js'));
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            const output = tr.errorIssues.join('\n') + '\n' + tr.stdout;
            assert(/Policy subdirectory does not exist in the cloned repo/.test(output), `should report missing subdir; got: ${output}`);
        }, tr);
    });

    // --- Results publishing ---
    expectSuccess('PublishResults');

    // --- SARIF output ---
    it('OpaSarifOutput — writes a SARIF 2.1.0 report of violations', async () => {
        const sarifPath = path.join(os.tmpdir(), 'tpc-sarif', 'policy.sarif');
        fs.rmSync(sarifPath, { force: true });
        const tr = new ttm.MockTestRunner(path.join(__dirname, 'OpaSarifOutput.js'));
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed (policy violations)');
            assert(fs.existsSync(sarifPath), `SARIF report should exist at ${sarifPath}`);
            const sarif = JSON.parse(fs.readFileSync(sarifPath, 'utf-8')) as {
                $schema: string;
                version: string;
                runs: Array<{
                    tool: { driver: { name: string; rules: Array<{ id: string }> } };
                    results: Array<{ ruleId: string; ruleIndex: number; level: string; message: { text: string } }>;
                }>;
            };
            assert.strictEqual(sarif.version, '2.1.0', 'SARIF version must be 2.1.0');
            assert(/sarif-2\.1\.0/.test(sarif.$schema), 'SARIF $schema should reference 2.1.0');
            assert.strictEqual(sarif.runs.length, 1, 'exactly one run');
            const run = sarif.runs[0];
            assert.strictEqual(run.tool.driver.name, 'TerraformPolicyCheck', 'driver name');
            assert.strictEqual(run.results.length, 2, 'one result per violation');
            run.results.forEach(r => {
                assert.strictEqual(r.level, 'error', 'OPA violations map to error level');
                assert(r.ruleId.length > 0, 'ruleId is set');
                assert(r.message.text.length > 0, 'message text is set');
                assert(run.tool.driver.rules.some(rule => rule.id === r.ruleId), 'result references a catalogued rule');
            });
            const messages = run.results.map(r => r.message.text);
            assert(messages.includes('S3 bucket must not be public'), 'violation message preserved verbatim');
        }, tr);
    });
});
