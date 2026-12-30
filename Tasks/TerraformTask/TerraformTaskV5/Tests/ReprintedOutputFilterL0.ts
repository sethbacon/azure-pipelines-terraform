import * as assert from 'assert';
import { EventEmitter } from 'events';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import tasks = require('azure-pipelines-task-lib/task');
import ado = require('@4cloudguru/pipeline-task-ado');
import { TerraformCommandHandlerHCP } from '../src/hcp-terraform-command-handler';
import { neutralizeLoggingCommands } from '../src/logging-commands';

/**
 * CLASS TEST -- logging commands in terraform output that the task prints itself.
 *
 * Some commands capture terraform's output and print it instead of letting
 * ToolRunner stream it: `show` to the console, `plan` with publishPlanResults,
 * `apply` with publishApplyResults, and plan/apply/destroy with
 * publishPolicyResults. Every one of them runs here through the real handler and
 * the real CommandExecutor; only the terraform process is a stand-in. The last
 * test keeps a new print from bypassing the filter.
 */

/** Text as terraform relays it, with a marker in every position the agent accepts. */
const HOSTILE = [
    '##vso[task.setvariable variable=a]at-the-start',
    '  ##vso[task.setvariable variable=b]after-spaces',
    'null_resource.a (local-exec): ##vso[task.setvariable variable=c]after-an-address',
    'x ##vso[task.debug]first ##vso[task.complete result=Failed;]second-on-the-line',
    '###vso[task.setvariable variable=d]after-another-hash',
    'null_resource.a: ##[error]formatting-marker',
];
const VISIBLE = ['at-the-start', 'after-spaces', 'after-an-address', 'second-on-the-line', 'after-another-hash', 'formatting-marker'];
const MARKER = /##(vso)?\[/i;

const events = (messages: string[]) => messages.map((m) => JSON.stringify({ '@level': 'info', '@message': m, type: 'provision_progress' })).join('\n');

