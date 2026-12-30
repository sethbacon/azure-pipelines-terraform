import ma = require('azure-pipelines-task-lib/mock-answer');
import tmrm = require('azure-pipelines-task-lib/mock-run');
import path = require('path');
import os = require('os');
import fs = require('fs');

const tp = path.join(__dirname, '..', 'src', 'index.js');
const tr: tmrm.TaskMockRunner = new tmrm.TaskMockRunner(tp);

const testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tpc-checkout-fail-'));
process.on('exit', () => fs.rmSync(testDir, { recursive: true, force: true }));
process.env.AGENT_TEMPDIRECTORY = testDir;
const planFile = path.join(testDir, 'plan.json');
fs.writeFileSync(planFile, '{}');
const cloneDir = path.join(testDir, 'policy-repo-fixed-uuid');
tr.registerMock('crypto', { randomUUID: () => 'fixed-uuid' });

const sha = '0123456789abcdef0123456789abcdef01234567';
tr.setInput('engine', 'opa');
tr.setInput('inputFile', planFile);
tr.setInput('policyAgentPath', '/usr/bin/opa');
tr.setInput('policySource', 'gitUrl');
tr.setInput('policyRepoUrl', 'https://github.com/example/policies');
tr.setInput('policyRepoRef', sha);
tr.setInput('publishTestResults', 'false');

const gitPath = '/usr/bin/git';
const a: ma.TaskLibAnswers = {
    which: { git: gitPath },
    checkPath: { [gitPath]: true, '/usr/bin/opa': true },
    exec: {
        [`${gitPath} clone --no-checkout -- https://github.com/example/policies ${cloneDir}`]: { code: 0, stdout: 'Cloning...' },
        [`${gitPath} -C ${cloneDir} checkout ${sha}`]: { code: 128, stdout: '', stderr: `fatal: unable to read tree (${sha})` },
    },
};
tr.setAnswers(a);
tr.run();
