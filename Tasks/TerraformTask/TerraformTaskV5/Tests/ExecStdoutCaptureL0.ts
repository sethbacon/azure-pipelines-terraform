import * as assert from 'assert';
import { EventEmitter } from 'events';
import tasks = require('azure-pipelines-task-lib/task');
import { ToolRunner, IExecOptions } from 'azure-pipelines-task-lib/toolrunner';
import { BaseTerraformCommandHandler, MAX_CAPTURED_STDOUT_BYTES } from '../src/base-terraform-command-handler';
import { OutputTooLargeError } from '../src/command-executor';
import { TerraformAuthorizationCommandInitializer } from '../src/terraform-commands';

/**
 * Direct unit tests for execWithStdoutCapture's byte-count guard (#632). The
 * method is the single choke point plan/apply/destroy/show/output/refresh use
 * to buffer `terraform ... -json` stdout; without a ceiling an extremely large
 * plan/state or a misbehaving provider could grow one JS string until the task
 * OOMs. On breach the child is killed and the call throws a clear error rather
 * than returning a silently-truncated string that would be parsed into a digest.
 */

/** Minimal concrete handler exposing the collaborator's capture method for testing. */
class TestHandler extends BaseTerraformCommandHandler {
    async handleBackend(): Promise<void> { /* no-op */ }
    async handleProvider(_command: TerraformAuthorizationCommandInitializer): Promise<void> { /* no-op */ }
    async configureBackendCredentials(): Promise<void> { /* no-op */ }
    public capture(tool: ToolRunner, options: IExecOptions, max?: number, onStdoutLine?: (line: string) => void) {
        return this.commandExecutor.execWithStdoutCapture(tool, options, max as number, onStdoutLine);
    }
}

/** Fake ToolRunner that emits scripted chunks when execAsync is called. */
class FakeTool extends EventEmitter {
    public killed = false;
    public killSignal: string | number | undefined;
    public lastExecOptions: IExecOptions | undefined;
    constructor(
        private readonly chunks: Array<{ stream: 'stdout' | 'stderr'; data: string }>,
        private readonly exitCode = 0,
        // When set, execAsync rejects with this error AFTER emitting the chunks
        // -- models a non-ignoreReturnCode caller's non-zero exit (or a spawn
        // failure), where the real ToolRunner rejects instead of resolving.
        private readonly rejectWith?: Error,
    ) { super(); }
    killChildProcess(signal?: string | number): void {
        this.killed = true;
        this.killSignal = signal;
    }
    async execAsync(options: IExecOptions): Promise<number> {
        this.lastExecOptions = options;
        // Emit synchronously to the listeners execWithStdoutCapture registered
        // before awaiting exec, then resolve with the scripted exit code.
        for (const c of this.chunks) {
            this.emit(c.stream, c.data);
        }
        if (this.rejectWith) {
            throw this.rejectWith;
        }
        return this.exitCode;
    }
}

function asTool(fake: FakeTool): ToolRunner {
    return fake as unknown as ToolRunner;
}

describe('execWithStdoutCapture — bounded stdout capture (#632)', function () {
    it('returns the full stdout, stderr, and exit code when under the cap', async () => {
        const fake = new FakeTool([
            { stream: 'stdout', data: 'hello ' },
            { stream: 'stdout', data: 'world' },
            { stream: 'stderr', data: 'a warning' },
        ], 0);
        const result = await new TestHandler().capture(asTool(fake), {} as IExecOptions);
        assert.strictEqual(result.stdout, 'hello world');
        assert.strictEqual(result.stderr, 'a warning');
        assert.strictEqual(result.code, 0);
        assert.strictEqual(fake.killed, false, 'the child must not be killed on the normal path');
    });

    it('lets the command finish and then throws when stdout exceeds the cap, without returning truncated output', async () => {
        const fake = new FakeTool([
            { stream: 'stdout', data: 'aaaaaa' }, // 6 bytes — under the 10-byte cap
            { stream: 'stdout', data: 'bbbbbb' }, // total 12 — breaches the cap
            { stream: 'stdout', data: 'cccccc' }, // dropped: already in overflow
            { stream: 'stderr', data: 'a warning' },
        ], 3);
        await assert.rejects(
            () => new TestHandler().capture(asTool(fake), {} as IExecOptions, 10),
            { code: 3, stderr: 'a warning', message: /exit code 3, but printed more than 10 bytes on stdout/ },
        );
        // Stopped halfway, an apply leaves a locked state and a half-changed environment (#1395).
        assert.strictEqual(fake.killed, false);
    });

    it('goes on echoing complete lines past the cap, but never holds more than the cap of one line', async () => {
        const fake = new FakeTool([
            { stream: 'stdout', data: 'one\ntwo\nthree\nfo' },
            { stream: 'stdout', data: 'ur\n' },
            { stream: 'stdout', data: 'x'.repeat(11) },
            { stream: 'stdout', data: 'y\nfive' },
        ], 0);
        const lines: string[] = [];
        await assert.rejects(() => new TestHandler().capture(asTool(fake), {} as IExecOptions, 10, line => lines.push(line)), /more than 10 bytes/);
        assert.deepStrictEqual(lines, ['one', 'two', 'three', 'four', 'y', 'five']);
    });

    it('reports a failed command as such, not the size of its output', async () => {
        const fake = new FakeTool([{ stream: 'stdout', data: 'x'.repeat(11) }], 1, new Error('failed with exit code 1'));
        await assert.rejects(() => new TestHandler().capture(asTool(fake), {} as IExecOptions, 10), { message: 'failed with exit code 1' });
    });

    it('bounds stderr too but does not fail the call (stderr is diagnostic)', async () => {
        const fake = new FakeTool([
            { stream: 'stderr', data: 'aaaaaa' }, // 6
            { stream: 'stderr', data: 'bbbbbb' }, // 12 — over the 10-byte cap
            { stream: 'stderr', data: 'cccccc' }, // dropped: cap already exceeded
        ], 3);
        const result = await new TestHandler().capture(asTool(fake), {} as IExecOptions, 10);
        assert.strictEqual(result.code, 3, 'a stderr-heavy run still returns its exit code');
        assert.ok(!result.stderr.includes('cccccc'), 'stderr must stop accumulating past the cap');
        assert.strictEqual(fake.killed, false, 'stderr overflow must not kill the child or fail the call');
    });

    it('exposes a generous production ceiling', () => {
        assert.strictEqual(MAX_CAPTURED_STDOUT_BYTES, 100 * 1024 * 1024);
    });
});

