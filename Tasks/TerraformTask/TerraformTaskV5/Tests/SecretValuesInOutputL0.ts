import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as internal from 'azure-pipelines-task-lib/internal';
import tasks = require('azure-pipelines-task-lib/task');
import * as ado from '@4cloudguru/pipeline-task-ado';
import { TerraformCommandHandlerAzureRM } from '../src/azure-terraform-command-handler';
import { TerraformCommandHandlerOCI } from '../src/oci-terraform-command-handler';
import { knownSecretValues } from '../src/known-secrets';

/* eslint-disable @typescript-eslint/no-explicit-any -- replaces members of the shared task-lib and handler objects */

/**
 * Secret values in what a step leaves behind: summaries and attachments (#1105, #1378),
 * the pulled state (#1376) and saved plan files (#1379). Runs the real commands of the
 * handlers; only terraform is a stand-in, which answers with the documents given here.
 */
describe('secret values in what a step leaves behind', function () {
    const t = tasks as any;
    const original = { ...t };
    const originalAdo = { readUrlInput: (ado as any).readUrlInput, tightenFilePermissions: (ado as any).tightenFilePermissions };
    let dir: string;
    let inputs: Record<string, string>;
    let output: string[];
    let variables: Record<string, string>;
    let attachments: Record<string, string>;
    let added: string[];

    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'secret-output-'));
        fs.mkdirSync(path.join(dir, 'temp'));
        fs.mkdirSync(path.join(dir, 'infra'));
        inputs = { workingDirectory: path.join(dir, 'infra') };
        output = [];
        variables = {};
        attachments = {};
        added = [];
        const say = (message: string) => { output.push(message); };
        Object.assign(t, {
            getInput: (name: string) => inputs[name],
            getBoolInput: (name: string) => inputs[name] === 'true',
            getVariable: (name: string) => (name === 'Agent.TempDirectory' ? path.join(dir, 'temp') : undefined),
            setVariable: (name: string, value: string) => { variables[name] = value; },
            setSecret: () => undefined,
            loc: (key: string, ...args: unknown[]) => [key, ...args].join(' '),
            debug: say,
            warning: say,
            addAttachment: (type: string, _name: string, file: string) => { attachments[type] = fs.readFileSync(file, 'utf8'); },
        });
        (ado as any).readUrlInput = (name: string) => inputs[name];
    });

    afterEach(() => {
        Object.assign(t, original);
        Object.assign(ado, originalAdo);
        for (const name of added) delete internal._knownVariableMap[internal._getVariableKey(name)];
        ado.EnvironmentVariableHelper.clearTrackedVariables();
        fs.rmSync(dir, { recursive: true, force: true });
    });

    function addVariable(name: string, value: string, secret = true): void {
        const key = internal._getVariableKey(name);
        internal._knownVariableMap[key] = { name, secret } as any;
        if (secret) internal._vault.storeSecret('SECRET_' + key, value);
        added.push(name);
    }

    type Answer = { code?: number; stdout?: string; stderr?: string; run?: (args: string[]) => void };

    /** A handler whose terraform answers by the first words of its command line. */
    function handlerWith(answers: Record<string, Answer>, Handler: new () => any = TerraformCommandHandlerAzureRM): any {
        const handler = new Handler();
        inputs.provider = Handler === TerraformCommandHandlerOCI ? 'oci' : 'azurerm';
        handler.handleProvider = async () => undefined;
        handler.warnIfMultipleProviders = async () => undefined;
        handler.terraformToolHandler = {
            createToolRunner: (command: { name: string; additionalArgs?: string }) => {
                const args = [command.name, ...(command.additionalArgs ? [command.additionalArgs] : [])];
                return { args, arg: (a: string | string[]) => { args.push(...[a].flat()); }, line: (a: string) => { args.push(a); } };
            },
        };
        const run = (tool: { args: string[] }) => {
            const line = tool.args.join(' ');
            const match = Object.keys(answers).find(key => line.startsWith(key));
            assert.ok(match, `unexpected command: terraform ${line}`);
            answers[match].run?.(tool.args);
            return { code: 0, stdout: '', stderr: '', ...answers[match] };
        };
        handler.commandExecutor.execWithStdoutCapture = async (tool: any, _options: unknown, _limit: unknown, onLine?: (line: string) => void) => {
            const answer = run(tool);
            answer.stdout.split('\n').forEach((line: string) => onLine?.(line));
            return answer;
        };
        handler.commandExecutor.execWithTimeout = async (tool: any) => {
            const answer = run(tool);
            output.push(answer.stdout);
            return answer.code;
        };
        return handler;
    }

    const planDocument = (value: string) => JSON.stringify({
        terraform_version: '1.17.2',
        resource_changes: [{
            address: `null_resource.a["${value}"]`, type: 'null_resource', name: 'a', provider_name: 'p',
            change: { actions: ['create'], before: null, after: { triggers: { [value]: 'x', url: `https://u:${value}@h/` } }, after_unknown: {}, before_sensitive: false, after_sensitive: {} },
        }],
        output_changes: { o: { actions: ['create'], before: null, after: value, after_unknown: false, before_sensitive: false, after_sensitive: false } },
    });

    describe('known secrets', () => {
        it('are the registered values and the secret variables, not the public ones', () => {
            ado.EnvironmentVariableHelper.registerSecret('registered-value');
            addVariable('db.password', 'variable-value');
            addVariable('region', 'eastus-public', false);
            const known = knownSecretValues();
            assert.ok(known.includes('registered-value') && known.includes('variable-value'));
            assert.ok(!known.some(value => value.includes('eastus')));
            assert.ok(!output.join('\n').includes('variable-value'), 'reading them must not print them');
        });

        it('include each line of a value and the way terraform prints it', () => {
            addVariable('key', 'first "line"\nsecond line');
            const known = knownSecretValues();
            for (const spelling of ['first "line"\nsecond line', 'first "line"', 'second line', 'first \\"line\\"\\nsecond line']) assert.ok(known.includes(spelling), spelling);
        });
    });

    for (const [source, provide] of [
        ['a secret pipeline variable', () => addVariable('dbPassword', 'unmarked-pw')],
        ['the secure var file', () => ado.EnvironmentVariableHelper.registerSecret('unmarked-pw')],
    ] as const) {
        describe(`an unmarked value from ${source} is not in`, () => {
            beforeEach(provide);

            it('the raw plan attachment', async () => {
                inputs.publishPlanResults = 'p';
                await handlerWith({ plan: { stdout: '+ password = "unmarked-pw"\n' } }).plan();
                assert.strictEqual(attachments['terraform-plan-results'], '+ password = "(redacted)"\n');
            });

            it('the plan summary', async () => {
                inputs.publishPlanSummary = 'p';
                await handlerWith({ plan: { code: 2 }, 'show -json': { stdout: planDocument('unmarked-pw') } }).plan();
                const digest = JSON.parse(attachments['terraform-plan-summary']);
                assert.ok(!attachments['terraform-plan-summary'].includes('unmarked-pw'));
                assert.strictEqual(digest.resources[0].address, 'null_resource.a["(redacted)"]');
                assert.deepStrictEqual(digest.outputChanges, [{ name: 'o', action: 'create', value: { kind: 'sensitive' } }]);
            });

            it('the state summary', async () => {
                Object.assign(inputs, { publishStateResults: 's', outputTo: 'console', outputFormat: 'default' });
                const state = { terraform_version: '1.17.2', values: { outputs: { o: { value: 'unmarked-pw', sensitive: false } }, root_module: { resources: [{ address: 'a.b', mode: 'managed', type: 'a', name: 'b', values: { password: 'unmarked-pw' }, sensitive_values: {} }] } } };
                await handlerWith({ 'show -json': { stdout: JSON.stringify(state) }, show: {} }).show();
                const digest = JSON.parse(attachments['terraform-state-summary']);
                assert.deepStrictEqual(digest.resources[0].attributes, [{ name: 'password', value: { kind: 'sensitive' } }]);
                assert.deepStrictEqual(digest.outputs, [{ name: 'o', value: { kind: 'sensitive' } }]);
            });

            it('the apply summary', async () => {
                inputs.publishApplyResults = 'a';
                const events = [{ type: 'version', terraform: '1.17.2' }, { type: 'outputs', outputs: { o: { value: 'unmarked-pw', sensitive: false } } }];
                await handlerWith({ apply: { stdout: events.map(event => JSON.stringify(event)).join('\n') } }).apply();
                assert.deepStrictEqual(JSON.parse(attachments['terraform-apply-summary']).outputs.map((o: any) => o.value), [{ kind: 'sensitive' }]);
            });
        });
    }

    describe('state pull', () => {
        const STATE = '{"version":4,"serial":1,"lineage":"l","outputs":{"password":{"value":"in-the-state","sensitive":true}},"resources":[]}\n';
        beforeEach(() => { inputs.stateSubCommand = 'pull'; });

        it('writes the state to an owner-only file for later steps, and nothing of it to the log', async () => {
            const handler = handlerWith({ 'state pull': { stdout: STATE, stderr: 'a notice' } });
            assert.strictEqual(await handler.state(), 0);
            const file = variables.stateFilePath;
            assert.strictEqual(path.dirname(file), path.join(dir, 'temp'));
            assert.strictEqual(fs.readFileSync(file, 'utf8'), STATE);
            if (process.platform !== 'win32') assert.strictEqual(fs.statSync(file).mode & 0o777, 0o600);
            assert.ok(!output.join('\n').includes('in-the-state'));
            assert.ok(output.includes('a notice'));
            assert.ok(output.some(line => /1 sensitive output\(s\): password/.test(line)), output.join('\n'));

            handler.cleanupTempFiles();
            assert.ok(fs.existsSync(file), 'a later step reads it');
        });

        it('fails with failOnSensitiveOutputs, and then deletes the file', async () => {
            inputs.failOnSensitiveOutputs = 'true';
            const handler = handlerWith({ 'state pull': { stdout: STATE } });
            await assert.rejects(handler.state(), /ShowSensitiveOutputsStrictFailure .* 1 password/);
            handler.cleanupTempFiles();
            assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'temp')), []);
        });

        it('removes the file when the step is cancelled', async () => {
            const handler = handlerWith({ 'state pull': { stdout: STATE } });
            await handler.state();
            handler.emergencyCleanupTempFiles();
            assert.strictEqual(fs.existsSync(variables.stateFilePath), false);
        });

        it('fails with the reason that terraform gives, and leaves no file', async () => {
            await assert.rejects(handlerWith({ 'state pull': { code: 1, stdout: STATE, stderr: 'no access to the backend' } }).state(), /TerraformStatePullFailed 1[^]*no access to the backend/);
            assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'temp')), []);
        });

        it('prints it only when the step asks for that, with a warning', async () => {
            inputs.statePullToConsole = 'true';
            await handlerWith({ 'state pull': { stdout: STATE } }).state();
            assert.deepStrictEqual(output.slice(-2), ['StatePulledToConsole', STATE]);
            assert.strictEqual(variables.stateFilePath, undefined);
        });

        it('leaves the other sub-commands as they were', async () => {
            inputs.stateSubCommand = 'list';
            await handlerWith({ 'state list': { stdout: 'a.b' } }).state();
            assert.strictEqual(output[output.length - 1], 'a.b');
            assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'temp')), []);
        });
    });

    describe('saved plan files', () => {
        const mode = (file: string) => fs.statSync(file).mode & 0o777;
        const writePlan = (file: string) => { fs.writeFileSync(file, 'plan'); fs.chmodSync(file, 0o644); };
        const ownerOnly = process.platform === 'win32' ? undefined : 0o600;
        const check = (file: string) => { if (ownerOnly) assert.strictEqual(mode(file), ownerOnly); };

        for (const [name, Handler] of [['azurerm', TerraformCommandHandlerAzureRM], ['oci', TerraformCommandHandlerOCI]] as const) {
            it(`${name}: the user's own file, given relative to the working directory, is restricted and kept`, async () => {
                inputs.commandOptions = '-out=tfplan';
                const file = path.join(dir, 'infra', 'tfplan');
                const handler = handlerWith({ plan: { code: 2, run: () => writePlan(file) } }, Handler);
                await handler.plan();
                check(file);
                assert.ok(!output.some(line => line.startsWith('PlanFile')), output.join('\n'));
                handler.cleanupTempFiles();
                assert.ok(fs.existsSync(file));
            });
        }

        it('custom: the same holds for a plan made there', async () => {
            Object.assign(inputs, { customCommand: 'plan', commandOptions: '-out=tfplan', outputTo: 'console' });
            const file = path.join(dir, 'infra', 'tfplan');
            await handlerWith({ plan: { run: () => writePlan(file) } }).custom();
            check(file);
        });

        for (const command of ['plan', 'destroy']) {
            for (const cleanup of ['cleanupTempFiles', 'emergencyCleanupTempFiles']) {
                it(`${command}: the task's own file is restricted, and ${cleanup} removes it`, async () => {
                    inputs.publishPlanSummary = 'p';
                    let file = '';
                    const handler = handlerWith({
                        plan: { code: 2, run: args => { file = args.find(a => a.startsWith('-out='))!.slice(5); writePlan(file); } },
                        'show -json': { stdout: planDocument('x'), run: () => check(file) },
                        destroy: { run: () => check(file) },
                    });
                    await handler[command]();
                    assert.ok(fs.existsSync(file));
                    handler[cleanup]();
                    assert.strictEqual(fs.existsSync(file), false);
                });
            }
        }

        it('a file that is not where the command line says is reported after a success only', async () => {
            inputs.commandOptions = '-out=tfplan';
            await handlerWith({ plan: {} }).plan();
            assert.deepStrictEqual(output.filter(line => line.startsWith('PlanFile')), [`PlanFileNotFound ${path.join(dir, 'infra', 'tfplan')}`]);
            output = [];
            await assert.rejects(handlerWith({ plan: { code: 1 } }).plan());
            assert.ok(!output.some(line => line.startsWith('PlanFile')));
        });

        for (const [name, Handler, code, fails] of [
            ['azurerm after a success', TerraformCommandHandlerAzureRM, 0, false],
            ['oci after a success', TerraformCommandHandlerOCI, 0, true],
            ['oci after a failure', TerraformCommandHandlerOCI, 1, false],
        ] as const) {
            it(`a file that cannot be restricted ${fails ? 'fails the step' : 'causes a warning'}: ${name}`, async () => {
                inputs.commandOptions = '-out=tfplan';
                (ado as any).tightenFilePermissions = () => { throw new Error('read-only file system'); };
                const plan = handlerWith({ plan: { code, run: () => writePlan(path.join(dir, 'infra', 'tfplan')) } }, Handler).plan();
                const message = await plan.then(() => '', (error: Error) => error.message);
                assert.strictEqual(/read-only/.test(message), fails, message);
                assert.strictEqual(output.some(line => /^PlanFileNotRestricted .*read-only/.test(line)), !fails);
            });
        }
    });
});
