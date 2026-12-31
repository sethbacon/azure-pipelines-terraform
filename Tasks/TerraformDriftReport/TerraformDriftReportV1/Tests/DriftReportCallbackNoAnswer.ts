import tmrm = require('azure-pipelines-task-lib/mock-run');
import path = require('path');
import os = require('os');
import fs = require('fs');
import { resolveRejectUnauthorized, resolveFailOnCallbackError } from '../src/callback';
import { HttpPreflightError } from '../src/https-client';

const tp = path.join(__dirname, '..', 'src', 'index.js');
const tr: tmrm.TaskMockRunner = new tmrm.TaskMockRunner(tp);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdr-cb-no-answer-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
const planFile = path.join(dir, 'plan.json');
fs.writeFileSync(
    planFile,
    JSON.stringify({
        resource_changes: [
            { address: 'aws_instance.new', change: { actions: ['create'], before: null, after: { ami: 'ami-1' } } },
        ],
    }),
);

tr.setInput('planJsonFile', planFile);
tr.setInput('includeModuleProvenance', 'false');
tr.setInput('failOnDrift', 'false');
tr.setInput('callbackUrl', 'https://tsm.example.com/drift');
tr.setInput('callbackToken', 'super-secret-callback-token');
tr.setInput('rejectUnauthorized', 'true');
tr.setInput('failOnCallbackError', process.env.FAIL_ON_CALLBACK_ERROR!);

// The transport throws, as it does when no answer comes, or before it sends anything
// when the URL or the proxy setting is wrong.
const fail = async () => {
    throw process.env.CALLBACK_ERROR === 'preflight' ? new HttpPreflightError('wrong URL', undefined) : new Error('socket hang up');
};
tr.registerMock('./callback', {
    postJson: fail,
    postJsonWithRetry: fail,
    truncateBody: (body: string) => body,
    resolveRejectUnauthorized,
    resolveFailOnCallbackError,
});

tr.run();