/**
 * #492 (reopened): the capture primitive must FORCE `silent: true` on every
 * exec. Captured streams are routinely cleartext-sensitive (`output -json` /
 * `show -json` print `sensitive = true` values verbatim) and setSecret
 * registration happens only after the capture resolves, so an echoed line can
 * never be masked. Enforcing it here -- rather than at each call site -- is
 * what keeps a future caller from reopening the issue a third time. And
 * because silencing suppresses terraform's own stderr echo, a rejected exec
 * (non-ignoreReturnCode caller, non-zero exit) must fold the captured stderr
 * into the rethrown error or the failure's cause is swallowed (#613).
 */
describe('execWithStdoutCapture — forced-silent capture (#492) and stderr surfacing (#613)', function () {
    it('forces silent:true when the caller passes no silent option', async () => {
        const fake = new FakeTool([{ stream: 'stdout', data: '{"db_password":{"value":"hunter2","sensitive":true}}' }], 0);
        await new TestHandler().capture(asTool(fake), {} as IExecOptions);
        assert.strictEqual(fake.lastExecOptions?.silent, true, 'the exec options must carry silent:true');
    });

    it('overrides an explicit silent:false from the caller (forced, not defaulted)', async () => {
        const fake = new FakeTool([{ stream: 'stdout', data: 'x' }], 0);
        await new TestHandler().capture(asTool(fake), { silent: false } as IExecOptions);
        assert.strictEqual(fake.lastExecOptions?.silent, true, 'a caller must not be able to re-enable the echo');
    });

    it('still returns the captured streams unchanged under forced silence', async () => {
        const fake = new FakeTool([
            { stream: 'stdout', data: 'captured out' },
            { stream: 'stderr', data: 'captured err' },
        ], 2);
        const result = await new TestHandler().capture(asTool(fake), {} as IExecOptions);
        assert.strictEqual(result.stdout, 'captured out');
        assert.strictEqual(result.stderr, 'captured err');
        assert.strictEqual(result.code, 2);
    });

    it('folds captured stderr into the error when exec rejects', async () => {
        const fake = new FakeTool(
            [{ stream: 'stderr', data: 'Error: Too many command line arguments\n' }],
            1,
            new Error("The process 'terraform' failed with exit code 1"),
        );
        await assert.rejects(
            () => new TestHandler().capture(asTool(fake), {} as IExecOptions),
            (err: Error) => {
                assert.ok(err.message.includes("failed with exit code 1"), 'must keep the original failure message');
                assert.ok(err.message.includes('Too many command line arguments'), 'must surface the captured stderr');
                return true;
            },
        );
    });

    it('keeps the plain error when exec rejects and stderr is empty', async () => {
        const fake = new FakeTool([], 1, new Error("The process 'terraform' failed with exit code 1"));
        await assert.rejects(
            () => new TestHandler().capture(asTool(fake), {} as IExecOptions),
            /failed with exit code 1$/,
        );
    });
});

/**
 * #1189: the capture forced `silent: true` (#492) and every caller echoed the
 * buffer AFTER the await, so a twenty-minute apply printed nothing until the
 * process exited. The opt-in `onStdoutLine` callback restores a live log
 * without reopening #492 -- it is the ONLY way a captured byte reaches the
 * console, so a caller must ask for it, and the default (omitted) capture
 * stays exactly as silent as before.
 */
