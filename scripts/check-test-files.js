#!/usr/bin/env node
// Fails when a file under a task's Tests/ is used by no suite.
//
// WHY: a mock-runner scenario is a file of its own that a suite starts by path. A
// scenario without an `it` block looks like coverage and never runs:
// OCIOutputSuccess.ts was one, and another scenario started the driver of a
// different scenario, so its own was never loaded (#1396).
//
// HOW: starting from the suites that the task's package.json scripts give to
// mocha, follow every quoted name of another test file ('./x', 'Dir/X.js', or the
// bare 'X' of a table of scenarios) and report the files never reached. Names are
// compared without directory and extension, so two test files of one task must
// not share a name; the check fails on that instead of guessing.
//
// Usage: node scripts/check-test-files.js
// Self-test: scripts/test-check-test-files.js

const fs = require('fs');
const path = require('path');
const { discoverTaskDirs } = require('./lib/task-dirs.js');

function testFiles(taskDir) {
    return fs.readdirSync(path.join(taskDir, 'Tests'), { recursive: true })
        .map((f) => f.split(path.sep).join('/'))
        .filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts'))
        .sort();
}

// Returns the problems of one task; `taskDir` is absolute.
function checkTask(taskDir) {
    const files = testFiles(taskDir);
    const byName = new Map();
    const problems = [];
    for (const file of files) {
        const name = path.basename(file, '.ts');
        if (byName.has(name)) problems.push(`Tests/${file} and Tests/${byName.get(name)} have the same name.`);
        byName.set(name, file);
    }

    const scripts = Object.values(JSON.parse(fs.readFileSync(path.join(taskDir, 'package.json'), 'utf8')).scripts || {}).join('\n');
    const suites = files.filter((f) => new RegExp(`(^|\\s)Tests/${f.replace(/\./g, '\\.')}(\\s|$)`, 'm').test(scripts));
    if (suites.length === 0) {
        problems.push('no script in package.json names a suite under Tests/.');
        return { files, problems };
    }

    const reached = new Set(suites);
    const queue = [...suites];
    while (queue.length > 0) {
        const text = fs.readFileSync(path.join(taskDir, 'Tests', queue.pop()), 'utf8');
        for (const [, name] of text.matchAll(/['"`/]([\w.-]+?)(?:\.js|\.ts)?['"`]/g)) {
            const file = byName.get(name);
            if (file && !reached.has(file)) {
                reached.add(file);
                queue.push(file);
            }
        }
    }
    for (const file of files) {
        if (!reached.has(file)) problems.push(`Tests/${file} is used by no suite. Add the test that runs it, or delete the file.`);
    }
    return { files, problems };
}

function main() {
    const repoRoot = path.resolve(__dirname, '..');
    let failed = false;
    let total = 0;
    for (const dir of discoverTaskDirs(repoRoot)) {
        const { files, problems } = checkTask(path.join(repoRoot, dir));
        total += files.length;
        for (const problem of problems) {
            console.error(`FAIL: ${dir}: ${problem}`);
            failed = true;
        }
    }
    if (total === 0) {
        console.error('FAIL: found no test file under Tasks/.');
        failed = true;
    }
    if (failed) process.exit(1);
    console.log(`check-test-files: every one of the ${total} test files is used by a suite.`);
}

module.exports = { checkTask };

if (require.main === module) {
    main();
}
