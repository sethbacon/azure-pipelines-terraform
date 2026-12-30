#!/usr/bin/env node
// Meta-check for the task-list surfaces that are still HAND-MAINTAINED because
// they carry per-task metadata that cannot be derived from a directory scan:
//   - azure-devops-extension.json's `contributions` array (the task
//     contributions the packaged .vsix actually registers)
//   - .github/workflows/release.yml's per-task 'Generate SBOM for <Task>' steps
//   - .github/dependabot.yml's per-task npm `directory:` entries
//   - .github/workflows/unit-test.yml's per-task 'Build and Test <Task>'
//     jobs (each sets `working-directory: Tasks/<Family>/<Task>` under its
//     `defaults: run:`)
// A forgotten entry in any one of them fails silently (a task added without a
// contribution never appears in the ADO task picker, one missing an SBOM step
// ships unattested, one missing a dependabot entry never gets dependency
// updates, one missing a unit-test job never runs its tests in CI). This
// script parses all four plus the actual Tasks/*/*/ directory listing and
// asserts they agree.
//
// The other consumers of the task list — scripts/check-versions.js,
// scripts/check-minor-bumps.js, and package.json's deps/deps:prune/compile
// build steps — used to be hand-maintained too and were cross-checked here.
// They now DERIVE the list at runtime from the same Tasks/*/*/task.json scan
// (via scripts/lib/task-dirs.js and scripts/for-each-task.js), so they can no
// longer drift and are intentionally no longer cross-checked here (issue #502).
//
// release.yml's sbom-and-sign job also hand-maintains a SECOND per-task
// surface alongside the 'Generate SBOM for <Task>' steps already cross-checked
// above (via taskDirsFromReleaseSbom): a matching 'Attest SBOM (<Task>) for
// VSIX' step. A task added with a Generate step but no Attest step would ship
// an unattested SBOM with the task-dir check above still green (issue #630).
// checkSbomAttestParity() below closes that gap by asserting the two step
// lists name the exact same set of tasks (by their step-name suffix, since the
// Attest step names carry no `cd Tasks/...` line to key off of).
//
// One pair of hand-maintained lists here is not a task list at all, and is
// checked for the same reason: webpack.config.js's copy patterns decide what
// is composed into build/, and azure-devops-extension.json decides what tfx
// then packages from it. checkRootFilesArePackaged() asserts that every root
// file the first copies is named by the second.
//
// README.md is the reference users read for a task's inputs, and it is written
// by hand as well. checkReadmeNamesEveryInput() asserts that the section of each
// task names every input its task.json declares: seven inputs, among them two
// that make cache verification stricter, had been missing from it.

const fs = require('fs');
const path = require('path');
const { discoverTaskDirs } = require('./lib/task-dirs.js');

const repoRoot = path.resolve(__dirname, '..');

function readText(relPath) {
    return fs.readFileSync(path.join(repoRoot, relPath), 'utf8');
}

// azure-devops-extension.json: every contribution of type
// 'ms.vss-distributed-task.task' names a task dir via properties.name.
// Two contribution ids may legitimately point at the SAME task dir (the
// legacy 'custom-terraform-release-task' id is a cosmetic carryover targeting
// the same TerraformTaskV5 folder as any newer id would — see CLAUDE.md's
// task.json schema notes), so compare the deduplicated set of dirs, not the
// contribution count.
function taskDirsFromExtensionManifest() {
    const manifest = JSON.parse(readText('azure-devops-extension.json'));
    const dirs = (manifest.contributions || [])
        .filter((c) => c.type === 'ms.vss-distributed-task.task')
        .map((c) => c.properties && c.properties.name)
        .filter(Boolean);
    return [...new Set(dirs)].sort();
}

// .github/workflows/release.yml: the sbom-and-sign job has one 'Generate SBOM
// for <Task>' step per task, each running `cd Tasks/<Family>/<Task>` before its
// `npm ci`/cyclonedx scan. The 'Generate SBOM for tab' step scans the repo-root
// bundle and has no `cd Tasks/...` line, so keying off `cd Tasks/...` naturally
// excludes it (and any future non-task SBOM step).
function taskDirsFromReleaseSbom() {
    const text = readText('.github/workflows/release.yml');
    const re = /cd (Tasks\/\S+)/g;
    const dirs = [];
    let m;
    while ((m = re.exec(text))) {
        dirs.push(m[1]);
    }
    return dirs.sort();
}

