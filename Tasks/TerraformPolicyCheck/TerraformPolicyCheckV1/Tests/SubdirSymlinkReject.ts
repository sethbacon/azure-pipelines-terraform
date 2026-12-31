import ma = require('azure-pipelines-task-lib/mock-answer');
import tmrm = require('azure-pipelines-task-lib/mock-run');
import path = require('path');
import os = require('os');
import fs = require('fs');

const tp = path.join(__dirname, '..', 'src', 'index.js');
const tr: tmrm.TaskMockRunner = new tmrm.TaskMockRunner(tp);

const testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tpc-subdir-link-'));
process.on('exit', () => fs.rmSync(testDir, { recursive: true, force: true }));
process.env.AGENT_TEMPDIRECTORY = testDir;
const planFile = path.join(testDir, 'plan.json');
fs.writeFileSync(planFile, '{}');

// The cloned repo holds `policies` as a link to a folder outside the clone.
const cloneDir = path.join(testDir, 'policy-repo-fixed-uuid');
const outside = path.join(testDir, 'outside');
fs.mkdirSync(cloneDir);
fs.mkdirSync(outside);
fs.symlinkSync(outside, path.join(cloneDir, 'policies'), 'junction');
tr.registerMock('crypto', { randomUUID: () => 'fixed-uuid' });

tr.setInput('engine', 'opa');
tr.setInput('inputFile', planFile);
tr.setInput('policyAgentPath', '/usr/bin/opa');
tr.setInput('policySource', 'gitUrl');
tr.setInput('policyRepoUrl', 'https://github.com/example/policies');
tr.setInput('policyRepoSubdir', 'policies');
tr.setInput('publishTestResults', 'false');

const gitPath = '/usr/bin/git';
const a: ma.TaskLibAnswers = {
    which: { git: gitPath },
    checkPath: { [gitPath]: true, '/usr/bin/opa': true },
    exec: {
        [`${gitPath} clone --depth 1 --branch main -- https://github.com/example/policies ${cloneDir}`]: { code: 0, stdout: 'Cloning...' },
    },
};
tr.setAnswers(a);
tr.run();
