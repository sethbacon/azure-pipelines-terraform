import * as assert from 'assert';
import tasks = require('azure-pipelines-task-lib/task');
import * as ado from '@4cloudguru/pipeline-task-ado';
import { TerraformCommandHandlerAzureRM } from '../src/azure-terraform-command-handler';

/* eslint-disable @typescript-eslint/no-explicit-any -- replaces members of the shared task-lib and handler objects */

/**
 * The argument list terraform is started with. The mock-run scenarios cannot check it:
 * they compare the joined command line, where the one argument `state list`, which
 * terraform rejects with exit code 127, looks the same as the two it needs.
 */
describe('sub-commands reach terraform as separate arguments', () => {
    const t = tasks as any;
    const original = { ...t };
    const originalReadUrlInput = (ado as any).readUrlInput;
    let inputs: Record<string, string>;

    beforeEach(() => {
        Object.assign(t, {
            getInput: (name: string) => inputs[name],
            getBoolInput: () => false,
            getVariable: () => undefined,
            which: () => process.execPath, // any program that exists; it is never started
            debug: () => undefined,
            warning: () => undefined,
            setSecret: () => undefined,
        });
        (ado as any).readUrlInput = (name: string) => inputs[name];
    });
    afterEach(() => {
        Object.assign(t, original);
        (ado as any).readUrlInput = originalReadUrlInput;
    });

    const CASES: Array<[string, Record<string, string>, string[]]> = [
        ['state', { stateSubCommand: 'list' }, ['state', 'list']],
        ['state', { stateSubCommand: 'show', stateAddress: 'a.b["two words"]' }, ['state', 'show', 'a.b["two words"]']],
        ['state', { stateSubCommand: 'mv', commandOptions: '-dry-run a.b a.c' }, ['state', 'mv', '-dry-run', 'a.b', 'a.c']],
        ['workspace', { workspaceSubCommand: 'show' }, ['workspace', 'show']],
        ['workspace', { workspaceSubCommand: 'select', workspaceName: 'two words' }, ['workspace', 'select', 'two words']],
        ['custom', { customCommand: 'providers lock -platform=linux_amd64' }, ['providers', 'lock', '-platform=linux_amd64']],
        ['custom', { customCommand: 'graph', commandOptions: '-type=plan' }, ['graph', '-type=plan']],
    ];
    for (const [command, given, expected] of CASES) {
        it(`${command}: ${Object.values(given).join(' ')}`, async () => {
            inputs = { provider: 'azurerm', workingDirectory: 'dir', outputTo: 'console', ...given };
            const handler = new TerraformCommandHandlerAzureRM() as any;
            handler.handleProvider = async () => undefined;
            let actual: string[] | undefined;
            handler.commandExecutor.execWithTimeout = async (tool: { args: string[] }) => { actual = tool.args; return 0; };
            await handler[command]();
            assert.deepStrictEqual(actual, expected);
        });
    }
});