// .github/dependabot.yml: a task is covered either by its own npm update entry
// (`directory: "/Tasks/<Family>/<Task>"`) or as an item of an entry's
// `directories:` list, the form the tasks share so `group-by: dependency-name`
// can open one PR per dependency across all of them. The github-actions and
// root-npm entries use `directory: "/"`, so filtering to /Tasks/ paths selects
// exactly the tasks (and ignores the non-task ecosystems). The leading slash is
// dropped to match the Tasks/... form every other source uses.
function taskDirsFromDependabot() {
    const text = readText('.github/dependabot.yml');
    const dirs = [];
    const re = /directory:\s*"(\/Tasks\/[^"]+)"/g;
    let m;
    while ((m = re.exec(text))) {
        dirs.push(m[1]);
    }
    // A `directories:` list runs until the first line indented no deeper than
    // the key itself; only its items count, so a quoted /Tasks/ path elsewhere
    // in the file is not mistaken for coverage.
    let listIndent = -1;
    for (const line of text.split(/\r?\n/)) {
        const key = line.match(/^(\s*)directories:\s*$/);
        if (key) {
            listIndent = key[1].length;
            continue;
        }
        if (listIndent < 0 || line.trim() === '' || /^\s*#/.test(line)) continue;
        const item = line.match(/^(\s*)-\s*"(\/Tasks\/[^"]+)"\s*$/);
        if (item && item[1].length > listIndent) {
            dirs.push(item[2]);
        } else if (line.match(/^(\s*)/)[1].length <= listIndent || !/^\s*-/.test(line)) {
            listIndent = -1;
        }
    }
    return dirs.map((d) => d.replace(/^\//, '')).sort();
}

// .github/workflows/unit-test.yml: each per-task 'Build and Test <Task>' job
// sets `working-directory: Tasks/<Family>/<Task>` under its `defaults: run:`
// block so its steps (npm ci, compile, test:coverage, ...) run inside that
// task's directory. The tab job (`build-and-test-tab`) and its required-check
// gate (`build-and-test-tab-gate`) have no `working-directory` override (they
// run at repo root), so keying off `working-directory: Tasks/...` naturally
// excludes them (and any future non-task job) exactly like the `cd Tasks/...`
// key excludes release.yml's non-task 'Generate SBOM for tab' step above.
// A task dir may legitimately have MORE than one job pointing at it (e.g.
// TerraformTaskV5's real-terraform smoke-test job, `build-and-test-v5-smoke`,
// alongside its main `build-and-test-v5` job, #719) -- mirrors the extension
// manifest's own "two contribution ids, one task dir" dedup above, so compare
// the deduplicated set of dirs, not the raw occurrence count.
function taskDirsFromUnitTestJobs() {
    const text = readText('.github/workflows/unit-test.yml');
    const re = /working-directory:\s*(Tasks\/\S+)/g;
    const dirs = [];
    let m;
    while ((m = re.exec(text))) {
        dirs.push(m[1]);
    }
    return [...new Set(dirs)].sort();
}

// .github/workflows/release.yml: the sbom-and-sign job's 'Generate SBOM for
// <Name>' step names, in file order, including the non-task 'Generate SBOM for
// tab' step (unlike taskDirsFromReleaseSbom above, which keys off `cd
// Tasks/...` and so naturally excludes it, this list is compared against the
// Attest step names below, which also include a 'tab' entry).
function sbomGenerateNames() {
    const text = readText('.github/workflows/release.yml');
    const re = /- name: Generate SBOM for (.+)/g;
    const names = [];
    let m;
    while ((m = re.exec(text))) {
        names.push(m[1].trim());
    }
    return names.sort();
}

// .github/workflows/release.yml: the sbom-and-sign job's 'Attest SBOM (<Name>)
// for VSIX' step names.
function sbomAttestNames() {
    const text = readText('.github/workflows/release.yml');
    const re = /- name: Attest SBOM \(([^)]+)\) for VSIX/g;
    const names = [];
    let m;
    while ((m = re.exec(text))) {
        names.push(m[1].trim());
    }
    return names.sort();
}

// Asserts every 'Generate SBOM for <Name>' step has a matching 'Attest SBOM
// (<Name>) for VSIX' step and vice versa, so a task added to one but not the
// other (or a name typo between the two) fails the gate instead of shipping an
// unattested (or orphaned) SBOM.
function checkSbomAttestParity() {
    const generate = sbomGenerateNames();
    const attest = sbomAttestNames();
    if (setsEqual(generate, attest)) {
        console.log(`OK: release.yml 'Attest SBOM' steps match 'Generate SBOM' steps (${generate.length} entries).`);
        return true;
    }
    console.error("FAIL: release.yml 'Attest SBOM' steps do not match 'Generate SBOM' steps.");
    reportDiff("release.yml 'Attest SBOM' steps", attest, generate);
    return false;
}

// webpack.config.js: the CopyWebpackPlugin patterns that copy ONE root-level
// file each -- `{ from: "./NAME", to: "..." }` with nothing else in the braces.
// Directory patterns carry further keys (context, globOptions) and files under
// a subdirectory have a slash in `from`, so neither matches.
function rootFilesCopiedByWebpack() {
    const text = readText('webpack.config.js');
    const re = /\{\s*from:\s*"\.\/([^"/]+)",\s*to:\s*"[^"]*"\s*\}/g;
    const files = [];
    let m;
    while ((m = re.exec(text))) {
        files.push(m[1]);
    }
    return files.sort();
}

