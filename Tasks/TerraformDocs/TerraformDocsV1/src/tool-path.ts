import tasks = require('azure-pipelines-task-lib/task');
import fs = require('fs');
import path = require('path');

/**
 * Finds the program to run. The installer of this extension verifies the program and records
 * its path in the variable `recordedIn`, so that path goes before a program with the same
 * name on PATH, which nothing has verified (#1393). It counts only while the file exists
 * and has the right name: the policy agents share one variable.
 */
export function resolveToolPath(toolName: string, recordedIn: string): string {
    const recorded = tasks.getVariable(recordedIn);
    if (recorded && path.parse(recorded).name.toLowerCase() === toolName && fs.existsSync(recorded)) {
        return recorded;
    }
    return tasks.which(toolName, true);
}
