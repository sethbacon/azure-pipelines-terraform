#!/usr/bin/env node
// Self-test for check-task-list.js: proves the meta-gate that keeps the four
// still-hand-maintained task-list surfaces (azure-devops-extension.json
// `contributions`, release.yml `Generate SBOM` steps, dependabot.yml
// `directory` entries, unit-test.yml per-task `working-directory` entries) in
// agreement with the Tasks/ directory listing actually fails when a source
// drifts, and does NOT false-positive on the one legitimate duplication (two
// contributions pointing at the same task folder — the real
// `custom-terraform-release-task` carryover). A silent bug here would let a task
// silently drop out of a source (e.g. never appear in the ADO task picker, or
// never run its unit tests in CI) while CI stays green.
//
// (check-versions.js, check-minor-bumps.js, and package.json's build scripts are
// no longer cross-checked here — they now DERIVE the task list at runtime from
// the same Tasks/*/*/task.json scan, so they cannot drift. See issue #502.)
//
// check-task-list.js resolves every source relative to its OWN directory
// (path.resolve(__dirname, '..')), NOT the cwd, so each case builds a small
// synthetic repo — a copy of the real script (plus the shared task-dirs lib it
// requires) and hand-written minimal sources — and runs THAT copy. The scratch
// dir is removed afterwards either way.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const repoRoot = path.resolve(__dirname, '..');
const realScript = path.join(repoRoot, 'scripts', 'check-task-list.js');
const realLib = path.join(repoRoot, 'scripts', 'lib', 'task-dirs.js');

const scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-task-list-selftest-'));
let failed = false;

// The canonical task set every source agrees on in the passing case.
const CANONICAL = ['Tasks/Alpha/AlphaV1', 'Tasks/Beta/BetaV1', 'Tasks/Gamma/GammaV1'];

