import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import tasks = require('azure-pipelines-task-lib/task');
// One exports object: readUrlInput is patched on it.
import adoModule = require('@4cloudguru/pipeline-task-ado');
import { TerraformCommandHandlerGeneric } from '../src/generic-terraform-command-handler';

/** backendConfigArgs reaches the command line, and Terraform saves it on disk (#1392). */
describe('Credentials in backendConfigArgs (#1392)', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch the shared task-lib module
    const t = tasks as any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ado = adoModule as any;
    const { readUrlInput } = ado;
    const original = { getInput: t.getInput, warning: t.warning, debug: t.debug };
    let dir: string;
    let cache: string;
    let warnings: string[];

    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-generic-backend-'));
        cache = path.join(dir, '.terraform', 'terraform.tfstate');
        warnings = [];
        t.debug = () => { /* silence */ };
        t.warning = (message: string) => { warnings.push(message); };
    });
    afterEach(() => {
        Object.assign(t, original);
        ado.readUrlInput = readUrlInput;
        fs.rmSync(dir, { recursive: true, force: true });
    });

    /** What `init` does: hand over the settings, let terraform save them, then the hook. */
    async function init(line: string, initFailed = false): Promise<string[]> {
        ado.readUrlInput = (name: string) => (name === 'backendConfigArgs' ? line : undefined);
        t.getInput = (name: string) => (name === 'workingDirectory' ? dir : undefined);
        const args: string[] = [];
        const runner = { arg: (value: string) => { args.push(value); return runner; } };
        const handler = new TerraformCommandHandlerGeneric();
        await handler.handleBackend(runner as never);
        fs.mkdirSync(path.dirname(cache));
        fs.writeFileSync(cache, '{}');
        fs.chmodSync(cache, 0o644);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a protected hook
        await (handler as any).afterInit(initFailed);
        return args;
    }
    const mode = () => fs.statSync(cache).mode & 0o777;

    for (const line of [
        'conn_str=postgres://user:pa55@host/db?sslmode=require',
        'conn_str=host=db user=tf password=pa55',
        'password=pa55',
        'access_token = abc',
        'secret_key=abc',
        'address=https://host/state?token=abc',
    ]) {
        it(`warns about '${line}', passes it on, and restricts the file that terraform saved it in`, async () => {
            assert.deepStrictEqual(await init(line), [`-backend-config=${line}`]);
            assert.strictEqual(warnings.length, 1);
            assert.match(warnings[0], /PG_CONN_STR/);
            assert.ok(!warnings[0].includes('pa55'));
            if (process.platform !== 'win32') assert.strictEqual(mode(), 0o600);
        });
    }

    it('restricts the file after a failed init too', async () => {
        await init('password=pa55', true);
        if (process.platform !== 'win32') assert.strictEqual(mode(), 0o600);
    });

    for (const line of ['address=https://host:8443/state', 'conn_str=postgres://user@host/db', 'skip_token_check=true', 'path=a@b:c/d']) {
        it(`leaves '${line}' alone`, async () => {
            await init(line);
            assert.deepStrictEqual(warnings, []);
            if (process.platform !== 'win32') assert.strictEqual(mode(), 0o644);
        });
    }
});
