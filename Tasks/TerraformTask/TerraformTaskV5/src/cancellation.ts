import { ToolRunner } from 'azure-pipelines-task-lib/toolrunner';
import tasks = require('azure-pipelines-task-lib/task');

/** The terraform and az processes that run now, with the promise that settles when each has ended. */
const running = new Map<ToolRunner, Promise<unknown>>();
const interrupted = new WeakSet<ToolRunner>();
let cancelled = false;

/**
 * Asks a process to stop. terraform then stops its providers, saves the state and releases
 * the lock, but exits without any of that at a second interrupt, so only the first is sent.
 */
export function interrupt(tool: ToolRunner): void {
    if (interrupted.has(tool)) return;
    interrupted.add(tool);
    tool.killChildProcess('SIGINT');
}

/**
 * Starts a process that interruptRunningCommands() can reach. After a cancellation it
 * starts nothing any more: a command that was interrupted can fail in a place that goes
 * on without it, and the next one would run without anybody waiting for it.
 */
export function startInterruptible(tool: ToolRunner, start: () => Promise<number>): Promise<number> {
    if (cancelled) return Promise.reject(new Error(tasks.loc('CommandNotStartedAfterCancel')));
    const ended = start();
    const forget = () => { running.delete(tool); };
    running.set(tool, ended);
    ended.then(forget, forget);
    return ended;
}

/**
 * Asks the running processes to stop, once, and returns a promise that resolves when they
 * have ended, or undefined if none runs. The agent signals only the task's own process.
 *
 * On Windows nothing is sent: Ctrl+C reaches every process of the console by itself, and
 * kill() there would end terraform at once.
 */
export function interruptRunningCommands(): Promise<void> | undefined {
    if (!cancelled && process.platform !== 'win32') {
        for (const tool of running.keys()) interrupt(tool);
    }
    cancelled = true;
    if (running.size === 0) return undefined;
    return Promise.allSettled(running.values()).then(() => undefined);
}