// azure-devops-extension.json: every path tfx packages a root file through --
// the listing body and licence under `content`, the icons, and `files`.
function pathsPackagedByExtensionManifest() {
    const manifest = JSON.parse(readText('azure-devops-extension.json'));
    const content = manifest.content || {};
    return [
        content.details && content.details.path,
        content.license && content.license.path,
        ...Object.values(manifest.icons || {}),
        ...(manifest.files || []).map((f) => f && f.path),
    ].filter((p) => typeof p === 'string');
}

// tfx packages what the manifest names and nothing else, so a root file that
// webpack copies into build/ and the manifest never names is composed and then
// left out of the .vsix. THIRD_PARTY_NOTICES.md was: the build copied it on
// every release and no package contained it. The manifest itself is exempt --
// tfx consumes it rather than packaging it.
function checkRootFilesArePackaged() {
    const copied = rootFilesCopiedByWebpack().filter((f) => f !== 'azure-devops-extension.json');
    if (copied.length === 0) {
        console.error(
            'FAIL: found no root-file copy pattern in webpack.config.js -- having read none, this check ' +
                'cannot say that every root file is packaged.',
        );
        return false;
    }
    const packaged = pathsPackagedByExtensionManifest();
    const unpackaged = copied.filter((f) => !packaged.includes(f));
    if (unpackaged.length === 0) {
        console.log(
            `OK: azure-devops-extension.json packages every root file webpack.config.js copies into build/ (${copied.length} files).`,
        );
        return true;
    }
    console.error('FAIL: azure-devops-extension.json does not package every root file webpack.config.js copies into build/.');
    console.error(
        `  not named by content, icons or files[]: ${JSON.stringify(unpackaged)} -- composed into build/, then left out of the .vsix`,
    );
    return false;
}

// README.md: the section of a task runs from its `### `Name@Major`` heading to the
// next heading of the same or a higher level. An input counts as documented when
// the section names it as `input`, in a table row or in a sentence.
function checkReadmeNamesEveryInput(taskDirs) {
    const readme = readText('README.md');
    let ok = true;
    let inputs = 0;
    for (const dir of taskDirs) {
        const task = JSON.parse(readText(`${dir}/task.json`));
        const heading = `### \`${task.name}@${task.version.Major}\``;
        const start = readme.indexOf(`\n${heading}`);
        if (start < 0) {
            console.error(`FAIL: README.md has no section '${heading}' for ${dir}.`);
            ok = false;
            continue;
        }
        const rest = readme.slice(start + 1 + heading.length);
        const end = rest.search(/^#{2,3} /m);
        const section = end < 0 ? rest : rest.slice(0, end);
        const names = (task.inputs || []).map((i) => i.name);
        inputs += names.length;
        const missing = names.filter((n) => !section.includes(`\`${n}\``));
        if (missing.length > 0) {
            console.error(`FAIL: README.md's section '${heading}' does not name these inputs: ${JSON.stringify(missing)}`);
            ok = false;
        }
    }
    if (ok) {
        console.log(`OK: README.md names every input of every task (${inputs} inputs).`);
    }
    return ok;
}

function setsEqual(a, b) {
    if (a.length !== b.length) return false;
    return a.every((v, i) => v === b[i]);
}

function reportDiff(label, actual, expected) {
    const missing = expected.filter((d) => !actual.includes(d));
    const extra = actual.filter((d) => !expected.includes(d));
    if (missing.length) console.error(`  ${label}: missing ${JSON.stringify(missing)}`);
    if (extra.length) console.error(`  ${label}: unexpected extra ${JSON.stringify(extra)}`);
}

const canonical = discoverTaskDirs(repoRoot);
console.log(`Discovered ${canonical.length} task directories under Tasks/: ${canonical.join(', ')}`);

const sources = {
    "azure-devops-extension.json 'contributions'": taskDirsFromExtensionManifest(),
    ".github/workflows/release.yml 'Generate SBOM' steps": taskDirsFromReleaseSbom(),
    ".github/dependabot.yml 'directory'/'directories' entries": taskDirsFromDependabot(),
    ".github/workflows/unit-test.yml 'working-directory' entries": taskDirsFromUnitTestJobs(),
};

let hasError = false;
for (const [label, dirs] of Object.entries(sources)) {
    if (!setsEqual(dirs, canonical)) {
        console.error(`FAIL: ${label} does not match the Tasks/ directory listing.`);
        reportDiff(label, dirs, canonical);
        hasError = true;
    } else {
        console.log(`OK: ${label} matches the Tasks/ directory listing (${dirs.length} tasks).`);
    }
}

if (!checkSbomAttestParity()) {
    hasError = true;
}

if (!checkRootFilesArePackaged()) {
    hasError = true;
}

if (!checkReadmeNamesEveryInput(canonical)) {
    hasError = true;
}

if (hasError) {
    process.exit(1);
}
console.log('check-task-list: all hand-maintained task lists agree.');
