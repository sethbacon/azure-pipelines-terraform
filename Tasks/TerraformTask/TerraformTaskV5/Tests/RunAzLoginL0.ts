import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { EnvironmentVariableHelper } from '@4cloudguru/pipeline-task-ado';
import tasks = require('azure-pipelines-task-lib/task');
import { TerraformCommandHandlerAzureRM, AZ_LOGIN_TIMEOUT_MS } from '../src/azure-terraform-command-handler';
import { CommandExecutor } from '../src/command-executor';
import { TerraformAuthorizationCommandInitializer } from '../src/terraform-commands';

/**
 * Direct unit tests for the opt-in `runAzLogin` path (#635). This is the one
 * handler path that places a live WIF federated token or service-principal
 * secret on `az login`'s argv, and it previously had zero test coverage — a
 * future refactor that flipped its default-off gate or broke a scheme branch
 * would have shipped green. These tests exercise the REAL runAzLogin/
 * handleProvider code (only the task-lib surface and `az` tool runner are
 * stubbed, never the handler itself): the default-off gate, the exact argv
 * built for each authorization scheme, the setSecret() masking of every
 * credential placed on argv, and the non-zero-exit / az-missing failures.
 */
describe('runAzLogin — opt-in az login gate, argv shape & secret masking (#635)', function () {
    // The WIF branch runs the real generateIdToken (fetch stubbed) with no retries.
    this.timeout(10000);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch the shared task-lib module
    const t = tasks as any;
    const orig = {
        debug: t.debug,
        warning: t.warning,
        which: t.which,
        tool: t.tool,
        setSecret: t.setSecret,
        loc: t.loc,
        getInput: t.getInput,
        getBoolInput: t.getBoolInput,
        getEndpointAuthorizationScheme: t.getEndpointAuthorizationScheme,
        getEndpointAuthorizationParameter: t.getEndpointAuthorizationParameter,
        getEndpointDataParameter: t.getEndpointDataParameter,
    };
    let originalFetch: typeof globalThis.fetch;
    let originalOidcUri: string | undefined;

    const setSecretCalls: string[] = [];
    // One record per `tasks.tool()` invocation, capturing the flattened argv and
    // the exec options passed to execAsync.
    let createdTools: { path: string; args: string[]; execOptions: unknown[] }[] = [];
    let nextExitCode = 0;
    /** What az writes to stderr, by the arguments of the call. */
    let stderrOf: (args: string[]) => string = () => '';

    beforeEach(() => {
        originalFetch = globalThis.fetch;
        originalOidcUri = process.env['SYSTEM_OIDCREQUESTURI'];
        setSecretCalls.length = 0;
        createdTools = [];
        nextExitCode = 0;
        stderrOf = () => '';

        t.debug = () => { /* silence */ };
        t.warning = () => { /* silence the SP deprecation warning */ };
        t.loc = (k: string) => k;
        t.which = () => '/usr/bin/az';
        t.setSecret = (s: string) => { setSecretCalls.push(s); };
        t.tool = (path: string) => {
            const rec = { path, args: [] as string[], execOptions: [] as unknown[] };
            createdTools.push(rec);
            const listeners: Record<string, (data: string) => void> = {};
            const tool = {
                on(event: string, listener: (data: string) => void) { listeners[event] = listener; },
                arg(a: string | string[]) {
                    if (Array.isArray(a)) { rec.args.push(...a); } else { rec.args.push(a); }
                    return tool;
                },
                async execAsync(opts?: unknown) {
                    rec.execOptions.push(opts);
                    const stderr = stderrOf(rec.args);
                    if (!stderr) return nextExitCode;
                    listeners.stderr(stderr);
                    return 2;
                },
            };
            return tool;
        };
        t.getEndpointAuthorizationParameter = (id: string, name: string) => {
            if (id === 'SystemVssConnection' && name === 'AccessToken') { return 'agent-access-token'; }
            switch (name) {
                case 'tenantid': return 'tenant-123';
                case 'serviceprincipalid': return 'spn-abc';
                case 'serviceprincipalkey': return 'spn-secret-xyz';
                default: return undefined;
            }
        };
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
        if (originalOidcUri === undefined) {
            delete process.env['SYSTEM_OIDCREQUESTURI'];
        } else {
            process.env['SYSTEM_OIDCREQUESTURI'] = originalOidcUri;
        }
        // ARM_* env vars are set by setCommonVariables in the gate tests below.
        for (const v of ['ARM_TENANT_ID', 'ARM_USE_MSI', 'ARM_CLIENT_ID', 'ARM_SUBSCRIPTION_ID']) {
            delete process.env[v];
        }
        Object.assign(t, orig);
    });

    /* --- authorization-scheme branch argv + masking (real runAzLogin) --- */

    it('WIF branch: builds the federated-token argv and masks the token before use', async () => {
        process.env['SYSTEM_OIDCREQUESTURI'] = 'https://vstoken.dev.azure.com/oidc';
        globalThis.fetch = (async () =>
            new Response(JSON.stringify({ oidcToken: 'fed-oidc-token' }), { status: 200 })) as unknown as typeof globalThis.fetch;

        const handler = new TerraformCommandHandlerAzureRM();
        await (handler as any).runAzLogin('workloadidentityfederation', 'sc-1', '');

        assert.strictEqual(createdTools.length, 1, 'no subscription set → exactly one az invocation');
        assert.deepStrictEqual(createdTools[0].args, [
            'login', '--service-principal',
            '--username', 'spn-abc',
            '--tenant', 'tenant-123',
            '--allow-no-subscriptions',
            '--federated-token', 'fed-oidc-token',
        ]);
        // The federated token placed on argv must be registered as a secret so it
        // is masked in any log output.
        assert.ok(setSecretCalls.includes('fed-oidc-token'), 'the federated token on argv must be setSecret()-masked');
        // externalOutput is added by CommandExecutor.execWithTimeout for every
        // invocation (LoggingCommandFilterL0); silent is what keeps argv out of the log.
        assert.deepStrictEqual(createdTools[0].execOptions, [{ silent: true, ignoreReturnCode: true, externalOutput: { source: 'childProcess' } }], 'az login runs silent so argv is not echoed');
    });

    it('ServicePrincipal branch: builds the --password argv and masks the secret before use', async () => {
        const handler = new TerraformCommandHandlerAzureRM();
        await (handler as any).runAzLogin('serviceprincipal', 'sc-1', '');

        assert.strictEqual(createdTools.length, 1);
        assert.deepStrictEqual(createdTools[0].args, [
            'login', '--service-principal',
            '--username', 'spn-abc',
            '--password', 'spn-secret-xyz',
            '--tenant', 'tenant-123',
            '--allow-no-subscriptions',
        ]);
        assert.ok(setSecretCalls.includes('spn-secret-xyz'), 'the client secret on argv must be setSecret()-masked');
    });

    it('MSI branch: uses --identity with the user-assigned client id and carries no secret on argv', async () => {
        const handler = new TerraformCommandHandlerAzureRM();
        await (handler as any).runAzLogin('managedserviceidentity', 'sc-1', '');

        assert.strictEqual(createdTools.length, 1);
        assert.deepStrictEqual(createdTools[0].args, ['login', '--identity', '--client-id', 'spn-abc']);
        // MSI carries no secret in argv at all.
        assert.deepStrictEqual(setSecretCalls, [], 'the MSI branch places no credential on argv, so nothing to mask');
    });

    it('MSI branch: an Azure CLI before 2.69.0, which does not know --client-id, gets the id as --username (#1392)', async () => {
        stderrOf = args => (args.includes('--client-id') ? 'ERROR: unrecognized arguments: --client-id spn-abc' : '');
        await (new TerraformCommandHandlerAzureRM() as any).runAzLogin('managedserviceidentity', 'sc-1', '');
        assert.deepStrictEqual(createdTools.map(tool => tool.args), [
            ['login', '--identity', '--client-id', 'spn-abc'],
            ['login', '--identity', '--username', 'spn-abc'],
        ]);
    });

    it('MSI branch: any other failure is final, and its message says why (#1392)', async () => {
        stderrOf = () => 'ERROR: Failed to connect to MSI. Please make sure MSI is configured correctly.\n';
        await assert.rejects(
            (new TerraformCommandHandlerAzureRM() as any).runAzLogin('managedserviceidentity', 'sc-1', ''),
            { message: 'az login failed with exit code 2\nERROR: Failed to connect to MSI. Please make sure MSI is configured correctly.' },
        );
        assert.strictEqual(createdTools.length, 1);
    });

    it('MSI branch: a system-assigned identity has no id to pass', async () => {
        const parameter = t.getEndpointAuthorizationParameter;
        t.getEndpointAuthorizationParameter = (id: string, name: string) => (name === 'serviceprincipalid' ? undefined : parameter(id, name));
        await (new TerraformCommandHandlerAzureRM() as any).runAzLogin('managedserviceidentity', 'sc-1', '');
        assert.deepStrictEqual(createdTools.map(tool => tool.args), [['login', '--identity']]);
    });

    it('says why the subscription could not be selected (#1392)', async () => {
        stderrOf = args => (args[0] === 'account' ? "ERROR: The subscription of 'sub-999' doesn't exist in cloud 'AzureCloud'." : '');
        await assert.rejects(
            (new TerraformCommandHandlerAzureRM() as any).runAzLogin('managedserviceidentity', 'sc-1', 'sub-999'),
            /az account set failed with exit code 2\nERROR: The subscription of 'sub-999' doesn't exist/,
        );
    });

    it('sets the active subscription with a second az invocation when a subscription is provided', async () => {
        const handler = new TerraformCommandHandlerAzureRM();
        await (handler as any).runAzLogin('managedserviceidentity', 'sc-1', 'sub-999');

        assert.strictEqual(createdTools.length, 2, 'login + account set');
        assert.deepStrictEqual(createdTools[1].args, ['account', 'set', '--subscription', 'sub-999']);
    });

    /* --- the profile az keeps the login in (#1382) --- */

    describe('az profile', () => {
        let userProfile: string;
        let warnings: string[];
        const names = ['AZURE_CONFIG_DIR', 'AZURE_EXTENSION_DIR'];
        const before = names.map(name => process.env[name]);

        beforeEach(() => {
            userProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'az-user-profile-'));
            warnings = [];
            t.warning = (m: string) => { warnings.push(m); };
            process.env.AZURE_CONFIG_DIR = userProfile;
            delete process.env.AZURE_EXTENSION_DIR;
        });
        afterEach(() => {
            EnvironmentVariableHelper.clearTrackedVariables();
            names.forEach((name, i) => { if (before[i] === undefined) delete process.env[name]; else process.env[name] = before[i]; });
            fs.rmSync(userProfile, { recursive: true, force: true });
        });

        /** Logs in with an az that stores the secret the way the real one does. */
        async function login(): Promise<{ handler: TerraformCommandHandlerAzureRM; profile: string }> {
            const tool = t.tool;
            t.tool = (p: string) => {
                const runner = tool(p);
                const execAsync = runner.execAsync;
                runner.execAsync = async (options: unknown) => {
                    const profile = process.env.AZURE_CONFIG_DIR!;
                    fs.mkdirSync(path.join(profile, 'logs'), { recursive: true });
                    fs.writeFileSync(path.join(profile, 'service_principal_entries.json'), 'spn-secret-xyz');
                    fs.writeFileSync(path.join(profile, 'logs', 'az.log'), 'log');
                    return execAsync(options);
                };
                return runner;
            };
            const handler = new TerraformCommandHandlerAzureRM();
            await (handler as any).runAzLogin('serviceprincipal', 'sc-1', 'sub-999');
            return { handler, profile: process.env.AZURE_CONFIG_DIR! };
        }

        for (const [when, cleanup] of [['a normal step', 'cleanupTempFiles'], ['a cancellation', 'emergencyCleanupTempFiles']] as const) {
            it(`the login goes to a directory of the step's own, deleted after ${when}`, async () => {
                const { handler, profile } = await login();
                assert.notStrictEqual(profile, userProfile);
                assert.strictEqual(createdTools.length, 2, 'login and account set use the same profile');
                assert.ok(fs.existsSync(path.join(profile, 'service_principal_entries.json')));
                if (process.platform !== 'win32') assert.strictEqual(fs.statSync(profile).mode & 0o777, 0o700);
                assert.deepStrictEqual(fs.readdirSync(userProfile), [], "the agent user's own profile must stay as it was");
                assert.ok(warnings.some(w => /AZURE_CONFIG_DIR/.test(w)), 'who set AZURE_CONFIG_DIR must learn that this step does not use it');
                handler[cleanup]();
                assert.strictEqual(fs.existsSync(profile), false);
            });
        }

        it("keeps the agent user's settings, clouds and extensions, but not their login", async () => {
            fs.writeFileSync(path.join(userProfile, 'config'), '[cloud]\nname = AzureUSGovernment\n');
            fs.writeFileSync(path.join(userProfile, 'clouds.config'), '[Private]\n');
            fs.writeFileSync(path.join(userProfile, 'msal_token_cache.json'), 'token of somebody else');
            fs.mkdirSync(path.join(userProfile, 'cliextensions'));
            const { handler, profile } = await login();
            assert.strictEqual(fs.readFileSync(path.join(profile, 'config'), 'utf8'), '[cloud]\nname = AzureUSGovernment\n');
            assert.strictEqual(fs.readFileSync(path.join(profile, 'clouds.config'), 'utf8'), '[Private]\n');
            assert.strictEqual(fs.existsSync(path.join(profile, 'msal_token_cache.json')), false);
            assert.strictEqual(process.env.AZURE_EXTENSION_DIR, path.join(userProfile, 'cliextensions'));
            handler.cleanupTempFiles();
            assert.deepStrictEqual(fs.readdirSync(userProfile).sort(), ['cliextensions', 'clouds.config', 'config', 'msal_token_cache.json']);
        });

        it('keeps an extension directory that the agent sets, and needs none', async () => {
            process.env.AZURE_EXTENSION_DIR = '/opt/az/azcliextensions';
            fs.mkdirSync(path.join(userProfile, 'cliextensions'));
            (await login()).handler.cleanupTempFiles();
            assert.strictEqual(process.env.AZURE_EXTENSION_DIR, '/opt/az/azcliextensions');

            delete process.env.AZURE_EXTENSION_DIR;
            process.env.AZURE_CONFIG_DIR = path.join(userProfile, 'missing');
            (await login()).handler.cleanupTempFiles();
            assert.strictEqual(process.env.AZURE_EXTENSION_DIR, undefined);
        });
    });

    it('throws when az login exits non-zero', async () => {
        nextExitCode = 1;
        const handler = new TerraformCommandHandlerAzureRM();
        await assert.rejects(
            (handler as any).runAzLogin('managedserviceidentity', 'sc-1', ''),
            /az login failed with exit code 1/,
        );
    });

    it('throws an actionable error when the az CLI is not installed', async () => {
        t.which = () => { throw new Error('not found'); };
        const handler = new TerraformCommandHandlerAzureRM();
        await assert.rejects(
            (handler as any).runAzLogin('managedserviceidentity', 'sc-1', ''),
            /az CLI not found/,
        );
        assert.strictEqual(createdTools.length, 0, 'must not attempt any az invocation when the CLI is missing');
    });

    /* --- default-off gate in handleProvider --- */

    // A faithful stand-in for task-lib's getBoolInput: an input absent from the
    // map yields false, exactly as the real getBoolInput returns false for an
    // omitted input. (The real getBoolInput cannot be used directly here — it
    // snapshots inputs at module load, so a value set at test time is ignored.)
    function installBoolInputStub(present: Record<string, boolean>): [string, boolean][] {
        const calls: [string, boolean][] = [];
        t.getBoolInput = (name: string, required?: boolean) => {
            calls.push([name, required as boolean]);
            return name in present ? present[name] : false;
        };
        return calls;
    }

    function installHandleProviderStubs(): void {
        t.getInput = (name: string) => (name === 'environmentServiceNameAzureRM' ? 'sc-1' : undefined);
        t.getEndpointAuthorizationScheme = () => 'managedserviceidentity';
        t.getEndpointDataParameter = () => undefined;
    }

    it('does not invoke az login when runAzLogin is omitted (default false)', async () => {
        installHandleProviderStubs();
        const boolCalls = installBoolInputStub({}); // runAzLogin absent → default false

        const handler = new TerraformCommandHandlerAzureRM();
        let runAzLoginCalls = 0;
        (handler as any).runAzLogin = async () => { runAzLoginCalls++; };

        await handler.handleProvider({} as TerraformAuthorizationCommandInitializer);

        assert.strictEqual(runAzLoginCalls, 0, 'az login must not run when the input is omitted');
        assert.ok(
            boolCalls.some(([name, required]) => name === 'runAzLogin' && required === false),
            'the gate must read getBoolInput("runAzLogin", false) so an omitted input defaults to off',
        );
    });

    it('invokes az login when runAzLogin is explicitly enabled', async () => {
        installHandleProviderStubs();
        installBoolInputStub({ runAzLogin: true });

        const handler = new TerraformCommandHandlerAzureRM();
        const runAzLoginArgs: unknown[][] = [];
        (handler as any).runAzLogin = async (...args: unknown[]) => { runAzLoginArgs.push(args); };

        await handler.handleProvider({} as TerraformAuthorizationCommandInitializer);

        assert.strictEqual(runAzLoginArgs.length, 1, 'az login must run once when the input is true');
        assert.strictEqual(runAzLoginArgs[0][0], 'managedserviceidentity', 'passes the resolved auth scheme through');
    });

    /* --- always-on timeout wiring (#822) --- */

    it('bounds az login with an always-on timeout, independent of commandTimeoutMinutes', async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- prototype-patch a collaborator method
        const proto = CommandExecutor.prototype as any;
        const original = proto.execWithTimeout;
        const calls: unknown[][] = [];
        proto.execWithTimeout = function (this: CommandExecutor, ...args: unknown[]) {
            calls.push(args);
            return original.apply(this, args);
        };
        try {
            const handler = new TerraformCommandHandlerAzureRM();
            await (handler as any).runAzLogin('managedserviceidentity', 'sc-1', '');
        } finally {
            proto.execWithTimeout = original;
        }

        assert.strictEqual(calls.length, 1, 'az login must invoke execWithTimeout exactly once');
        assert.strictEqual(calls[0][2], AZ_LOGIN_TIMEOUT_MS, 'az login must pass the always-on explicit timeout, not commandTimeoutMinutes');
        assert.strictEqual(calls[0][3], 'TerraformAzLoginTimedOut', 'az login must pass the TerraformAzLoginTimedOut loc message');
    });

    it('bounds az account set with the same always-on timeout when a subscription is provided', async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- prototype-patch a collaborator method
        const proto = CommandExecutor.prototype as any;
        const original = proto.execWithTimeout;
        const calls: unknown[][] = [];
        proto.execWithTimeout = function (this: CommandExecutor, ...args: unknown[]) {
            calls.push(args);
            return original.apply(this, args);
        };
        try {
            const handler = new TerraformCommandHandlerAzureRM();
            await (handler as any).runAzLogin('managedserviceidentity', 'sc-1', 'sub-999');
        } finally {
            proto.execWithTimeout = original;
        }

        assert.strictEqual(calls.length, 2, 'login + account set, each individually bounded');
        assert.strictEqual(calls[1][2], AZ_LOGIN_TIMEOUT_MS, 'account set must pass the same always-on explicit timeout');
        assert.strictEqual(calls[1][3], 'TerraformAzLoginTimedOut', 'account set must pass the TerraformAzLoginTimedOut loc message');
    });
});