describe('execWithStdoutCapture — live per-line echo (#1189)', function () {
    it('emits each complete line as it arrives, before exec resolves', async () => {
        // Liveness is the whole point, so assert it MID-FLIGHT: the lines from
        // the first chunk must already be echoed while the second is being
        // written. Checking only the final array would pass just as happily
        // against the post-await echo this replaced.
        const seen: string[] = [];
        let seenAtSecondChunk: string[] | undefined;
        const live = new (class extends EventEmitter {
            killChildProcess(): void { /* not exercised here */ }
            async execAsync(_options: IExecOptions): Promise<number> {
                this.emit('stdout', 'first\nsecond\n');
                seenAtSecondChunk = [...seen];
                this.emit('stdout', 'third\n');
                return 0;
            }
        })();
        const result = await new TestHandler().capture(
            asTool(live as unknown as FakeTool), {} as IExecOptions, undefined, line => seen.push(line));
        assert.deepStrictEqual(seenAtSecondChunk, ['first', 'second'],
            'the first chunk must already be on the console while the command is still running');
        assert.deepStrictEqual(seen, ['first', 'second', 'third']);
        assert.strictEqual(result.stdout, 'first\nsecond\nthird\n', 'the buffer must still be captured in full');
    });

    it('reassembles a line split across chunk boundaries', async () => {
        // A chunk boundary has nothing to do with a line boundary: an NDJSON
        // event routinely arrives in two pieces, and echoing per-chunk would
        // emit half-parsed JSON (apply) or a torn line (plan).
        const seen: string[] = [];
        const fake = new FakeTool([
            { stream: 'stdout', data: '{"@mess' },
            { stream: 'stdout', data: 'age":"Creating..."}\n' },
        ], 0);
        await new TestHandler().capture(
            asTool(fake), {} as IExecOptions, undefined, line => seen.push(line));
        assert.deepStrictEqual(seen, ['{"@message":"Creating..."}']);
    });

    it('flushes a trailing line that never got a newline', async () => {
        const seen: string[] = [];
        const fake = new FakeTool([{ stream: 'stdout', data: 'done\nno trailing newline' }], 0);
        await new TestHandler().capture(
            asTool(fake), {} as IExecOptions, undefined, line => seen.push(line));
        assert.deepStrictEqual(seen, ['done', 'no trailing newline']);
    });

    it('strips CR so a CRLF agent does not echo a stray carriage return', async () => {
        const seen: string[] = [];
        const fake = new FakeTool([{ stream: 'stdout', data: 'alpha\r\nbeta\r\n' }], 0);
        await new TestHandler().capture(
            asTool(fake), {} as IExecOptions, undefined, line => seen.push(line));
        assert.deepStrictEqual(seen, ['alpha', 'beta']);
    });

    it('flushes the trailing line before rethrowing a failed exec', async () => {
        // A failing command's last line is often the most diagnostic one.
        const seen: string[] = [];
        const fake = new FakeTool(
            [{ stream: 'stdout', data: 'last gasp' }],
            1,
            new Error("The process 'terraform' failed with exit code 1"),
        );
        await assert.rejects(() => new TestHandler().capture(
            asTool(fake), {} as IExecOptions, undefined, line => seen.push(line)));
        assert.deepStrictEqual(seen, ['last gasp']);
    });

    it('echoes nothing at all when no callback is supplied (#492 default)', async () => {
        // The silent default is what keeps `output -json` / `show -json` captures
        // off the console; only a deliberate opt-in changes that.
        const fake = new FakeTool([{ stream: 'stdout', data: '{"db_password":"hunter2"}\n' }], 0);
        const result = await new TestHandler().capture(asTool(fake), {} as IExecOptions);
        assert.strictEqual(fake.lastExecOptions?.silent, true);
        assert.strictEqual(result.stdout, '{"db_password":"hunter2"}\n');
    });
});

/** The apply is over by then, so its own exit code decides, not the summary that cannot be made (#1395). */
describe('apply whose output is too large for its summary (#1395)', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch the shared task-lib module
    const t = tasks as any;
    const original = { getInput: t.getInput, warning: t.warning, debug: t.debug, loc: t.loc };
    let warnings: string[];
    beforeEach(() => {
        warnings = [];
        t.getInput = (name: string) => ({ provider: 'aws', publishApplyResults: 'production' } as Record<string, string>)[name];
        t.warning = (message: string) => { warnings.push(message); };
        t.debug = () => { /* silence */ };
        t.loc = (key: string) => key;
    });
    afterEach(() => { Object.assign(t, original); });

    function apply(exitCode: number): Promise<number> {
        const handler = new TestHandler();
        const runner = { arg: () => runner, line: () => runner };
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the tool itself is not under test
        const internals = handler as any;
        internals.terraformToolHandler = { createToolRunner: () => runner };
        internals.warnIfMultipleProviders = async () => { /* no-op */ };
        internals.commandExecutor.execWithStdoutCapture = async () => { throw new OutputTooLargeError(exitCode, 'the cause', 10); };
        return handler.apply();
    }

    it('succeeds with a warning when the apply succeeded', async () => {
        assert.strictEqual(await apply(0), 0);
        assert.strictEqual(warnings.length, 1);
        assert.match(warnings[0], /No summary of this apply is published: .*exit code 0/);
    });

    it('fails with the error of the apply when that failed', async () => {
        await assert.rejects(apply(1), { message: 'TerraformApplyFailed\nthe cause' });
    });
});
