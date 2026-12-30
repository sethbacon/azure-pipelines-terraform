import tasks = require('azure-pipelines-task-lib/task');
import { IExecOptions } from 'azure-pipelines-task-lib/toolrunner';
import path = require('path');
import fs = require('fs');
import { PolicyResult, PolicyCase } from './types';
import { attachBoundedCapture } from './output-cap';
import { execWithTimeout, TOOL_EXEC_TIMEOUT_MS } from './exec-timeout';

/** One entry of `opa exec`'s `result` array: the decision for one input file. */
export interface OpaExecEntry { path?: string; result?: unknown; error?: unknown; }

/** The file names OPA reads as a bundle manifest, compared exactly. */
const MANIFEST_NAMES: ReadonlySet<string> = new Set(['.manifest', '.manifest.pb']);

/**
 * Refuses a policy directory with an OPA bundle manifest below its root.
 *
 * OPA 1.23.0 loads a directory bundle from the directory that holds its manifest
 * and leaves out every file outside it. `opa exec` and `opa test` still exit 0
 * and print no warning, so a `deny` set that lost some of its rules could pass a
 * plan the full policies reject. Earlier versions load the whole directory
 * (checked with 1.22.4). They are refused too, so the result does not depend on
 * which OPA is installed.
 *
 * Matches what OPA walks: regular files only, hidden directories included,
 * symlinks not followed. A path that is not a directory is a bundle tarball,
 * where OPA 1.23.0 rejects a nested manifest itself.
 */
export function assertNoNestedManifest(policyDir: string): void {
    if (!fs.statSync(policyDir).isDirectory()) return;
    const visit = (dir: string): void => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                visit(full);
            } else if (dir !== policyDir && entry.isFile() && MANIFEST_NAMES.has(entry.name)) {
                throw new Error(tasks.loc('OpaNestedManifest', full));
            }
        }
    };
    visit(policyDir);
}

/**
 * Runs `opa exec --decision <decisionPath> --bundle <policyDir> <inputFile>` and
 * returns its parsed result entries. Throws on anything that is not a decision:
 * a non-zero exit, output that is not JSON, no evaluated input at all, or an
 * entry carrying an evaluation error -- which is how OPA reports a decision that is undefined, so a decision
 * path naming no rule fails here rather than reading as "no violations".
 */
export async function execOpaDecision(
    opaPath: string,
    policyDir: string,
    inputFile: string,
    decisionPath: string,
): Promise<{ results: OpaExecEntry[]; stdout: string }> {
    assertNoNestedManifest(policyDir);
    const tool = tasks.tool(opaPath);
    tool.arg('exec');
    tool.arg(['--decision', decisionPath]);
    tool.arg(['--bundle', policyDir]);
    tool.arg(inputFile);

    let stdout = '';
    let stderr = '';
    // Byte-bounded capture (#632): an unbounded `stdout += chunk` could OOM the
    // agent on a huge/misbehaving engine output. On breach the child is killed
    // and assertWithinCap() below throws rather than parsing a truncated result.
    const capture = attachBoundedCapture(tool, (stream, text) => {
        if (stream === 'stdout') stdout += text; else stderr += text;
    });

    // opa exec returns 0 even when the decision contains violations; we gate on the
    // parsed result, not the exit code. Bounded by a wall-clock deadline (#782): the
    // byte-cap above stops an OOM but not a hang, so a misbehaving opa or a
    // pathological bundle is killed rather than blocking until the ADO job timeout.
    const code = await execWithTimeout(
        tool,
        <IExecOptions>{ ignoreReturnCode: true },
        tasks.loc('PolicyEngineTimedOut', 'opa exec', TOOL_EXEC_TIMEOUT_MS),
    );
    capture.assertWithinCap();

    // A non-zero exit is a real failure (bad bundle, malformed input, opa crash),
    // not a policy violation — surface stderr instead of failing later on empty JSON.
    if (code !== 0) {
        const detail = stderr.trim() || stdout.trim() || '(no output)';
        throw new Error(`'opa exec' failed (exit code ${code}): ${detail.slice(0, 500)}`);
    }

    let parsed: { result?: OpaExecEntry[] };
    try {
        parsed = JSON.parse(stdout);
    } catch (err) {
        throw new Error(`Failed to parse 'opa exec' output as JSON (exit code ${code}): ${err instanceof Error ? err.message : err}. Output: ${stdout.slice(0, 500)}`);
    }

    // opa exec can return one result entry per input file it evaluated (a directory
    // input yields more than one), so an error is not necessarily on entry[0] alone --
    // fold every entry's error into the thrown message rather than inspecting only the
    // first and silently dropping a real evaluation error on a later entry (#1113).
    const results = parsed.result ?? [];
    // opa exec skips an input it has no parser for, by file extension, and still
    // exits 0. Nothing was evaluated then, which must not read as "no violations".
    if (results.length === 0) {
        throw new Error(tasks.loc('OpaNothingEvaluated', inputFile));
    }
    const errored = results.filter((r): r is { path?: string; error: unknown } => r.error !== undefined && r.error !== null);
    if (errored.length > 0) {
        const detail = errored.map(r => `${r.path ?? '(unknown path)'}: ${JSON.stringify(r.error)}`).join('; ');
        throw new Error(`OPA evaluation error for ${errored.length} of ${results.length} result(s): ${detail}`);
    }
    return { results, stdout };
}

