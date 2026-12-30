import tasks = require('azure-pipelines-task-lib/task');

/**
 * The one place that decides whether text Terraform printed may act as an agent
 * logging command, and that breaks the marker when it may not.
 *
 * The agent looks for `##vso[` ANYWHERE in a line a task prints, not only at its
 * start (Command.TryParse in microsoft/azure-pipelines-agent uses an ordinal
 * IndexOf). Terraform's output carries text the pipeline does not control, and
 * Terraform itself puts text in front of it, such as a resource address.
 *
 * Output that ToolRunner streams is filtered by azure-pipelines-task-lib
 * (command-executor.ts). Output the task captured and prints itself goes through
 * {@link neutralizeLoggingCommands} (results-publisher.ts). Both follow the same
 * opt-out.
 */

let warned = false;

/**
 * `allowTerraformLoggingCommands`: the opt-out for pipelines that print logging
 * commands on purpose, for example from a `local-exec` provisioner. Warns once per
 * run while it is on.
 */
export function terraformLoggingCommandsAllowed(): boolean {
    if (!tasks.getBoolInput('allowTerraformLoggingCommands', false)) return false;
    if (!warned) {
        warned = true;
        tasks.warning(tasks.loc('TerraformLoggingCommandsAllowed'));
    }
    return true;
}

/**
 * Breaks every `##vso[` command marker and every `##[` log-formatting marker in
 * the text, wherever it stands. The rest of the text stays readable.
 */
export function neutralizeLoggingCommands(text: string): string {
    return text.replace(/##(?=(?:vso)?\[)/gi, '# #');
}
