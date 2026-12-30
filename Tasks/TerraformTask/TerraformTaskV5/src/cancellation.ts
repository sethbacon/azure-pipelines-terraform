import { ToolRunner } from 'azure-pipelines-task-lib/toolrunner';
import tasks = require('azure-pipelines-task-lib/task');

/** The terraform and az processes that run now, with the promise that settles when each has ended. */
const running = new Map<ToolRunner, Promise<unknown>>();
let cancelled = false;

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
 * have ended, or undefined if none runs. The agent signals only the task's own process,
 * and terraform needs the interrupt to stop its providers, save the state and release the
 * lock. A second interrupt makes terraform exit without any of that, so none is sent.
 *
 * On Windows nothing is sent: Ctrl+C reaches every process of the console by itself, and
 * kill() there would end terraform at once.
 */
export function interruptRunningCommands(): Promise<void> | undefined {
    if (!cancelled && process.platform !== 'win32') {
        for (const tool of running.keys()) tool.killChildProcess('SIGINT');
    }
    cancelled = true;
    if (running.size === 0) return undefined;
    return Promise.allSettled(running.values()).then(() => undefined);
}
