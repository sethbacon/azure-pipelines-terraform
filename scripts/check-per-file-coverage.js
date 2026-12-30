#!/usr/bin/env node
// Per-file coverage floors for a single task.
//
// WHY: each task's .nycrc.json enforces only TASK-WIDE average thresholds. An
// average lets a security-critical module sit at ~0% real coverage as long as
// well-covered siblings pull the blended number over the bar — exactly how
// TerraformInstallerV1's gpg-verifier.ts (exercised only through mocks) hid
// under an otherwise-green gate (issue #590). This gate holds every file to
// floors of its own, with an explicit, reviewed exceptions map.
//
// ONE SET OF FLOORS FOR EVERY FILE. Stricter floors used to apply only to a
// hand-kept list of security-critical files, and everything else needed 60% of
// its lines and nothing more. That list was always behind the code: five rounds
// added files it had missed (#655, #755, #776, #880 and #1396), and 15 of its
// entries named files that had moved to a shared package. Every file clears the
// stricter floors today, so they apply to all of them and there is no list to
// keep.
//
// HOW IT RUNS: wired as each task's `posttest:coverage` npm script, so it fires
// automatically right after `npm run test:coverage` (which CI runs per task) and
// reads that task's coverage/coverage-summary.json (nyc's json-summary reporter,
// added to every .nycrc.json). It identifies the current task from the working
// directory, so no per-task list lives here.
//
// Usage: node <repo>/scripts/check-per-file-coverage.js   (cwd = the task dir)
//
// The classification logic is the pure, exported evaluate() below; main() only
// does IO (read summary, resolve the task, exit). scripts/test-check-per-file-
// coverage.js exercises evaluate() directly.

const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..');

// Lines alone are not enough (issue #777): a single happy-path call can hit every
// line of a file and never enter an error branch, an OS-specific path or an
// unused helper. The floors are below today's lowest file (lines 85%, functions
// 73%, branches 50%), so they catch a collapse without churning on thin files.
const LINES_FLOOR = 80;
const FUNCTIONS_FLOOR = 50;
const BRANCHES_FLOOR = 50;

// Files allowed below LINES_FLOOR, each with its own (lower) minimum so a listed
// file still cannot silently collapse to zero. An exception covers all three
// floors. Keys are repo-relative paths to the INSTRUMENTED file (the compiled .js
// nyc measures). Keep this map tiny and justified — every entry is reviewed, and
// the gate FAILS a stale entry (see evaluate) so exceptions cannot outlive their
// reason.
//
//   floor: the per-file lines minimum for this file (0 = exercised-incidentally
//          / nothing-meaningful-to-cover; a positive value still guards against
//          regression below the level reached today).
const EXCEPTIONS = {
    // STRUCTURAL — digest-schema.ts is the shared plan/apply digest CONTRACT
    // (byte-identical copy in src/tab/, gated by check-shared-modules.js). It is
    // almost entirely TypeScript type declarations that compile away; the single
    // remaining executable line is a schema-version constant with no branch or
    // behavior to unit-test. Permanent, low-value-to-cover exception.
    'Tasks/TerraformTask/TerraformTaskV5/src/results/digest-schema.js': {
        floor: 0,
        note: 'types-only shared contract; nothing meaningful to unit-test',
    },
};

