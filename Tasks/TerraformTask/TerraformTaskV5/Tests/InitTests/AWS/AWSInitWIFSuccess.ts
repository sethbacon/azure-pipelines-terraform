import ma = require('azure-pipelines-task-lib/mock-answer');
import tmrm = require('azure-pipelines-task-lib/mock-run');
import path = require('path');
import fs = require('fs');
import os = require('os');
import { adoPackageMock } from '../../adoPackageMock';

// This scenario mocks crypto.randomUUID to a fixed value, which makes the
// credential temp-file paths deterministic across runs. writeSecretFile now
// refuses to overwrite an existing file (O_EXCL, #484), so point
// Agent.TempDirectory at a scrubbed per-scenario directory -- matching real
// agents, where Agent.TempDirectory is always set and job-purged.
const wifTempDir = path.join(os.tmpdir(), 'tf-wif-AWSInitWIFSuccess');
fs.rmSync(wifTempDir, { recursive: true, force: true });
fs.mkdirSync(wifTempDir, { recursive: true });
process.env['AGENT_TEMPDIRECTORY'] = wifTempDir;

let tp = path.join(__dirname, './AWSInitWIFSuccessL0.js');
let tr: tmrm.TaskMockRunner = new tmrm.TaskMockRunner(tp);

tr.setInput('provider', 'aws');
tr.setInput('command', 'init');
tr.setInput('workingDirectory', 'DummyWorkingDirectory');
tr.setInput('commandOptions', '');

tr.setInput('backendAuthSchemeAWS', 'WorkloadIdentityFederation');
tr.setInput('backendServiceAWS', 'AWS');
tr.setInput('backendAWSBucketName', 'DummyBucket');
tr.setInput('backendAWSKey', 'DummyKey');
tr.setInput('backendAWSRoleArn', 'arn:aws:iam::123456789012:role/MyBackendRole');
tr.setInput('backendAWSRegion', 'us-east-1');
tr.setInput('backendAWSSessionName', 'AzureDevOps-Terraform-Backend');

var mock = {
    "generateIdToken": function (_serviceConnectionId: string) { return Promise.resolve('mock-oidc-token-12345'); }
};

tr.registerMock('@4cloudguru/pipeline-task-ado', adoPackageMock(mock));
tr.registerMock('crypto', { randomUUID: () => 'test-uuid-1234' });

let a: ma.TaskLibAnswers = <ma.TaskLibAnswers>{
    "which": {
        "terraform": "terraform"
    },
    "checkPath": {
        "terraform": true
    },
    "exec": {
        "terraform init -backend-config=bucket=DummyBucket -backend-config=key=DummyKey -backend-config=region=us-east-1": {
            "code": 0,
            "stdout": "Executed Successfully"
        }
    }
}

tr.setAnswers(a);
tr.run();