// Build a self-contained mini-repo under `caseDir`. Each hand-maintained
// source's task list can be overridden independently to model drift; anything
// omitted defaults to the canonical set. `taskDirs` is the Tasks/ ground truth
// discoverTaskDirs() reads. `attestNames` defaults to mirroring `sbomTasks`
// (T0, T1, ... plus 'tab') so the new Attest/Generate parity check passes by
// default; override it independently to model that check drifting.
function buildRepo(caseDir, opts = {}) {
    const taskDirs = opts.taskDirs || CANONICAL;
    const contribDirs = opts.contribDirs || CANONICAL;
    const sbomTasks = opts.sbomTasks || CANONICAL;
    const dependabotTasks = opts.dependabotTasks || CANONICAL;
    const unitTestTasks = opts.unitTestTasks || CANONICAL;
    const attestNames = opts.attestNames || [...sbomTasks.map((_, i) => `T${i}`), 'tab'];
    // Root files webpack copies into build/, and the manifest paths that package
    // them. They agree by default; override either to model one drifting.
    const copiedRootFiles = opts.copiedRootFiles || ['overview.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md'];
    const packagedFiles = opts.packagedFiles || ['THIRD_PARTY_NOTICES.md'];

    // README.md, in the real file's shape. Override it to model a section that
    // is missing or that does not name an input.
    const readme =
        opts.readme ||
        taskDirs.map((t) => `### \`${path.basename(t)}@1\` — A task\n\n| Input | Default |\n| --- | --- |\n| \`first\` | — |\n\nWith \`second\`, more.\n`).join('\n');

    fs.mkdirSync(path.join(caseDir, 'scripts', 'lib'), { recursive: true });
    // The script under test plus the shared task-dirs lib it requires, run from
    // inside this synthetic repo.
    fs.copyFileSync(realScript, path.join(caseDir, 'scripts', 'check-task-list.js'));
    fs.copyFileSync(realLib, path.join(caseDir, 'scripts', 'lib', 'task-dirs.js'));

    // Ground truth: Tasks/<Family>/<Version>/task.json for each task dir.
    for (const t of taskDirs) {
        const abs = path.join(caseDir, t);
        fs.mkdirSync(abs, { recursive: true });
        fs.writeFileSync(
            path.join(abs, 'task.json'),
            JSON.stringify(
                { id: t, name: path.basename(t), version: { Major: 1, Minor: 0, Patch: 0 }, inputs: [{ name: 'first' }, { name: 'second' }] },
                null,
                2,
            ),
        );
    }
    fs.writeFileSync(path.join(caseDir, 'README.md'), `# Title\n\n${readme}\n## Next\n\n\`second\`\n`);

    // azure-devops-extension.json — task contributions naming each dir.
    const contributions = contribDirs.map((t, i) => ({
        id: `task-${i}`,
        type: 'ms.vss-distributed-task.task',
        properties: { name: t },
    }));
    fs.writeFileSync(
        path.join(caseDir, 'azure-devops-extension.json'),
        JSON.stringify(
            {
                icons: { default: 'images/icon.png' },
                content: { details: { path: 'overview.md' }, license: { path: 'LICENSE' } },
                files: [{ path: 'Tasks/Alpha' }, ...packagedFiles.map((f) => ({ path: f }))],
                contributions,
            },
            null,
            2,
        ),
    );

    // webpack.config.js — the CopyWebpackPlugin patterns in the real file's own
    // shape: one single-file pattern per root file, the manifest itself (which tfx
    // consumes rather than packages), and the directory and nested-file patterns
    // that must be ignored.
    const copyPatterns = [
        '{ from: "./images", to: "images", context: "." },',
        ...copiedRootFiles.map((f) => `{ from: "./${f}", to: "./" },`),
        '{ from: "./azure-devops-extension.json", to: "azure-devops-extension.json" },',
        '{ from: "./src/tab/index.html", to: "tab/index.html" },',
    ];
    fs.writeFileSync(
        path.join(caseDir, 'webpack.config.js'),
        `module.exports = { plugins: [new CopyWebpackPlugin({ patterns: [\n${copyPatterns.map((l) => `    ${l}`).join('\n')}\n] })] };\n`,
    );

    // .github/workflows/release.yml — one 'Generate SBOM for <Task>' step per
    // task (keyed off its `cd Tasks/...` line) plus a non-task 'Generate SBOM
    // for tab' step that must be ignored (no `cd Tasks/...`), then a matching
    // 'Attest SBOM (<Name>) for VSIX' step per Generate step (named per
    // `attestNames`, independently overridable to model that check drifting).
    fs.mkdirSync(path.join(caseDir, '.github', 'workflows'), { recursive: true });
    const sbomSteps = sbomTasks
        .map(
            (t, i) => `      - name: Generate SBOM for T${i}\n        run: |\n          cd ${t}\n          npm ci --omit=dev --ignore-scripts\n`,
        )
        .join('');
    const attestSteps = attestNames
        .map((name) => `      - name: Attest SBOM (${name}) for VSIX\n        uses: actions/attest@0000000000000000000000000000000000000000 # v4\n        with:\n          sbom-path: "sbom-${name}.cdx.json"\n`)
        .join('');
    fs.writeFileSync(
        path.join(caseDir, '.github', 'workflows', 'release.yml'),
        `jobs:\n  sbom-and-sign:\n    steps:\n${sbomSteps}      - name: Generate SBOM for tab\n        run: npx --no-install cyclonedx-npm --output-file sbom-tab.cdx.json\n${attestSteps}`,
    );

    // .github/dependabot.yml — the tasks as one npm update entry per task
    // (`directory: "/Tasks/..."`), or with `dependabotForm: 'directories'` as a
    // single entry listing them under `directories:`, plus the non-task
    // github-actions and root-npm entries (`directory: "/"`) that must be ignored.
    const dependabotEntries =
        opts.dependabotForm === 'directories'
            ? `  - package-ecosystem: "npm"\n    directories:\n${dependabotTasks.map((t) => `      - "/${t}"\n`).join('')}    schedule:\n      interval: "weekly"\n    ignore:\n      - dependency-name: "typescript"\n`
            : dependabotTasks
                  .map(
                      (t) => `  - package-ecosystem: "npm"\n    directory: "/${t}"\n    schedule:\n      interval: "weekly"\n`,
                  )
                  .join('');
    fs.writeFileSync(
        path.join(caseDir, '.github', 'dependabot.yml'),
        `version: 2\nupdates:\n  - package-ecosystem: "github-actions"\n    directory: "/"\n    schedule:\n      interval: "weekly"\n${dependabotEntries}  - package-ecosystem: "npm"\n    directory: "/"\n    schedule:\n      interval: "weekly"\n`,
    );

    // .github/workflows/unit-test.yml — one 'Build and Test <Task>' job per
    // task, each with a `defaults: run: working-directory: Tasks/...` (keyed
    // off `working-directory: Tasks/...`), plus a non-task 'Build and Test
    // Tab' job that must be ignored (no `working-directory` override).
    const unitTestJobs = unitTestTasks
        .map(
            (t, i) => `  task-${i}:\n    name: Build and Test T${i}\n    runs-on: ubuntu-latest\n    defaults:\n      run:\n        working-directory: ${t}\n    steps:\n      - run: npm test\n`,
        )
        .join('');
    fs.writeFileSync(
        path.join(caseDir, '.github', 'workflows', 'unit-test.yml'),
        `jobs:\n${unitTestJobs}  build-and-test-tab:\n    name: Build and Test Tab\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm run test:tab\n`,
    );

    return caseDir;
}

