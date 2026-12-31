import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import tasks = require('azure-pipelines-task-lib/task');
import { resolveToolPath } from '../src/tool-path';

describe('resolveToolPath (#1393)', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch the shared task-lib module
    const t = tasks as any;
    const original = { getVariable: t.getVariable, which: t.which };
    let dir: string, recorded: string | undefined;

    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tool-path-'));
        for (const name of ['opa', 'opa.exe', 'tfpolicy-plugin']) fs.writeFileSync(path.join(dir, name), '');
        t.getVariable = (name: string) => (name === 'policyAgentLocation' ? recorded : undefined);
        t.which = (name: string, check: boolean) => `on PATH: ${name} ${check}`;
    });
    afterEach(() => {
        Object.assign(t, original);
        fs.rmSync(dir, { recursive: true, force: true });
    });

    for (const [tool, file, found] of [
        ['opa', 'opa', true],
        ['opa', 'opa.exe', true],
        ['opa', undefined, false],
        ['opa', 'deleted/opa', false],
        ['sentinel', 'opa', false],
        // Its name begins with that of another agent.
        ['tfpolicy', 'tfpolicy-plugin', false],
    ] as const) {
        it(`${tool} with ${file ?? 'nothing'} recorded: ${found ? 'the recorded file' : 'PATH'}`, () => {
            recorded = file && path.join(dir, file);
            assert.strictEqual(resolveToolPath(tool, 'policyAgentLocation'), found ? recorded : `on PATH: ${tool} true`);
        });
    }
});
