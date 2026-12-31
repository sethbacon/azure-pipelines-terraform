import ma = require('azure-pipelines-task-lib/mock-answer');
import tmrm = require('azure-pipelines-task-lib/mock-run');
import path = require('path');
import os = require('os');
import fs = require('fs');

const tp = path.join(__dirname, '..', 'src', 'index.js');
const tr: tmrm.TaskMockRunner = new tmrm.TaskMockRunner(tp);

const testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tpc-recorded-'));
process.on('exit', () => fs.rmSync(testDir, { recursive: true, force: true }));
fs.mkdirSync(path.join(testDir, 'policies'), { recursive: true });
const planFile = path.join(testDir, 'plan.json');
fs.writeFileSync(planFile, '{}');
const policyDir = path.join(testDir, 'policies');

tr.setInput('engine', 'opa');
tr.setInput('inputFile', planFile);
tr.setInput('policySource', 'path');
tr.setInput('policyPath', policyDir);
tr.setInput('publishTestResults', 'false');

// Another opa is first on PATH; only the recorded one has an answer (#1393).
const opaPath = path.join(testDir, 'opa');
fs.writeFileSync(opaPath, '');
process.env.POLICYAGENTLOCATION = opaPath;
const a: ma.TaskLibAnswers = {
    which: { opa: '/elsewhere/opa' },
    checkPath: { '/elsewhere/opa': true },
    exec: {
        [`${opaPath} exec --decision terraform/deny --bundle ${policyDir} ${planFile}`]: {
            code: 0,
            stdout: JSON.stringify({ result: [{ path: planFile, result: [] }] })
        }
    }
};
tr.setAnswers(a);
tr.run();
