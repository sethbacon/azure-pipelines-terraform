import * as assert from 'assert';
import tasks = require('azure-pipelines-task-lib/task');
import { ResultsPublisher } from '../src/results-publisher';
import { TempFileManager } from '../src/temp-file-manager';

/** A sensitive output was masked only as the exact text of its TF_OUT_* variable (#1392). */
describe('Masking of sensitive outputs (#1392)', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch the shared task-lib module
    const t = tasks as any;
    const original = { setSecret: t.setSecret, setVariable: t.setVariable, warning: t.warning, debug: t.debug };
    let secrets: string[];
    let variables: string[];

    beforeEach(() => {
        secrets = [];
        variables = [];
        t.debug = () => { /* silence */ };
        t.warning = () => { /* silence */ };
        // As in task-lib, which refuses a value with a line break.
        t.setSecret = (value: string) => { if (/[\r\n]/.test(value)) throw new Error('LIB_MultilineSecret'); secrets.push(value); };
        t.setVariable = (name: string) => { variables.push(name); };
    });
    afterEach(() => { Object.assign(t, original); });

    const publish = (outputs: Record<string, unknown>) =>
        new ResultsPublisher(new TempFileManager()).setOutputVariables(JSON.stringify(outputs));

    it('masks every line of a value that no variable can hold', () => {
        publish({ key: { sensitive: true, value: '-----BEGIN KEY-----\nbGluZS1vbmU\nbGluZS10d28\n' } });
        assert.deepStrictEqual(variables, []);
        for (const line of ['bGluZS1vbmU', 'bGluZS10d28']) assert.ok(secrets.includes(line), line);
    });

    it('masks a value that is too long for a variable', () => {
        const value = 'x'.repeat(100_000);
        publish({ blob: { sensitive: true, value } });
        assert.deepStrictEqual(variables, []);
        assert.ok(secrets.includes(value));
    });

    it('masks each text inside an object or a list, not only the whole', () => {
        publish({ database: { sensitive: true, value: { host: 'db.internal', users: [{ password: 'pa55-in-a-list' }] } } });
        assert.deepStrictEqual(variables, ['TF_OUT_database']);
        for (const text of ['db.internal', 'pa55-in-a-list']) assert.ok(secrets.includes(text), text);
    });

    it('leaves an output that is not sensitive alone', () => {
        publish({ name: { sensitive: false, value: { a: 'plain-value' } }, other: { value: 'also-plain' } });
        assert.deepStrictEqual(secrets, []);
    });
});
