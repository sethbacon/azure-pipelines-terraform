import fs = require('fs');
import path = require('path');
import { ToolRunner } from 'azure-pipelines-task-lib/toolrunner'
import { TerraformBaseCommandInitializer } from './terraform-commands'

// terragrunt is deliberately excluded: backend-detection.ts hardcodes reading
// <workingDirectory>/.terraform/terraform.tfstate to decide cross-cloud
// backend-credential injection, but terragrunt runs terraform inside a nested
// .terragrunt-cache/<hash>/<hash>/ directory, so that file never exists at the
// plain working directory under terragrunt -- cross-cloud backend-credential
// injection would silently no-op (only a debug-level log, no visible warning)
// rather than fail loudly. Reject it explicitly here until real terragrunt
// support (argument/path handling, backend detection) is implemented.
const ALLOWED_BINARY_NAMES = ["terraform", "tofu"];

export function getBinaryName(tasks: typeof import('azure-pipelines-task-lib/task')): string {
    const name = tasks.getInput("binaryName", false) || "terraform";
    if (!ALLOWED_BINARY_NAMES.includes(name)) {
        throw new Error(`Invalid binaryName '${name}'. Allowed values: ${ALLOWED_BINARY_NAMES.join(', ')}`);
    }
    return name;
}

/**
 * Resolves the binary to invoke, preferring the path PipelineTerraformInstaller
 * recorded in terraformLocation over a bare PATH lookup. terraformLocation is
 * job-scoped the same way PATH itself is (set via tasks.setVariable, not an
 * output variable), so this is same-job defense-in-depth — it helps when a PATH
 * lookup would otherwise fail (e.g. tools.prependPath not honored on some
 * agent/container configuration) while the installer's own variable is still
 * intact, not a cross-job handoff. The recorded path is only trusted when its
 * filename matches the requested binary, so installing tofu in one step can't
 * make a `terraform` command silently run the tofu binary.
 */
export function resolveToolPath(tasks: typeof import('azure-pipelines-task-lib/task'), binaryName: string): string {
    const installerLocation = tasks.getVariable('terraformLocation');
    if (installerLocation
        && fs.existsSync(installerLocation)
        && path.basename(installerLocation).toLowerCase().startsWith(binaryName.toLowerCase())) {
        return installerLocation;
    }
    try {
        return tasks.which(binaryName, true);
    } catch {
        throw new Error(tasks.loc("TerraformToolNotFound"));
    }
}

export interface ITerraformToolHandler {
    createToolRunner(command?: TerraformBaseCommandInitializer): ToolRunner;
}

/**
 * HashiCorp's "Running Terraform in Automation" guidance for CI wrappers (#896):
 * suppress the interactive "next command" suggestions, and stop the
 * per-invocation call to checkpoint-api.hashicorp.com.
 *
 * Neither is forced. An operator who sets either variable on the job or step
 * keeps their value -- including an empty one, which Terraform reads as off --
 * so the opt-out is the mechanism Terraform itself documents rather than a task
 * input only this task would honour.
 */
export function applyAutomationEnvironment(env: NodeJS.ProcessEnv = process.env): void {
    if (env.TF_IN_AUTOMATION === undefined) {
        env.TF_IN_AUTOMATION = '1';
    }
    if (env.CHECKPOINT_DISABLE === undefined) {
        env.CHECKPOINT_DISABLE = '1';
    }
}

export class TerraformToolHandler implements ITerraformToolHandler {
    private readonly tasks: typeof import('azure-pipelines-task-lib/task');

    constructor(tasks: typeof import('azure-pipelines-task-lib/task')) {
        this.tasks = tasks;
    }

    public createToolRunner(command?: TerraformBaseCommandInitializer): ToolRunner {
        const binaryName = getBinaryName(this.tasks);
        const toolPath = resolveToolPath(this.tasks, binaryName);

        // Every terraform/tofu invocation in this task is built here, so this is the
        // one place that cannot be bypassed by a future command path.
        applyAutomationEnvironment();

        const toolRunner: ToolRunner = this.tasks.tool(toolPath);
        if (command) {
            // The name can be several words, such as `state list` or a custom
            // `providers lock`, and terraform needs each one as an argument of its own.
            toolRunner.line(command.name);
            if (command.additionalArgs) {
                // BY DESIGN: additionalArgs is split into argv with the task-lib's own
                // word-splitting (toolRunner.line), not handed to a shell. There is no
                // shell interpolation, glob expansion, or command chaining here — terraform
                // receives a literal argv. The string is author-controlled pipeline YAML
                // (commandOptions), the same trust level as the rest of the task inputs, so
                // passing extra terraform flags through verbatim is the intended behavior.
                toolRunner.line(command.additionalArgs);
            }
        }

        return toolRunner;
    }
}
