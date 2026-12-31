#!/usr/bin/env node
// Self-test for check-per-file-coverage.js: exercises the REAL exported
// evaluate() (no mocks of the subject) across every branch — pass, a file below
// each of the three floors, an exception file below its own floor, a stale
// exception that now clears the floor, a dangling exception whose file vanished,
// the exempt-in-range case and a summary without files — plus a sanity check
// that the live EXCEPTIONS map is well-formed. A silent bug here would let a
// fully unexercised module slip under the per-file gate that issue #590 added.

const { evaluate, LINES_FLOOR, FUNCTIONS_FLOOR, BRANCHES_FLOOR, EXCEPTIONS } = require('./check-per-file-coverage.js');

let failed = false;
function check(name, cond, extra) {
    if (cond) {
        console.log(`OK: ${name}`);
    } else {
        console.error(`FAIL: ${name}`);
        if (extra !== undefined) console.error(extra);
        failed = true;
    }
}

const TASK = 'Tasks/Foo/FooV1';
// file rel + metrics helper, always task-scoped like the real coverage keys.
// funcsPct/branchPct default to 100 so the cases that only care about lines never
// trip the functions/branches floors.
const f = (rel, pct, covered = 1, total = 1, funcsPct = 100, branchPct = 100) => ({
    rel: `${TASK}/${rel}`,
    pct, covered, total,
    funcsPct, funcsCovered: 1, funcsTotal: 1,
    branchPct, branchCovered: 1, branchTotal: 1,
});
const ex = (rel, floor, note = 'test') => ({ [`${TASK}/${rel}`]: { floor, note } });
const run = (files, exceptions = {}) =>
    evaluate({ taskRel: TASK, files, linesFloor: LINES_FLOOR, functionsFloor: FUNCTIONS_FLOOR, branchesFloor: BRANCHES_FLOOR, exceptions });

// --- Case 1: every file at or above the floors, no exceptions -> no failures. ---
{
    const { failures } = run([f('src/a.js', 95), f('src/b.js', LINES_FLOOR, 8, 10, FUNCTIONS_FLOOR, BRANCHES_FLOOR)]);
    check('clean tree yields no failures', failures.length === 0, failures);
}

// --- Case 2: a non-exception file below the floor -> one floor failure. ---
{
    const { failures } = run([f('src/a.js', 95), f('src/thin.js', 10, 3, 30)]);
    check(
        'non-exception file below floor fails',
        failures.length === 1 && failures[0].includes('thin.js') && failures[0].includes(`${LINES_FLOOR}% per-file floor`),
        failures,
    );
}

// --- Case 3: an exception file below its OWN floor -> failure. ---
{
    const { failures } = run([f('src/legacy.js', 5, 1, 20)], ex('src/legacy.js', 20));
    check(
        'exception file below its own floor fails',
        failures.length === 1 && failures[0].includes('legacy.js') && failures[0].includes('exception floor 20%'),
        failures,
    );
}

// --- Case 4: a stale exception (now clears the floor) -> failure. ---
{
    const { failures } = run([f('src/legacy.js', 91, 20, 22)], ex('src/legacy.js', 20));
    check(
        'stale exception (now above the floor) fails and asks for removal',
        failures.length === 1 && failures[0].includes('legacy.js') && failures[0].includes('stale entry'),
        failures,
    );
}

// --- Case 5: a dangling exception whose file is absent -> failure. ---
{
    const { failures } = run([f('src/a.js', 95)], ex('src/legacy.js', 20));
    check(
        'dangling exception (file absent) fails',
        failures.length === 1 && failures[0].includes('dangling entry'),
        failures,
    );
}

// --- Case 6: exception file within [floor, LINES_FLOOR) -> exempt, no failure. ---
{
    const { failures, oks } = run([f('src/legacy.js', 24, 8, 34)], ex('src/legacy.js', 20));
    check(
        'exception file in range is exempt (no failure)',
        failures.length === 0 && oks.some((x) => x.startsWith('exempt') && x.includes('legacy.js')),
        { failures, oks },
    );
}

// --- Case 7: exceptions for OTHER tasks are ignored for this task. ---
{
    const exceptions = {
        ...ex('src/legacy.js', 20),
        'Tasks/Bar/BarV1/src/other.js': { floor: 10, note: 'other task' },
    };
    const { failures } = run([f('src/a.js', 95), f('src/legacy.js', 24, 8, 34)], exceptions);
    check('other-task exceptions are neither enforced nor reported dangling here', failures.length === 0, failures);
}

// --- Case 8: just below the lines floor fails, whatever the file is called. ---
{
    const { failures } = run([f('src/a.js', LINES_FLOOR - 0.1, 799, 1000)]);
    check('a file just below the lines floor fails', failures.length === 1 && failures[0].includes(`${LINES_FLOOR}% per-file floor`), failures);
}

// --- Case 9 (#777): lines clear the floor but functions do not -> one failure
// that names functions, not lines. ---
{
    const { failures } = run([f('src/critical.js', 95, 19, 20, FUNCTIONS_FLOOR - 10, 100)]);
    check(
        'file below the functions floor (lines OK) fails on functions',
        failures.length === 1 && failures[0].includes('critical.js') && failures[0].includes(`${FUNCTIONS_FLOOR}% per-file functions floor`),
        failures,
    );
}

// --- Case 10 (#777): the same for branches. ---
{
    const { failures } = run([f('src/critical.js', 95, 19, 20, 100, BRANCHES_FLOOR - 10)]);
    check(
        'file below the branches floor (lines/functions OK) fails on branches',
        failures.length === 1 && failures[0].includes('critical.js') && failures[0].includes(`${BRANCHES_FLOOR}% per-file branches floor`),
        failures,
    );
}

// --- Case 11 (#777): below all three floors -> one failure per metric, not just
// the first. ---
{
    const { failures } = run([f('src/critical.js', 30, 3, 10, 30, 30)]);
    check(
        'file below lines, functions and branches reports all three',
        failures.length === 3
        && failures.some((x) => x.includes('% per-file floor'))
        && failures.some((x) => x.includes('per-file functions floor'))
        && failures.some((x) => x.includes('per-file branches floor')),
        failures,
    );
}

// --- Case 12: an exception covers all three floors. ---
{
    const { failures, oks } = run([f('src/thin.js', 75, 15, 20, 5, 5)], ex('src/thin.js', 70));
    check(
        'exception file is not additionally failed on functions/branches',
        failures.length === 0 && oks.some((x) => x.startsWith('exempt') && x.includes('thin.js')),
        { failures, oks },
    );
}

// --- Case 12b: a summary that names no file -> failure, not "all files pass". ---
{
    const { failures } = run([]);
    check('a summary without files fails', failures.length === 1 && failures[0].includes('names no file'), failures);
}

// --- Case 13: the live EXCEPTIONS map is well-formed. ---
{
    const entries = Object.entries(EXCEPTIONS);
    const wellFormed = entries.length > 0 && entries.every(([k, v]) =>
        /^Tasks\/[^/]+\/[^/]+\/src\/.+\.js$/.test(k)
        && typeof v.floor === 'number' && v.floor >= 0 && v.floor < LINES_FLOOR
        && typeof v.note === 'string' && v.note.length > 0);
    check('live EXCEPTIONS entries are well-formed (task-scoped .js path, floor below LINES_FLOOR, has note)', wellFormed, EXCEPTIONS);
}

if (failed) {
    console.error('\ncheck-per-file-coverage.js self-test: FAILED.');
    process.exit(1);
}
console.log('check-per-file-coverage.js self-test: all cases passed.');
