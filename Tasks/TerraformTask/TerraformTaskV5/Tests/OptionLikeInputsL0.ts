import * as assert from 'assert';
import tasks = require('azure-pipelines-task-lib/task');
import { BaseTerraformCommandHandler } from '../src/base-terraform-command-handler';

/**
 * Each of these inputs becomes one argument, so it cannot add a second one, but a value
 * that starts with '-' was read by terraform as an option (#1395).
 */
class TestHandler extends BaseTerraformCommandHandler {
    readonly args: string[] = [];
    async handleBackend(): Promise<void> { /* no-op */ }
    async handleProvider(): Promise<void> { /* no-op */ }
    async configureBackendCredentials(): Promise<void> { /* no-op */ }

    constructor() {
        super();
        const runner = {
            arg: (value: string) => { this.args.push(value); return runner; },
            line: () => runner,
        };
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the tool itself is not under test
        const self = this as any;
        self.terraformToolHandler = { createToolRunner: () => runner };
        self.commandExecutor = { execWithTimeout: async () => 0 };
    }
}

describe('Inputs that terraform could read as options (#1395)', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch the shared task-lib module
    const t = tasks as any;
    const original = { getInput: t.getInput, warning: t.warning, debug: t.debug, getBoolInput: t.getBoolInput };
    let inputs: Record<string, string>;

    beforeEach(() => {
        t.getInput = (name: string) => inputs[name];
        t.getBoolInput = (name: string) => inputs[name] === 'true';
        t.warning = () => { /* silence */ };
        t.debug = () => { /* silence */ };
    });
    afterEach(() => { Object.assign(t, original); });

    type Command = 'workspace' | 'state' | 'import' | 'forceUnlock';
    async function run(command: Command, values: Record<string, string>): Promise<string[]> {
        inputs = { provider: 'aws', workingDirectory: '.', ...values };
        const handler = new TestHandler();
        await handler[command]();
        return handler.args;
    }

    const refused: Array<[Command, Record<string, string>, RegExp]> = [
        ...['select', 'new', 'delete'].map((sub): [Command, Record<string, string>, RegExp] =>
            ['workspace', { workspaceSubCommand: sub, workspaceName: '-force' }, /Invalid workspaceName '-force'/]),
        ...['list', 'show', 'mv', 'rm', 'replace-provider', 'push'].map((sub): [Command, Record<string, string>, RegExp] =>
            ['state', { stateSubCommand: sub, stateAddress: '-lock=false' }, /Invalid stateAddress '-lock=false'/]),
        ['state', { stateSubCommand: 'pull', stateAddress: '-force', statePullToConsole: 'true' }, /Invalid stateAddress '-force'/],
        ['import', { importAddress: '-config=/other', importId: 'i-1' }, /Invalid importAddress '-config=\/other'/],
        ['forceUnlock', { lockId: '-force' }, /Invalid lockId '-force'/],
    ];
    for (const [command, values, error] of refused) {
        it(`refuses ${command} ${Object.values(values).slice(0, 2).join(' ')}`, async () => {
            await assert.rejects(run(command, values), error);
        });
    }

    const accepted: Array<[Command, Record<string, string>, string]> = [
        ['workspace', { workspaceSubCommand: 'select', workspaceName: 'feature-a_b.1' }, 'feature-a_b.1'],
        ['state', { stateSubCommand: 'show', stateAddress: 'module.net["a b"].aws_subnet.x[0]' }, 'module.net["a b"].aws_subnet.x[0]'],
        ['state', { stateSubCommand: 'rm', stateAddress: 'aws_subnet.x["a]b"]' }, 'aws_subnet.x["a]b"]'],
        ['state', { stateSubCommand: 'replace-provider', stateAddress: 'registry.example.com/acme/aws' }, 'registry.example.com/acme/aws'],
        ['state', { stateSubCommand: 'push', stateAddress: './errored.tfstate' }, './errored.tfstate'],
        // Terraform 1.17.2 takes everything after the address as it is.
        ['import', { importAddress: 'aws_instance.a', importId: '-an id' }, '-an id'],
        ['forceUnlock', { lockId: '9db590f1-b6fe-c5f2-2678-8804f089deba' }, '9db590f1-b6fe-c5f2-2678-8804f089deba'],
    ];
    for (const [command, values, argument] of accepted) {
        it(`passes on ${command} ${argument}`, async () => {
            assert.strictEqual((await run(command, values)).pop(), argument);
        });
    }
});
