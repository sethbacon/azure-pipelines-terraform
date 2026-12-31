import tasks = require('azure-pipelines-task-lib/task');
import path = require('path');
import fs = require('fs');
import { resolvePolicyDir } from './policy-source';
import { runOpa } from './opa-engine';
import { runSentinel } from './sentinel-engine';
import { runOpaPolicySet } from './opa-policy-set';
import { runSentinelPolicySet } from './sentinel-policy-set';
import { runPolicyTests } from './policy-tests';
import { writeResultsFile, writeJUnit, publishJUnit, writeSarif } from './results';
import { PolicyResult } from './types';
import { resolveToolPath } from './tool-path';

function cleanup(tempDirs: string[]): void {
    for (const dir of tempDirs) {
        try {
            fs.rmSync(dir, { recursive: true, force: true });
            tasks.debug(`Cleaned up temp dir: ${dir}`);
        } catch (err) {
            // A leftover temp dir (a cloned policy repo, which may be a private
            // source, or a generated Sentinel config dir) is a real exposure on a
            // self-hosted agent -- surface it above debug, matching
            // TerraformTaskV5's scrubAndUnlink rationale.
            tasks.warning(`Failed to clean up ${dir}: ${err}`);
        }
    }
}

async function run() {
    tasks.setResourcePath(path.join(__dirname, '..', 'task.json'));
    const tempDirs: string[] = [];

    // #775: Node terminates immediately on an unhandled SIGTERM/SIGINT without
    // running the try/finally below, so a pipeline cancellation mid-run would
    // otherwise leave the cloned (possibly private) policy repo and any generated
    // Sentinel config dir on disk, relying solely on the agent's end-of-job temp
    // purge. Registering a signal listener suppresses Node's default
    // terminate-on-signal behavior, so each handler must clean up AND re-raise the
    // signal with its default disposition so the process still dies promptly.
    // Mirrors TerraformTaskV5's index.ts.
    const handleTerminationSignal = (signal: NodeJS.Signals) => {
        cleanup(tempDirs);
        process.removeListener(signal, handleTerminationSignal);
        process.kill(process.pid, signal);
    };
    process.on('SIGTERM', handleTerminationSignal);
    process.on('SIGINT', handleTerminationSignal);
    process.on('uncaughtException', (err) => {
        cleanup(tempDirs);
        tasks.setResult(tasks.TaskResult.Failed, `Uncaught exception: ${err instanceof Error ? err.message : String(err)}`);
        process.exit(1);
    });
    process.on('unhandledRejection', (reason) => {
        cleanup(tempDirs);
        tasks.setResult(tasks.TaskResult.Failed, `Unhandled rejection: ${reason instanceof Error ? reason.message : String(reason)}`);
        process.exit(1);
    });

    try {
        const engine = tasks.getInput('engine') || 'opa';
        const mode = tasks.getInput('mode') || 'evaluate';
        if (mode !== 'evaluate' && mode !== 'test') {
            throw new Error(`Invalid mode '${mode}': must be evaluate or test.`);
        }
        // An engine name this task does not know used to fall through to OPA.
        const engines = mode === 'test' ? ['opa', 'sentinel', 'tfpolicy'] : ['opa', 'sentinel'];
        if (!engines.includes(engine)) {
            throw new Error(engine === 'tfpolicy'
                ? "engine tfpolicy is only for mode 'test'. Terraform evaluates Terraform Policy itself: set policyPaths on PipelineTerraformTask."
                : `Invalid engine '${engine}' for mode '${mode}': must be one of ${engines.join(', ')}.`);
        }

        // mode: test runs the policy repository's own tests. Its outcome goes
        // through the same outputs below, counted in test cases: policyResult is
        // passed when no test failed, violationCount is the number of failed tests.
        const testMode = mode === 'test';
        const inputFile = testMode ? '' : path.resolve(tasks.getInput('inputFile', true)!);
        if (!testMode && !fs.existsSync(inputFile)) {
            throw new Error(`Input file does not exist: ${inputFile}. Provide the JSON output of 'terraform show -json <plan>'.`);
        }

        const agentPath = tasks.getInput('policyAgentPath') || resolveToolPath(engine, 'policyAgentLocation');
        const policyDir = await resolvePolicyDir(tempDirs);

        // hcpPolicySet: the policy source is an HCP Terraform policy set, evaluated
        // by that platform's rules -- its own sentinel.hcl / policies.hcl, the data
        // model its policies are written against, and a level per policy.
        const policySet = tasks.getBoolInput('hcpPolicySet', false);
        if (policySet && tasks.getInput('sentinelConfigPath')) {
            throw new Error("hcpPolicySet and sentinelConfigPath cannot be combined: a policy set is configured by the sentinel.hcl at its own root.");
        }

        let result: PolicyResult;
        if (testMode) {
            result = await runPolicyTests(engine, agentPath, policyDir);
        } else if (engine === 'sentinel') {
            result = policySet
                ? await runSentinelPolicySet(agentPath, policyDir, inputFile, tempDirs)
                : await runSentinel(agentPath, policyDir, inputFile, tempDirs);
        } else {
            result = policySet
                ? await runOpaPolicySet(agentPath, policyDir, inputFile, tempDirs)
                : await runOpa(agentPath, policyDir, inputFile);
        }

        const resultsFilePath = writeResultsFile(result.rawOutput);
        tasks.setVariable('resultsFilePath', resultsFilePath, false, true);
        tasks.setVariable('violationCount', String(result.violations.length), false, true);
        tasks.setVariable('policyResult', result.passed ? 'passed' : 'failed', false, true);

        if (tasks.getBoolInput('publishTestResults', false) && result.cases.length > 0) {
            const title = testMode ? `Policy tests (${engine})` : undefined;
            const xmlPath = writeJUnit(result.cases, engine, title);
            publishJUnit(xmlPath, engine, title);
        }

        if (testMode && tasks.getBoolInput('sarifOutput', false)) {
            tasks.warning('sarifOutput applies to policy evaluation; no SARIF report is written for policy tests.');
        } else if (tasks.getBoolInput('sarifOutput', false)) {
            const sarifFilePath = writeSarif(result, engine, tasks.getInput('sarifPath', false));
            tasks.setVariable('sarifFilePath', sarifFilePath, false, true);
        }

        if (testMode) {
            const counted = result.cases.filter(c => !c.skipped).length;
            if (result.passed) {
                tasks.setResult(tasks.TaskResult.Succeeded, `${counted} policy test(s) passed.`);
            } else {
                tasks.setResult(tasks.TaskResult.Failed, `${result.violations.length} of ${counted} policy test(s) failed.`);
            }
        } else if (result.passed) {
            const summary = result.violations.length > 0
                ? `Policy check passed (${result.violations.length} non-blocking finding(s)).`
                : 'Policy check passed.';
            tasks.setResult(tasks.TaskResult.Succeeded, summary);
        } else {
            tasks.setResult(tasks.TaskResult.Failed, `Policy check failed with ${result.violations.length} violation(s).`);
        }
    } catch (error) {
        tasks.setResult(tasks.TaskResult.Failed, error instanceof Error ? error.message : String(error));
    } finally {
        cleanup(tempDirs);
        process.removeListener('SIGTERM', handleTerminationSignal);
        process.removeListener('SIGINT', handleTerminationSignal);
    }
}

void run();
