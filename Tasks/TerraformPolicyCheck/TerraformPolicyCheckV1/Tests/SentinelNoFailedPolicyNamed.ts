import ma = require('azure-pipelines-task-lib/mock-answer');
import tmrm = require('azure-pipelines-task-lib/mock-run');
import path = require('path');
import os = require('os');
import fs = require('fs');

const tp = path.join(__dirname, '..', 'src', 'index.js');
const tr: tmrm.TaskMockRunner = new tmrm.TaskMockRunner(tp);

const testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tpc-sentinel-unnamed-'));
process.on('exit', () => fs.rmSync(testDir, { recursive: true, force: true }));
fs.writeFileSync(path.join(testDir, 'cost.sentinel'), '');
const planFile = path.join(testDir, 'plan.json');
fs.writeFileSync(planFile, '{}');

tr.setInput('engine', 'sentinel');
tr.setInput('inputFile', planFile);
tr.setInput('policySource', 'path');
tr.setInput('policyPath', testDir);
tr.setInput('defaultEnforcementLevel', process.env.LEVEL!);
tr.setInput('overrideSoftMandatory', 'true');
tr.setInput('publishTestResults', 'false');

const sentinelPath = '/usr/bin/sentinel';
const a: ma.TaskLibAnswers = {
    which: { sentinel: sentinelPath },
    checkPath: { [sentinelPath]: true },
    exec: {
        // What Sentinel 0.41.1 does for `main = rule {` and for `main = undefined`.
        [`${sentinelPath} apply`]: process.env.POLICY === 'unreadable'
            ? { code: 1, stdout: "Error parsing policy: cost.sentinel:1:15: expected operand, found 'EOF'\n" }
            : { code: 2, stdout: "cost.sentinel - Result value was 'undefined'.\n" },
    },
};
tr.setAnswers(a);
tr.run();
