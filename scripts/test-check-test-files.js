#!/usr/bin/env node
// Self-test for check-test-files.js: runs its checkTask() over small synthetic
// tasks. A bug in it fails open, because a scenario that never runs stays green.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { checkTask } = require('./check-test-files.js');

const scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-test-files-selftest-'));
const SCRIPTS = { test: 'npm run compile:all && mocha --timeout 10000 Tests/L0.ts', 'test:smoke': 'mocha Tests/SmokeL0.ts' };
let failed = false;
let counter = 0;

// `files` maps a path under Tests/ to its text; `expected` lists, per problem, a
// text it must contain.
function check(name, files, expected, scripts = SCRIPTS) {
    counter += 1;
    const dir = path.join(scratchDir, `task-${counter}`);
    for (const [file, text] of Object.entries(files)) {
        const target = path.join(dir, 'Tests', file);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, text);
    }
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts }));
    const { problems } = checkTask(dir);
    if (problems.length === expected.length && expected.every((e, i) => problems[i].includes(e))) {
        console.log(`OK: ${name}`);
    } else {
        console.error(`FAIL: ${name}`);
        console.error(problems);
        failed = true;
    }
}

const USED = {
    'L0.ts': "import './HelperL0';\npath.join(__dirname, './Plan/PlanSuccess.js');\nfor (const s of ['TableCase']) run(`${s}.js`);\n",
    'HelperL0.ts': '',
    'Plan/PlanSuccess.ts': 'path.join(__dirname, "./PlanSuccessL0.js");\n',
    'Plan/PlanSuccessL0.ts': "import { x } from '../shared';\n",
    'shared.ts': '',
    'TableCase.ts': '',
    'SmokeL0.ts': '// started by a second script\n',
    'types.d.ts': '',
    'notes.md': '',
};

try {
    check('a tree in which every file is used passes', USED, []);
    check('a scenario and its driver that nothing starts are both reported',
        { ...USED, 'Plan/PlanOci.ts': "'./PlanOciL0.js'", 'Plan/PlanOciL0.ts': '' },
        ['Tests/Plan/PlanOci.ts is used by no suite', 'Tests/Plan/PlanOciL0.ts is used by no suite']);
    check('a scenario that starts the driver of another one leaves its own unused',
        { ...USED, 'TableCase.ts': "'./Plan/PlanSuccessL0.js'", 'TableCaseL0.ts': '' },
        ['Tests/TableCaseL0.ts is used by no suite']);
    check('a name that is only part of a longer one, or not quoted, does not count',
        { ...USED, 'Plan/Success.ts': '', 'shared.ts': '// see Success for the other case\n' },
        ['Tests/Plan/Success.ts is used by no suite']);
    check('two files with one name are reported',
        { ...USED, 'Apply/PlanSuccess.ts': '' },
        ['have the same name', 'is used by no suite']);
    check('a task whose scripts name no suite is reported', USED, ['no script in package.json names a suite'], { test: 'mocha' });
    check('a suite that no script names is reported',
        USED, ['Tests/SmokeL0.ts is used by no suite'], { test: 'mocha Tests/L0.ts' });
} finally {
    fs.rmSync(scratchDir, { recursive: true, force: true });
}

if (failed) {
    console.error('\ncheck-test-files.js self-test: FAILED.');
    process.exit(1);
}
console.log('check-test-files.js self-test: all cases passed.');
