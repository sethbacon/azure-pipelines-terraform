import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import tasks = require('azure-pipelines-task-lib/task');
import { EnvironmentVariableHelper } from '@4cloudguru/pipeline-task-ado';
// One exports object: generateIdToken is patched on it.
import adoModule = require('@4cloudguru/pipeline-task-ado');
import { TerraformCommandHandlerAWS } from '../src/aws-terraform-command-handler';
import { TerraformCommandHandlerGCP } from '../src/gcp-terraform-command-handler';
import { TerraformAuthorizationCommandInitializer } from '../src/terraform-commands';
import { TOKEN_REFRESH_INTERVAL_MS, writeTokenFile } from '../src/token-refresh';

/**
 * AWS and Google Cloud read the token file again when their session ends, one hour into a
 * long apply, while an Azure DevOps token is valid for minutes (#1392).
 */
describe('Sign-in token renewal (#1392)', function () {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch shared modules
    const t = tasks as any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ado = adoModule as any;
    const originalTasks = { getInput: t.getInput, debug: t.debug, warning: t.warning, setSecret: t.setSecret };
    const { generateIdToken } = ado;
    const originalSetInterval = global.setInterval;
    const originalEnv = { ...process.env };

    let dir: string;
    let timers: Array<{ tick: () => void; ms: number; cleared: () => boolean }>;
    let minted: Array<{ service: string; requestUri?: string }>;
    let mintError: Error | undefined;
    let warnings: string[];
    let secrets: string[];

    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-token-refresh-'));
        process.env.AGENT_TEMPDIRECTORY = dir;
        process.env.SYSTEM_OIDCREQUESTURI = 'https://dev.azure.com/oidc';
        timers = [];
        minted = [];
        mintError = undefined;
        warnings = [];
        secrets = [];
        t.debug = () => { /* silence */ };
        t.warning = (message: string) => { warnings.push(message); };
        t.setSecret = (value: string) => { secrets.push(value); };
        ado.generateIdToken = async (service: string) => {
            minted.push({ service, requestUri: process.env.SYSTEM_OIDCREQUESTURI });
            if (mintError) throw mintError;
            return `token-${minted.length}`;
        };
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- replaces an overloaded function
        (global as any).setInterval = (tick: () => void, ms: number) => {
            const timer = originalSetInterval(() => { /* fired by the test */ }, 1_000_000);
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- internal state of a Node timer
            timers.push({ tick, ms, cleared: () => (timer as any)._destroyed });
            return timer;
        };
    });

    afterEach(() => {
        global.setInterval = originalSetInterval;
        ado.generateIdToken = generateIdToken;
        Object.assign(t, originalTasks);
        EnvironmentVariableHelper.clearTrackedVariables();
        for (const name of Object.keys(process.env)) if (!(name in originalEnv)) delete process.env[name];
        Object.assign(process.env, originalEnv);
        fs.rmSync(dir, { recursive: true, force: true });
    });

    async function fire(): Promise<void> {
        for (const timer of timers) timer.tick();
        await new Promise(resolve => setImmediate(resolve));
    }

    describe('writeTokenFile', () => {
        let file: string;
        beforeEach(async () => {
            file = path.join(dir, 'token.jwt');
            await writeTokenFile('connection', file);
        });
        const read = () => fs.readFileSync(file, 'utf8');

        it('writes the first token at once, and a new one at every interval', async () => {
            assert.strictEqual(read(), 'token-1');
            assert.deepStrictEqual(timers.map(timer => timer.ms), [TOKEN_REFRESH_INTERVAL_MS]);
            await fire();
            assert.strictEqual(read(), 'token-2');
            await fire();
            assert.strictEqual(read(), 'token-3');
            assert.deepStrictEqual(minted.map(m => m.service), ['connection', 'connection', 'connection']);
            assert.deepStrictEqual(secrets, ['token-1', 'token-2', 'token-3']);
            assert.deepStrictEqual(fs.readdirSync(dir), ['token.jwt'], 'no second file may stay behind');
            if (process.platform !== 'win32') assert.strictEqual(fs.statSync(file).mode & 0o777, 0o600);
        });

        it('uses the request address of the first token, and leaves the variable as it finds it', async () => {
            delete process.env.SYSTEM_OIDCREQUESTURI;
            await fire();
            assert.strictEqual(process.env.SYSTEM_OIDCREQUESTURI, undefined);
            process.env.SYSTEM_OIDCREQUESTURI = 'https://dev.azure.com/other';
            await fire();
            assert.strictEqual(process.env.SYSTEM_OIDCREQUESTURI, 'https://dev.azure.com/other');
            assert.deepStrictEqual(minted.map(m => m.requestUri), Array(3).fill('https://dev.azure.com/oidc'));
        });

        it('keeps the token in place when a new one cannot be had, warns, and tries again', async () => {
            mintError = new Error('no answer');
            await fire();
            assert.strictEqual(read(), 'token-1');
            assert.strictEqual(warnings.length, 1);
            assert.match(warnings[0], /Could not renew.*no answer/);
            mintError = undefined;
            await fire();
            assert.strictEqual(read(), 'token-3');
        });

        it('stops, and writes nothing, once the cleanup of the step has deleted the file', async () => {
            timers[0].tick();
            fs.unlinkSync(file);
            await new Promise(resolve => setImmediate(resolve));
            assert.deepStrictEqual(fs.readdirSync(dir), []);
            assert.strictEqual(timers[0].cleared(), true);
            assert.deepStrictEqual(warnings, []);
        });
    });

    /** Every identity that reads its token from a file: the file it reads must be the one that is renewed. */
    const aws = () => process.env.AWS_WEB_IDENTITY_TOKEN_FILE!;
    const gcp = (variable: string) => () => JSON.parse(fs.readFileSync(process.env[variable]!, 'utf8')).credential_source.file;
    const runner = { arg: () => runner };
    const plan = new TerraformAuthorizationCommandInitializer('plan', '.', 'connection');
    const identities: Array<[string, () => Promise<unknown>, () => string]> = [
        ['AWS provider', () => new TerraformCommandHandlerAWS().handleProvider(plan), aws],
        ['s3 backend, init', () => new TerraformCommandHandlerAWS().handleBackend(runner as never), aws],
        ['s3 backend, later command', () => new TerraformCommandHandlerAWS().configureBackendCredentials(), aws],
        ['Google Cloud provider', () => new TerraformCommandHandlerGCP().handleProvider(plan), gcp('GOOGLE_CREDENTIALS')],
        ['gcs backend, init', () => new TerraformCommandHandlerGCP().handleBackend(runner as never), gcp('GOOGLE_BACKEND_CREDENTIALS')],
        ['gcs backend, later command', () => new TerraformCommandHandlerGCP().configureBackendCredentials(), gcp('GOOGLE_BACKEND_CREDENTIALS')],
    ];
    for (const [name, signIn, tokenFile] of identities) {
        it(`renews the token of the ${name}`, async () => {
            t.getInput = (input: string) => {
                if (/AuthScheme/.test(input)) return 'WorkloadIdentityFederation';
                if (/ProjectNumber/i.test(input)) return '123456789012';
                if (/ProjectId/i.test(input)) return 'my-project';
                if (/ServiceAccountEmail/.test(input)) return 'tf@my-project.iam.gserviceaccount.com';
                if (/RoleArn/i.test(input)) return 'arn:aws:iam::123456789012:role/tf';
                if (input === 'workingDirectory') return dir;
                return 'value';
            };
            await signIn();
            assert.strictEqual(fs.readFileSync(tokenFile(), 'utf8'), 'token-1');
            await fire();
            assert.strictEqual(fs.readFileSync(tokenFile(), 'utf8'), 'token-2');
        });
    }
});
