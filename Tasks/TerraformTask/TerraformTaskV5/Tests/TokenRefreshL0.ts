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
import { TerraformCommandHandlerOCI } from '../src/oci-terraform-command-handler';
import { TerraformAuthorizationCommandInitializer } from '../src/terraform-commands';

/**
 * AWS and Google Cloud read the token file again when their session ends, one hour into a
 * long apply, and OCI reads it for every request, while an Azure DevOps token is valid for
 * minutes (#1392). For OCI, read in the source of provider 9.12.1 and of the SDK it uses
 * (sessionTokenConfigurationProvider.KeyID). The renewal itself is writeRenewedSecretFile of
 * the shared package, which has its own tests; these prove that each identity uses it.
 */
describe('Sign-in token renewal (#1392)', function () {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch shared modules
    const t = tasks as any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ado = adoModule as any;
    const originalTasks = { getInput: t.getInput, debug: t.debug, warning: t.warning, setSecret: t.setSecret };
    const { generateIdToken, exchangeOidcForUpst, readUrlInput } = ado;
    const originalSetInterval = global.setInterval;
    const originalEnv = { ...process.env };

    let dir: string;
    let ticks: Array<() => void>;
    let minted: Array<{ service: string; requestUri?: string }>;
    let mintError: Error | undefined;
    let warnings: string[];
    let secrets: string[];

    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-token-refresh-'));
        process.env.AGENT_TEMPDIRECTORY = dir;
        process.env.SYSTEM_OIDCREQUESTURI = 'https://dev.azure.com/oidc';
        ticks = [];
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
        ado.exchangeOidcForUpst = async (token: string) => `session-of-${token}`;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- replaces an overloaded function
        (global as any).setInterval = (tick: () => void) => {
            ticks.push(tick);
            return originalSetInterval(() => { /* fired by the test */ }, 1_000_000);
        };
    });

    afterEach(() => {
        global.setInterval = originalSetInterval;
        Object.assign(ado, { generateIdToken, exchangeOidcForUpst, readUrlInput });
        Object.assign(t, originalTasks);
        EnvironmentVariableHelper.clearTrackedVariables();
        for (const name of Object.keys(process.env)) if (!(name in originalEnv)) delete process.env[name];
        Object.assign(process.env, originalEnv);
        fs.rmSync(dir, { recursive: true, force: true });
    });

    async function fire(): Promise<void> {
        for (const tick of ticks) tick();
        await new Promise(resolve => setImmediate(resolve));
    }

    /** Every identity that reads its token from a file: the file it reads must be the one that is renewed. */
    const aws = () => process.env.AWS_WEB_IDENTITY_TOKEN_FILE!;
    const gcp = (variable: string) => () => JSON.parse(fs.readFileSync(process.env[variable]!, 'utf8')).credential_source.file;
    const oci = (home: string) => () => /^security_token_file=(.*)$/m.exec(fs.readFileSync(path.join(process.env[home]!, '.oci', 'config'), 'utf8'))![1];
    const runner = { arg: () => runner };
    const plan = new TerraformAuthorizationCommandInitializer('plan', '.', 'connection');
    const identities: Array<[string, () => Promise<unknown>, () => string]> = [
        ['AWS provider', () => new TerraformCommandHandlerAWS().handleProvider(plan), aws],
        ['s3 backend, init', () => new TerraformCommandHandlerAWS().handleBackend(runner as never), aws],
        ['s3 backend, later command', () => new TerraformCommandHandlerAWS().configureBackendCredentials(), aws],
        ['Google Cloud provider', () => new TerraformCommandHandlerGCP().handleProvider(plan), gcp('GOOGLE_CREDENTIALS')],
        ['gcs backend, init', () => new TerraformCommandHandlerGCP().handleBackend(runner as never), gcp('GOOGLE_BACKEND_CREDENTIALS')],
        ['gcs backend, later command', () => new TerraformCommandHandlerGCP().configureBackendCredentials(), gcp('GOOGLE_BACKEND_CREDENTIALS')],
        ['OCI provider', () => new TerraformCommandHandlerOCI().handleProvider(plan), oci('TF_HOME_OVERRIDE')],
        ['oci backend, init', () => new TerraformCommandHandlerOCI().handleBackend(runner as never), oci('OCI_HOME_OVERRIDE')],
        ['oci backend, later command', () => new TerraformCommandHandlerOCI().configureBackendCredentials(), oci('OCI_HOME_OVERRIDE')],
    ];
    for (const [name, signIn, tokenFile] of identities) {
        describe(name, () => {
            const read = () => fs.readFileSync(tokenFile(), 'utf8').replace('session-of-', '');
            beforeEach(async () => {
                t.getInput = ado.readUrlInput = (input: string) => {
                    if (/AuthScheme/.test(input)) return 'WorkloadIdentityFederation';
                    if (/ProjectNumber/i.test(input)) return '123456789012';
                    if (/ProjectId/i.test(input)) return 'my-project';
                    if (/ServiceAccountEmail/.test(input)) return 'tf@my-project.iam.gserviceaccount.com';
                    if (/RoleArn/i.test(input)) return 'arn:aws:iam::123456789012:role/tf';
                    if (/IdentityDomainUrl/.test(input)) return 'https://idcs-0123456789abcdef0123456789abcdef.identity.oraclecloud.com';
                    if (/TenancyOcid/.test(input)) return 'ocid1.tenancy.oc1..aaaaaaaaexampletenancyocid';
                    if (/OCIWifRegion|ociWifRegion/.test(input)) return 'us-ashburn-1';
                    if (input === 'backendOCIStateBackend') return 'objectStorage';
                    if (input === 'workingDirectory') return dir;
                    return 'value';
                };
                await signIn();
                assert.strictEqual(read(), 'token-1');
                warnings = [];
            });

            it('finds a new token in the same file', async () => {
                await fire();
                assert.strictEqual(read(), 'token-2');
                assert.ok(secrets.includes(fs.readFileSync(tokenFile(), 'utf8')), 'not masked');
                await fire();
                assert.strictEqual(read(), 'token-3');
                assert.deepStrictEqual(warnings, []);
            });

            it('keeps the token when a new one cannot be had, and warns', async () => {
                mintError = new Error('no answer');
                await fire();
                assert.strictEqual(read(), 'token-1');
                assert.match(warnings.join('\n'), /^Could not renew.*no answer$/);
            });

            // A later credential pass of the same step can clear or change it (#1026).
            it('asks at the address of the first token, and leaves the variable as it finds it', async () => {
                for (const current of [undefined, 'https://dev.azure.com/other']) {
                    if (current === undefined) delete process.env.SYSTEM_OIDCREQUESTURI;
                    else process.env.SYSTEM_OIDCREQUESTURI = current;
                    await fire();
                    assert.strictEqual(process.env.SYSTEM_OIDCREQUESTURI, current);
                }
                assert.deepStrictEqual(minted.map(m => m.requestUri), Array(3).fill('https://dev.azure.com/oidc'));
            });
        });
    }
});