describe('logging commands in terraform output the task prints itself (class test)', function () {
    this.timeout(10000);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch the shared task-lib module
    const t = tasks as any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch the shared ado module
    const a = ado as any;
    const taskOrig = {
        getInput: t.getInput, getBoolInput: t.getBoolInput, getVariable: t.getVariable, setVariable: t.setVariable, which: t.which,
        tool: t.tool, loc: t.loc, warning: t.warning, debug: t.debug, command: t.command, addAttachment: t.addAttachment,
    };
    const adoOrig = { readUrlInput: a.readUrlInput, readSecretInput: a.readSecretInput };

    let root: string;
    let inputs: Record<string, string | undefined>;
    let stdout: string;
    let warnings: string[];

    beforeEach(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), 'reprinted-output-'));
        fs.mkdirSync(path.join(root, '.terraform'));
        fs.writeFileSync(path.join(root, '.terraform', 'terraform.tfstate'), JSON.stringify({ backend: { type: 'cloud', config: {} } }));
        inputs = { provider: 'azurerm', environmentServiceNameAzureRM: 'AzureRM', workingDirectory: root };
        warnings = [];
        t.getInput = (name: string) => inputs[name];
        t.getBoolInput = (name: string) => inputs[name] === 'true';
        t.getVariable = (name: string) => (name === 'Agent.TempDirectory' ? root : undefined);
        t.which = (tool: string) => (tool === 'terraform' ? 'terraform' : '');
        t.loc = (key: string, ...args: unknown[]) => `${key} ${args.join(' ')}`.trim();
        t.warning = (message: string) => { warnings.push(message); };
        for (const silenced of ['setVariable', 'debug', 'command', 'addAttachment']) t[silenced] = () => { /* not under test */ };
        t.tool = () => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- minimal fake ToolRunner
            const runner: any = new EventEmitter();
            runner.arg = () => runner;
            runner.line = () => runner;
            runner.execAsync = async () => { runner.emit('stdout', stdout); return 0; };
            return runner;
        };
        a.readUrlInput = (name: string) => inputs[name];
        a.readSecretInput = (name: string) => inputs[name];
    });

    afterEach(() => {
        Object.assign(t, taskOrig);
        Object.assign(a, adoOrig);
        fs.rmSync(root, { recursive: true, force: true });
    });

    async function printed(command: string): Promise<string[]> {
        const handler = new TerraformCommandHandlerHCP();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- instance-level stub
        (handler as any).warnIfMultipleProviders = async () => { /* would run `terraform providers` */ };
        const lines: string[] = [];
        const original = console.log;
        console.log = (...args: unknown[]) => { lines.push(args.join(' ')); };
        try {
            await handler.executeCommand(command);
        } finally {
            console.log = original;
        }
        return lines;
    }

    const PATHS: Array<{ name: string; command: string; inputs: Record<string, string>; stdout: () => string }> = [
        { name: 'show to the console', command: 'show', inputs: { outputTo: 'console', outputFormat: 'default' }, stdout: () => HOSTILE.join('\n') },
        {
            name: 'show to the console as JSON', command: 'show', inputs: { outputTo: 'console', outputFormat: 'json' },
            stdout: () => JSON.stringify({ planned_values: { outputs: { o: { sensitive: false, value: HOSTILE.join(' | ') } } } }),
        },
        { name: 'plan with publishPlanResults', command: 'plan', inputs: { publishPlanResults: 'my-plan' }, stdout: () => HOSTILE.join('\n') },
        { name: 'apply with publishApplyResults', command: 'apply', inputs: { publishApplyResults: 'my-apply' }, stdout: () => events(HOSTILE) },
        ...['plan', 'apply', 'destroy'].map((command) => ({
            name: `${command} with publishPolicyResults`, command, inputs: { policyPaths: 'policies', publishPolicyResults: 'true' }, stdout: () => events(HOSTILE),
        })),
    ];

    for (const row of PATHS) {
        describe(row.name, () => {
            beforeEach(() => {
                Object.assign(inputs, row.inputs);
                stdout = row.stdout();
                process.env.TF_POLICY_PLUGIN = __filename;
            });
            afterEach(() => { delete process.env.TF_POLICY_PLUGIN; });

            it('breaks every marker and keeps the text readable', async () => {
                const lines = await printed(row.command);
                assert.deepStrictEqual(lines.filter((l) => MARKER.test(l)), []);
                for (const text of VISIBLE) assert.ok(lines.some((l) => l.includes(text)), `'${text}' is missing from:\n${lines.join('\n')}`);
            });

            it('prints the text unchanged with allowTerraformLoggingCommands', async () => {
                inputs.allowTerraformLoggingCommands = 'true';
                const text = (await printed(row.command)).join('\n');
                for (const line of HOSTILE) assert.ok(text.includes(line), `'${line}' is missing from:\n${text}`);
            });
        });
    }

    it('breaks a marker after a line separator inside one message', async () => {
        Object.assign(inputs, { publishApplyResults: 'my-apply' });
        stdout = events(['one\n##vso[task.debug]x', 'two\u2028##vso[task.debug]x', 'three\r##vso[task.debug]x']);
        const lines = await printed('apply');
        assert.deepStrictEqual(lines, ['one', '# #vso[task.debug]x', 'two', '# #vso[task.debug]x', 'three', '# #vso[task.debug]x']);
    });

    it('leaves text without a marker alone', () => {
        for (const text of ['## a heading', 'a ## b', '# #vso[x]', 'vso[x]', '#[x]', '']) {
            assert.strictEqual(neutralizeLoggingCommands(text), text);
        }
    });

    it('no source file prints other text to the console', () => {
        const src = path.join(__dirname, '..', 'src');
        const files = (fs.readdirSync(src, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts'));
        assert.ok(files.length > 20, `expected to read the task's sources, found ${files.length}`);
        const prints: string[] = [];
        for (const file of files) {
            fs.readFileSync(path.join(src, file), 'utf8').split('\n').forEach((line) => {
                if (/^\s*(\/?\*|\/\/)/.test(line)) return;
                if (/\bconsole\.\w+\(|\bprocess\.(stdout|stderr)\.write\(/.test(line)) prints.push(`${file}: ${line.trim()}`);
            });
        }
        // `loc` texts of the task's own (a text without arguments cannot carry anything else),
        // plus the one print of terraform's output.
        assert.deepStrictEqual(prints.filter((p) => !/console\.log\(tasks\.loc\(("PolicyResults\w+"|'\w+'\)\);$)/.test(p)), ['results-publisher.ts: console.log(line);']);
    });
});