function runCheck(caseDir) {
    return spawnSync(process.execPath, [path.join(caseDir, 'scripts', 'check-task-list.js')], { encoding: 'utf8' });
}

let caseCounter = 0;
function makeCaseDir() {
    caseCounter += 1;
    const dir = path.join(scratchDir, `case-${caseCounter}`);
    fs.mkdirSync(dir, { recursive: true });
    return dir;
}

try {
    // --- Case 1: every source agrees -> exit 0. ---
    {
        const dir = buildRepo(makeCaseDir());
        const res = runCheck(dir);
        const out = `${res.stdout}${res.stderr}`;
        if (res.status !== 0 || !out.includes('all hand-maintained task lists agree')) {
            console.error('FAIL: check-task-list.js did not pass when every source agrees.');
            console.error(`status=${res.status}`, out);
            failed = true;
        } else {
            console.log('OK: exits 0 when all hand-maintained task-list sources agree.');
        }
    }

    // --- Case 2: the contributions source is missing an entry -> fail. ---
    {
        const dir = buildRepo(makeCaseDir(), { contribDirs: CANONICAL.slice(1) });
        const res = runCheck(dir);
        const out = `${res.stdout}${res.stderr}`;
        if (res.status === 0 || !out.includes("'contributions'")) {
            console.error('FAIL: check-task-list.js did not flag the contributions source missing an entry.');
            console.error(`status=${res.status}`, out);
            failed = true;
        } else {
            console.log('OK: exits non-zero when the contributions source is missing an entry.');
        }
    }

    // --- Case 3: a legitimate DUPLICATE contribution (two contributions pointing
    // at the same task folder, like the real custom-terraform-release-task
    // carryover) must NOT false-positive: the check dedupes contribution dirs. ---
    {
        const dir = buildRepo(makeCaseDir(), { contribDirs: [...CANONICAL, CANONICAL[0]] });
        const res = runCheck(dir);
        const out = `${res.stdout}${res.stderr}`;
        if (res.status !== 0 || !out.includes('all hand-maintained task lists agree') || out.includes('FAIL')) {
            console.error('FAIL: check-task-list.js false-positived on a legitimate duplicate contribution.');
            console.error(`status=${res.status}`, out);
            failed = true;
        } else {
            console.log('OK: exits 0 (no false positive) on a legitimate duplicate contribution.');
        }
    }

    // --- Case 4: release.yml is missing a task's SBOM step -> fail. ---
    {
        const dir = buildRepo(makeCaseDir(), { sbomTasks: CANONICAL.slice(1) });
        const res = runCheck(dir);
        const out = `${res.stdout}${res.stderr}`;
        if (res.status === 0 || !out.includes('release.yml')) {
            console.error('FAIL: check-task-list.js did not flag release.yml missing a task SBOM step.');
            console.error(`status=${res.status}`, out);
            failed = true;
        } else {
            console.log('OK: exits non-zero when release.yml is missing a task SBOM step.');
        }
    }

    // --- Case 5: dependabot.yml is missing a task directory -> fail. ---
    {
        const dir = buildRepo(makeCaseDir(), { dependabotTasks: CANONICAL.slice(1) });
        const res = runCheck(dir);
        const out = `${res.stdout}${res.stderr}`;
        if (res.status === 0 || !out.includes('dependabot.yml')) {
            console.error('FAIL: check-task-list.js did not flag dependabot.yml missing a task directory.');
            console.error(`status=${res.status}`, out);
            failed = true;
        } else {
            console.log('OK: exits non-zero when dependabot.yml is missing a task directory.');
        }
    }

    // --- Case 6: unit-test.yml is missing a task's Build-and-Test job -> fail. ---
    {
        const dir = buildRepo(makeCaseDir(), { unitTestTasks: CANONICAL.slice(1) });
        const res = runCheck(dir);
        const out = `${res.stdout}${res.stderr}`;
        if (res.status === 0 || !out.includes('unit-test.yml')) {
            console.error("FAIL: check-task-list.js did not flag unit-test.yml missing a task's job.");
            console.error(`status=${res.status}`, out);
            failed = true;
        } else {
            console.log("OK: exits non-zero when unit-test.yml is missing a task's Build-and-Test job.");
        }
    }

    // --- Case 7: release.yml is missing a task's 'Attest SBOM' step (issue
    // #630) -> fail, even though its 'Generate SBOM' step (and every other
    // source) is untouched. ---
    {
        const allNames = [...CANONICAL.map((_, i) => `T${i}`), 'tab'];
        const dir = buildRepo(makeCaseDir(), { attestNames: allNames.slice(1) });
        const res = runCheck(dir);
        const out = `${res.stdout}${res.stderr}`;
        if (res.status === 0 || !out.includes("'Attest SBOM'")) {
            console.error("FAIL: check-task-list.js did not flag release.yml missing a task's Attest SBOM step.");
            console.error(`status=${res.status}`, out);
            failed = true;
        } else {
            console.log("OK: exits non-zero when release.yml is missing a task's Attest SBOM step.");
        }
    }

    // --- Case 8: release.yml has an EXTRA 'Attest SBOM' step with no matching
    // 'Generate SBOM' step (an orphaned attestation, e.g. after a rename) ->
    // fail. ---
    {
        const allNames = [...CANONICAL.map((_, i) => `T${i}`), 'tab'];
        const dir = buildRepo(makeCaseDir(), { attestNames: [...allNames, 'Orphan'] });
        const res = runCheck(dir);
        const out = `${res.stdout}${res.stderr}`;
        if (res.status === 0 || !out.includes("'Attest SBOM'")) {
            console.error('FAIL: check-task-list.js did not flag an orphaned Attest SBOM step.');
            console.error(`status=${res.status}`, out);
            failed = true;
        } else {
            console.log('OK: exits non-zero when release.yml has an orphaned Attest SBOM step.');
        }
    }

    // --- Case 9: webpack.config.js copies a root file into build/ that nothing
    // in the manifest packages -> fail, naming the file. tfx packages what
    // content, icons and files[] name, so such a file is composed and then left
    // out of the .vsix -- which is how THIRD_PARTY_NOTICES.md went unshipped. ---
    {
        const dir = buildRepo(makeCaseDir(), { packagedFiles: [] });
        const res = runCheck(dir);
        const out = `${res.stdout}${res.stderr}`;
        if (res.status === 0 || !out.includes('does not package') || !out.includes('"THIRD_PARTY_NOTICES.md"')) {
            console.error('FAIL: check-task-list.js did not flag a root file webpack copies that the manifest does not package.');
            console.error(`status=${res.status}`, out);
            failed = true;
        } else {
            console.log('OK: exits non-zero when webpack copies a root file the manifest does not package.');
        }
    }

    // --- Case 10: webpack.config.js yields no root-file copy pattern at all (a
    // rewritten config the parser no longer reads) -> fail. Zero files read is
    // not "every file is packaged". ---
    {
        const dir = buildRepo(makeCaseDir(), { copiedRootFiles: [] });
        const res = runCheck(dir);
        const out = `${res.stdout}${res.stderr}`;
        if (res.status === 0 || !out.includes('no root-file copy pattern')) {
            console.error('FAIL: check-task-list.js passed although it read no root-file copy pattern from webpack.config.js.');
            console.error(`status=${res.status}`, out);
            failed = true;
        } else {
            console.log('OK: exits non-zero when no root-file copy pattern can be read from webpack.config.js.');
        }
    }

    // --- Case 11: one npm entry lists every task under `directories:` -> exit 0.
    // The tasks share a single entry so `group-by: dependency-name` can open one
    // PR per dependency across all of them; that form must read as complete. ---
    {
        const dir = buildRepo(makeCaseDir(), { dependabotForm: 'directories' });
        const res = runCheck(dir);
        const out = `${res.stdout}${res.stderr}`;
        if (res.status !== 0 || !out.includes('all hand-maintained task lists agree')) {
            console.error('FAIL: check-task-list.js did not accept one dependabot.yml entry listing every task under directories:.');
            console.error(`status=${res.status}`, out);
            failed = true;
        } else {
            console.log('OK: exits 0 when one dependabot.yml npm entry lists every task under directories:.');
        }
    }

    // --- Case 12: the `directories:` list is missing a task -> fail. ---
    {
        const dir = buildRepo(makeCaseDir(), { dependabotForm: 'directories', dependabotTasks: CANONICAL.slice(1) });
        const res = runCheck(dir);
        const out = `${res.stdout}${res.stderr}`;
        if (res.status === 0 || !out.includes('dependabot.yml')) {
            console.error('FAIL: check-task-list.js did not flag a dependabot.yml directories: list missing a task.');
            console.error(`status=${res.status}`, out);
            failed = true;
        } else {
            console.log('OK: exits non-zero when the dependabot.yml directories: list is missing a task.');
        }
    }

    // --- Cases 13-15: README.md does not name an input in the section of its own
    // task -> fail, naming the task and the input. Another section that names it,
    // before or after, does not count, and neither does a missing section. ---
    for (const [what, betaSection, expected] of [
        ['does not name an input', '### `BetaV1@1` — A task\n\n| `first` | — |\n', `\`BetaV1@1\`' does not name these inputs: ["second"]`],
        ['names an input only without backticks', '### `BetaV1@1` — A task\n\n| `first` | second |\n', `\`BetaV1@1\`' does not name these inputs: ["second"]`],
        ['has no section for a task', '### `BetaV1@2` — A task\n\n| `first` | `second` |\n', "no section '### `BetaV1@1`' for Tasks/Beta/BetaV1"],
    ]) {
        const full = (name) => `### \`${name}@1\` — A task\n\n| \`first\` | \`second\` |\n`;
        const dir = buildRepo(makeCaseDir(), { readme: `${full('AlphaV1')}\n${betaSection}\n${full('GammaV1')}` });
        const res = runCheck(dir);
        const out = `${res.stdout}${res.stderr}`;
        if (res.status === 0 || !out.includes(expected) || (out.match(/FAIL/g) || []).length !== 1) {
            console.error(`FAIL: check-task-list.js did not flag exactly the README.md section that ${what}.`);
            console.error(`status=${res.status}`, out);
            failed = true;
        } else {
            console.log(`OK: exits non-zero when README.md ${what}.`);
        }
    }
} finally {
    fs.rmSync(scratchDir, { recursive: true, force: true });
}

if (failed) {
    console.error('\ncheck-task-list.js self-test: FAILED.');
    process.exit(1);
}
console.log('check-task-list.js self-test: all cases passed.');
