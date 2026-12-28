import tl = require('azure-pipelines-task-lib/task');
import path = require('path');
import { downloadTerraform } from '../src/terraform-installer';

// Shared "task under test" entry for the table-driven suites.
tl.setResourcePath(path.join(__dirname, '..', 'task.json'));

async function run() {
    try {
        await downloadTerraform(tl.getInput('terraformVersion', true)!);
        tl.setResult(tl.TaskResult.Succeeded, 'Terraform installed.');
    } catch (error) {
        tl.setResult(tl.TaskResult.Failed, error instanceof Error ? error.message : String(error));
    }
}

run();
