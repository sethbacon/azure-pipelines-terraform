import tasks = require('azure-pipelines-task-lib/task');
import { ParentCommandHandler } from './parent-handler';
import { interruptRunningCommands } from './cancellation';
import path = require('path');

/** Below the 5 minutes that Azure Pipelines gives a cancelled job by default. */
const CANCEL_WAIT_LIMIT_MS = 4 * 60_000;

async function run() {
    tasks.setResourcePath(path.join(__dirname, '..', 'task.json'));

    const parentHandler = new ParentCommandHandler();

    // Register process-level cleanup as defense-in-depth for unexpected termination
    const cleanup = () => parentHandler.emergencyCleanup();
    // Registering a signal listener suppresses Node's default terminate-on-signal
    // behavior, so SIGTERM/SIGINT must clean up AND re-raise the signal with its
    // default disposition -- otherwise a pipeline cancellation could leave this
    // process lingering past its own execute() call instead of dying promptly.
    const endWith = (signal: NodeJS.Signals) => {
        cleanup();
        removeSignalHandlers();
        process.kill(process.pid, signal);
    };
    // A cancelled step gets SIGINT first, then SIGTERM (after 7.5 seconds, or the
    // agent's PROCESS_SIGINT_TIMEOUT), and 2.5 seconds later its processes are killed.
    // So SIGINT leaves terraform the time to release the state lock, with its credential
    // files still in place, and SIGTERM is the last moment to delete those. An agent
    // with USE_GRACEFUL_PROCESS_SHUTDOWN sends no SIGTERM, hence the limit. On Windows
    // the two are Ctrl+C and Ctrl+Break, which Node reports as SIGINT and SIGBREAK.
    let interrupted = false;
    const handleSigint = () => {
        const ended = interrupted ? undefined : interruptRunningCommands();
        interrupted = true;
        if (!ended) return endWith('SIGINT');
        console.log(tasks.loc('WaitingForCommandAfterCancel'));
        const limit = setTimeout(() => endWith('SIGINT'), CANCEL_WAIT_LIMIT_MS);
        void ended.then(() => {
            clearTimeout(limit);
            endWith('SIGINT');
        });
    };
    const handleSigterm = () => {
        if (interruptRunningCommands()) console.log(tasks.loc('CommandStillRunningAfterCancel'));
        endWith('SIGTERM');
    };
    const removeSignalHandlers = () => {
        process.removeListener('SIGTERM', handleSigterm);
        process.removeListener('SIGBREAK', handleSigterm);
        process.removeListener('SIGINT', handleSigint);
    };
    process.on('SIGTERM', handleSigterm);
    process.on('SIGBREAK', handleSigterm);
    process.on('SIGINT', handleSigint);
    process.on('uncaughtException', (err) => {
        cleanup();
        tasks.setResult(tasks.TaskResult.Failed, `Uncaught exception: ${err instanceof Error ? err.message : String(err)}`);
        process.exit(1);
    });
    process.on('unhandledRejection', (reason) => {
        cleanup();
        tasks.setResult(tasks.TaskResult.Failed, `Unhandled rejection: ${reason instanceof Error ? reason.message : String(reason)}`);
        process.exit(1);
    });

    try {
        await parentHandler.execute(tasks.getInput("provider", true)!, tasks.getInput("command", true)!);
        tasks.setResult(tasks.TaskResult.Succeeded, "");
    } catch (error) {
        tasks.setResult(tasks.TaskResult.Failed, error instanceof Error ? error.message : String(error));
    } finally {
        removeSignalHandlers();
    }
}

void run();
