import * as assert from 'assert';
import { EventEmitter } from 'events';
import fs = require('fs');
import os = require('os');
import path = require('path');
import tasks = require('azure-pipelines-task-lib/task');
import { runOpa } from '../src/opa-engine';
import { runOpaPolicySet } from '../src/opa-policy-set';
import { neutralizeLoggingCommands, toSingleLogLine } from '../src/log-markers';

/**
 * What OPA did and did not evaluate has to reach the result.
 *
 * `opa exec` picks its inputs by file extension. A file it has no parser for is
 * skipped, and the answer is then an empty result list with exit code 0.
 */
describe('OPA: which inputs were evaluated', function () {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch the shared task-lib module
    const t = tasks as any;
    const taskOrig = { tool: t.tool, getVariable: t.getVariable, getInput: t.getInput, loc: t.loc, warning: t.warning, error: t.error };

    let root: string;
    let policyDir: string;
    let input: string;
    let answer: unknown;
    let inputs: Record<string, string>;

    beforeEach(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), 'opa-input-coverage-'));
        policyDir = path.join(root, 'policy');
        fs.mkdirSync(policyDir);
        fs.writeFileSync(path.join(policyDir, 'policies.hcl'), 'policy "deny ##vso[task.complete result=Succeeded]" {\n  query = "data.terraform.deny"\n  enforcement_level = "mandatory"\n}\n');
        input = path.join(root, 'plan.json');
        fs.writeFileSync(input, '{}');
        inputs = {};
        t.getVariable = (name: string) => (name === 'Agent.TempDirectory' ? root : undefined);
        t.getInput = (name: string) => inputs[name];
        t.loc = (key: string, ...args: unknown[]) => [key, ...args].join(' ');
        t.warning = () => { /* not under test */ };
        t.error = () => { /* not under test */ };
        t.tool = () => {
            const runner = new EventEmitter() as EventEmitter & Record<string, unknown>;
            runner.arg = () => runner;
            runner.killChildProcess = () => { /* never times out here */ };
            runner.execAsync = async () => {
                runner.emit('stdout', Buffer.from(JSON.stringify(answer)));
                return 0;
            };
            return runner;
        };
    });

    afterEach(() => {
        Object.assign(t, taskOrig);
        fs.rmSync(root, { recursive: true, force: true });
    });

    for (const empty of [{ result: [] }, {}]) {
        it(`fails when nothing was evaluated: ${JSON.stringify(empty)}`, async () => {
            answer = empty;
            await assert.rejects(() => runOpa('/usr/bin/opa', policyDir, input), (err: Error) => {
                assert.strictEqual(err.message, `OpaNothingEvaluated ${input}`);
                return true;
            });
            await assert.rejects(() => runOpaPolicySet('/usr/bin/opa', policyDir, input, []), /^Error: OpaNothingEvaluated /);
        });
    }

    it('counts the violations of every evaluated file, naming the file', async () => {
        answer = { result: [{ path: 'in/a.json', result: [] }, { path: 'in/b.json', result: ['open port'] }, { path: 'in/c.json', result: ['no tag', 'open port'] }] };
        const result = await runOpa('/usr/bin/opa', policyDir, input);
        assert.strictEqual(result.passed, false);
        assert.deepStrictEqual(result.violations, ['in/b.json: open port', 'in/c.json: no tag', 'in/c.json: open port']);
    });

    it('failMode defined: a file whose decision is truthy fails, even when the first one is not', async () => {
        inputs['failMode'] = 'defined';
        answer = { result: [{ path: 'in/a.json', result: false }, { path: 'in/b.json', result: true }] };
        const result = await runOpa('/usr/bin/opa', policyDir, input);
        assert.strictEqual(result.passed, false);
        assert.strictEqual(result.violations.length, 1);
        assert.ok(result.violations[0].startsWith('in/b.json: '), result.violations[0]);
    });

    it('a single evaluated file keeps its messages as they are', async () => {
        answer = { result: [{ path: 'plan.json', result: ['open port'] }] };
        assert.deepStrictEqual((await runOpa('/usr/bin/opa', policyDir, input)).violations, ['open port']);
    });

    it('all files clean: passes', async () => {
        answer = { result: [{ path: 'in/a.json', result: [] }, { path: 'in/b.json' }] };
        assert.strictEqual((await runOpa('/usr/bin/opa', policyDir, input)).passed, true);
    });

    it('a policy name cannot carry a logging command into the log', async () => {
        answer = { result: [{ path: 'plan.json', result: [] }] };
        const lines: string[] = [];
        const original = console.log;
        console.log = (line: string) => { lines.push(line); };
        try {
            await runOpaPolicySet('/usr/bin/opa', policyDir, input, []);
        } finally {
            console.log = original;
        }
        assert.deepStrictEqual(lines.filter((l) => l.startsWith('PASS')), ['PASS - deny # #vso[task.complete result=Succeeded] [mandatory]']);
    });
});

describe('text that must not act as an agent logging command', () => {
    it('breaks every marker, wherever it is in the line and in any case', () => {
        assert.strictEqual(neutralizeLoggingCommands('a ##vso[x] b ##VSO[y] ##[error]z ### ##x'), 'a # #vso[x] b # #VSO[y] # #[error]z ### ##x');
        assert.strictEqual(neutralizeLoggingCommands('one\ntwo'), 'one\ntwo');
    });

    it('every line this task prints itself goes through it', () => {
        // Names in these lines come from the policy source and the engine's report.
        const src = path.join(__dirname, '..', 'src');
        const calls = fs.readdirSync(src)
            .filter((file) => file.endsWith('.ts') && !file.endsWith('.d.ts'))
            .flatMap((file) => [...fs.readFileSync(path.join(src, file), 'utf8').matchAll(/(?:console\.(?:log|info|warn|error)|process\.std(?:out|err)\.write)\((.{0,20})/g)]
                .map((match) => `${file}: ${match[1]}`));
        assert.ok(calls.length >= 4, `expected the known call sites, found ${calls.length}`);
        assert.deepStrictEqual(calls.filter((call) => !/: toSingleLogLine\($/.test(call.slice(0, call.indexOf('(') + 1))), []);
    });

    it('a single log line has no line break and no marker', () => {
        assert.strictEqual(toSingleLogLine('a\r\nb\nc\rd\u2028e\u2029##vso[x]'), 'a b c d e # #vso[x]');
        // A line break between the two halves of a marker does not join them.
        assert.strictEqual(toSingleLogLine('##\nvso[x]'), '## vso[x]');
    });
});
