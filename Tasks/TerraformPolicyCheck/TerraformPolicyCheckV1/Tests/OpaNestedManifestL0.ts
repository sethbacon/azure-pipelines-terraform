import * as assert from 'assert';
import { EventEmitter } from 'events';
import fs = require('fs');
import os = require('os');
import path = require('path');
import tasks = require('azure-pipelines-task-lib/task');
import { runOpa } from '../src/opa-engine';
import { runOpaPolicySet } from '../src/opa-policy-set';
import { runPolicyTests } from '../src/policy-tests';

/**
 * A bundle manifest below the root of an OPA policy directory.
 *
 * PROVENANCE: which layouts are refused and which are not was measured with
 * `opa exec --bundle` and `opa test --bundle`. With `a.rego`, `sub/b.rego` and
 * `sub/.manifest`, OPA 1.22.4 loads both files; OPA 1.23.0 drops `a.rego`, exits
 * 0 and prints nothing to stderr. `.manifest.pb` and a hidden directory behave
 * the same. Neither version treats any layout under "accepts" as a manifest
 * below the root.
 */
describe('OPA: a bundle manifest below the policy root', function () {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch the shared task-lib module
    const t = tasks as any;
    const taskOrig = { tool: t.tool, getVariable: t.getVariable, getInput: t.getInput, loc: t.loc, warning: t.warning };
    const passingDecision = JSON.stringify({ result: [{ path: 'input.json', result: [] }] });
    const passingTests = JSON.stringify([{ package: 'data.terraform_test', name: 'test_a' }]);

    let root: string;
    let policyDir: string;
    let input: string;
    let runs: string[][];

    beforeEach(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), 'opa-nested-manifest-'));
        policyDir = path.join(root, 'policy');
        input = path.join(root, 'plan.json');
        fs.writeFileSync(input, '{}');
        write('policies.hcl', 'policy "deny" {\n  query = "data.terraform.deny"\n  enforcement_level = "mandatory"\n}\n');
        write('a.rego', 'package terraform\n');
        write('sub/b.rego', 'package terraform\n');
        runs = [];
        t.getVariable = (name: string) => (name === 'Agent.TempDirectory' ? root : undefined);
        t.getInput = () => undefined;
        t.loc = (key: string, ...args: unknown[]) => [key, ...args].join(' ');
        t.warning = () => { /* not under test */ };
        t.tool = () => {
            const runner = new EventEmitter() as EventEmitter & Record<string, unknown>;
            const args: string[] = [];
            runner.arg = (value: string | string[]) => { args.push(...([] as string[]).concat(value)); return runner; };
            runner.killChildProcess = () => { /* never times out here */ };
            runner.execAsync = async () => {
                runs.push([...args]);
                runner.emit('stdout', Buffer.from(args[0] === 'exec' ? passingDecision : passingTests));
                return 0;
            };
            return runner;
        };
    });

    afterEach(() => {
        Object.assign(t, taskOrig);
        fs.rmSync(root, { recursive: true, force: true });
    });

    function write(name: string, content: string): void {
        const file = path.join(policyDir, name);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
    }

    const modes: Array<[string, () => Promise<{ passed: boolean }>]> = [
        ['evaluate', () => runOpa('/usr/bin/opa', policyDir, input)],
        ['evaluate with hcpPolicySet', () => runOpaPolicySet('/usr/bin/opa', policyDir, input, [])],
        ['test', () => runPolicyTests('opa', '/usr/bin/opa', policyDir)],
    ];

    for (const [mode, run] of modes) {
        for (const manifest of ['sub/.manifest', 'sub/.manifest.pb', 'sub/deeper/.manifest', '.hidden/.manifest']) {
            it(`${mode}: refuses ${manifest}, before running OPA`, async () => {
                write(manifest, '{}');
                await assert.rejects(run, (err: Error) => {
                    assert.strictEqual(err.message, `OpaNestedManifest ${path.join(policyDir, manifest)}`);
                    return true;
                });
                assert.deepStrictEqual(runs, []);
            });
        }

        it(`${mode}: refuses a manifest below the root when the root has one too`, async () => {
            write('.manifest', '{}');
            write('sub/.manifest', '{}');
            await assert.rejects(run, /OpaNestedManifest/);
            assert.deepStrictEqual(runs, []);
        });

        for (const accepted of ['.manifest', '.manifest.pb', 'sub/foo.manifest', 'sub/.manifest.json', 'sub/.MANIFEST', 'sub/.manifest/README.md']) {
            it(`${mode}: accepts ${accepted}`, async () => {
                write(accepted, '{}');
                assert.strictEqual((await run()).passed, true);
                assert.strictEqual(runs.length, 1);
            });
        }
    }

    it('evaluate: leaves a tarball to OPA, which refuses a nested manifest in one itself', async () => {
        const tarball = path.join(root, 'bundle.tar.gz');
        fs.writeFileSync(tarball, '');
        assert.strictEqual((await runOpa('/usr/bin/opa', tarball, input)).passed, true);
        assert.strictEqual(runs.length, 1);
    });

    it('test: does not apply to Sentinel', async () => {
        write('sub/.manifest', '{}');
        // The fake engine's answer is not a Sentinel report, so the run fails
        // after Sentinel started: the manifest did not stop it.
        await assert.rejects(() => runPolicyTests('sentinel', '/usr/bin/sentinel', policyDir), /sentinel test ran no tests/);
        assert.deepStrictEqual(runs, [['test', '-json']]);
    });
});