/**
 * Evaluates OPA policies against Terraform plan/state JSON using `opa exec`.
 *
 * Runs `opa exec --decision <decisionPath> --bundle <policyDir> <inputFile>`,
 * parses the JSON result, and gates per `failMode`:
 *   - nonEmpty (default): fail when the decision is a non-empty set/array
 *     (the standard `deny` convention where each element is a violation message).
 *   - defined: fail when the decision is defined and truthy.
 */
export async function runOpa(opaPath: string, policyDir: string, inputFile: string): Promise<PolicyResult> {
    const decisionPath = tasks.getInput('decisionPath') || 'terraform/deny';
    const failMode = validateFailMode(tasks.getInput('failMode') || 'nonEmpty');

    const { results, stdout } = await execOpaDecision(opaPath, policyDir, inputFile, decisionPath);
    // One entry per input file: a directory as inputFile gives more than one.
    const violations = results.flatMap((entry) => {
        const found = extractViolations(entry.result, failMode, decisionPath);
        return results.length > 1 ? found.map((v) => `${entry.path ?? '(unknown path)'}: ${v}`) : found;
    });
    const passed = violations.length === 0;

    const cases: PolicyCase[] = passed
        ? [{ name: decisionPath, passed: true }]
        : violations.map((v, i) => ({ name: `${decisionPath}[${i}]`, passed: false, message: v }));

    for (const v of violations) {
        tasks.error(v);
    }

    return { passed, violations, cases, rawOutput: stdout };
}

const FAIL_MODES = new Set(['nonEmpty', 'defined']);

/**
 * failMode selects which shape extractViolations expects from the OPA decision
 * below (a collection of violations vs. a defined/truthy scalar). ADO does not
 * enforce picklist values at runtime, and an unrecognized value previously fell
 * through silently to the 'nonEmpty' branch -- so a typo'd failMode could pass a
 * scalar-decision policy that was never actually evaluated as intended, opening
 * the gate rather than failing loudly. Constrain it to the exact set this engine
 * understands, mirroring sentinel-engine.ts's validateEnforcementLevel.
 */
export function validateFailMode(mode: string): string {
    if (!FAIL_MODES.has(mode)) {
        throw new Error(
            `Invalid failMode '${mode}': must be one of nonEmpty, defined.`
        );
    }
    return mode;
}

function extractViolations(decision: unknown, failMode: string, decisionPath: string): string[] {
    if (failMode === 'defined') {
        const isFailing = decision !== undefined && decision !== null && decision !== false;
        if (!isFailing) return [];
        return [typeof decision === 'object' ? JSON.stringify(decision) : `Policy decision is ${String(decision)}`];
    }

    // nonEmpty (default): the decision is expected to be a collection of violations.
    if (Array.isArray(decision)) {
        return decision.map(d => typeof d === 'string' ? d : JSON.stringify(d));
    }
    if (decision && typeof decision === 'object') {
        // Object form: keys mapped to truthy values are violations.
        return Object.entries(decision as Record<string, unknown>)
            .filter(([, v]) => v === true || (typeof v === 'string' && v.length > 0))
            .map(([k, v]) => typeof v === 'string' ? v : k);
    }
    if (decision === undefined || decision === null) {
        return [];
    }
    // Audit id19 (2026-07-20): any other decision shape (boolean/number/string)
    // does not match the nonEmpty convention (an array/object of violations).
    // Silently falling through to "no violations" would fail the policy gate
    // OPEN on a decisionPath/failMode mismatch (e.g. a rule that evaluates to a
    // bare `true`/`false` instead of a `deny[msg]{...}` set). Fail loudly
    // instead, naming the actual type and pointing at the fix.
    throw new Error(
        `OPA decision at '${decisionPath}' is a ${typeof decision} (${JSON.stringify(decision)}), which does not match the 'nonEmpty' failMode's expected shape (an array or object of violations). ` +
        `If this policy intentionally returns a single boolean/scalar decision, set failMode to 'defined' instead.`
    );
}