// Pure classifier. Inputs:
//   taskRel      — repo-relative task dir, e.g. 'Tasks/Foo/FooV1'
//   files        — [{ rel, pct, covered, total, funcsPct, funcsCovered,
//                  funcsTotal, branchPct, branchCovered, branchTotal }] for this
//                  task's instrumented files
//   linesFloor, functionsFloor, branchesFloor — the floors of every file that
//                  has no exception
//   exceptions   — the repo-global EXCEPTIONS map (filtered to taskRel internally)
// Returns { failures: string[], oks: string[] } — failures non-empty means fail.
function evaluate({ taskRel, files, linesFloor, functionsFloor, branchesFloor, exceptions }) {
    const taskExceptions = Object.fromEntries(
        Object.entries(exceptions).filter(([file]) => file.startsWith(`${taskRel}/`)),
    );
    const seenExceptions = new Set();
    const failures = [];
    const oks = [];

    // Having measured nothing is not the same as every file being covered.
    if (files.length === 0) {
        failures.push(`${taskRel}: the coverage summary names no file.`);
    }

    for (const { rel, pct, covered, total, funcsPct, funcsCovered, funcsTotal, branchPct, branchCovered, branchTotal } of files) {
        const exception = taskExceptions[rel];
        if (exception) {
            seenExceptions.add(rel);
            if (pct < exception.floor) {
                failures.push(
                    `${rel}: lines ${pct}% is below its exception floor ${exception.floor}% (${covered}/${total}).`,
                );
            } else if (pct >= linesFloor) {
                failures.push(
                    `${rel}: lines ${pct}% now clears the ${linesFloor}% floor — ` +
                    `remove its stale entry from EXCEPTIONS in scripts/check-per-file-coverage.js (${exception.note}).`,
                );
            } else {
                oks.push(`exempt ${rel}: ${pct}% >= floor ${exception.floor}% (${exception.note})`);
            }
            continue;
        }
        const fileFailures = [];
        if (pct < linesFloor) {
            fileFailures.push(
                `${rel}: lines ${pct}% is below the ${linesFloor}% per-file floor (${covered}/${total}). ` +
                'Add tests, or add a reviewed entry to EXCEPTIONS in scripts/check-per-file-coverage.js.',
            );
        }
        if (funcsPct < functionsFloor) {
            fileFailures.push(
                `${rel}: functions ${funcsPct}% is below the ${functionsFloor}% per-file functions floor (${funcsCovered}/${funcsTotal}). ` +
                'Add tests that call the uncovered function(s).',
            );
        }
        if (branchPct < branchesFloor) {
            fileFailures.push(
                `${rel}: branches ${branchPct}% is below the ${branchesFloor}% per-file branches floor (${branchCovered}/${branchTotal}). ` +
                'Add tests that exercise the uncovered branch(es).',
            );
        }
        if (fileFailures.length) {
            failures.push(...fileFailures);
        } else {
            oks.push(`OK ${rel}: ${pct}%`);
        }
    }

    // A listed exception whose file no longer appears (renamed/removed/excluded)
    // is dead weight — fail so the map stays honest.
    for (const rel of Object.keys(taskExceptions)) {
        if (!seenExceptions.has(rel)) {
            failures.push(
                `${rel}: listed in EXCEPTIONS but not present in this task's coverage summary — ` +
                'remove the dangling entry from scripts/check-per-file-coverage.js.',
            );
        }
    }

    return { failures, oks };
}

function toRepoRel(absPath) {
    return path.relative(repoRoot, absPath).split(path.sep).join('/');
}

// Turn a nyc coverage-summary.json object into evaluate()'s `files` array.
function filesFromSummary(summary) {
    const files = [];
    for (const [absFile, metrics] of Object.entries(summary)) {
        if (absFile === 'total') continue;
        files.push({
            rel: toRepoRel(absFile),
            pct: metrics.lines.pct,
            covered: metrics.lines.covered,
            total: metrics.lines.total,
            funcsPct: metrics.functions.pct,
            funcsCovered: metrics.functions.covered,
            funcsTotal: metrics.functions.total,
            branchPct: metrics.branches.pct,
            branchCovered: metrics.branches.covered,
            branchTotal: metrics.branches.total,
        });
    }
    return files;
}

function main() {
    const taskRel = toRepoRel(process.cwd());
    const summaryPath = path.join(process.cwd(), 'coverage', 'coverage-summary.json');

    if (!fs.existsSync(summaryPath)) {
        console.error(
            `check-per-file-coverage: no coverage summary at ${summaryPath}. ` +
            'Ensure .nycrc.json includes the "json-summary" reporter and this runs after test:coverage.',
        );
        process.exit(1);
    }

    const summary = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));
    const { failures, oks } = evaluate({
        taskRel,
        files: filesFromSummary(summary),
        linesFloor: LINES_FLOOR,
        functionsFloor: FUNCTIONS_FLOOR,
        branchesFloor: BRANCHES_FLOOR,
        exceptions: EXCEPTIONS,
    });

    for (const line of oks) console.log(`  ${line}`);

    if (failures.length) {
        console.error(`\ncheck-per-file-coverage: FAILED for ${taskRel}:`);
        for (const f of failures) console.error(`  FAIL ${f}`);
        process.exit(1);
    }
    console.log(`check-per-file-coverage: all files in ${taskRel} meet the per-file floors.`);
}

module.exports = { evaluate, LINES_FLOOR, FUNCTIONS_FLOOR, BRANCHES_FLOOR, EXCEPTIONS };

if (require.main === module) {
    main();
}
