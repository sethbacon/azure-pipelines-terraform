import ma = require('azure-pipelines-task-lib/mock-answer');
import tmrm = require('azure-pipelines-task-lib/mock-run');
import path = require('path');

// M12 mutation-coverage gap: the sentinel/official call site's
// `if (!gpgVerified)` disclosure guard in downloadHashicorpOfficial was never
// asserted against its own message -- SentinelGpgSignatureUnavailable.ts
// exercises the same permitted-skip shape but only asserts tr.succeeded, so a
// mutation forcing gpgVerified to always read true survived unnoticed. The
// .sig is genuinely absent and requireGpgSignature is false (a permitted
// skip): verifyGpgSignature returns false and the caller must still disclose
// GpgVerificationSkippedChecksumOnly.

const tp = path.join(__dirname, 'RunInstaller.js');
const tr: tmrm.TaskMockRunner = new tmrm.TaskMockRunner(tp);

tr.setInput('policyAgent', 'sentinel');
tr.setInput('version', '0.40.0');
tr.setInput('downloadSource', 'official');
tr.setInput('requireGpgSignature', 'false');

tr.registerMock('os', { type: () => 'Windows_NT', arch: () => 'x64' });

const EXPECTED_SHA256 = 'aabbccdd00112233aabbccdd00112233aabbccdd00112233aabbccdd00112233';

tr.registerMock('./http-client', {
    fetchJson: async (url: string) => { throw new Error('Specific version should not call fetchJson: ' + url); },
    fetchText: async (url: string) => {
        if (url.includes('SHA256SUMS')) {
            return `${EXPECTED_SHA256}  sentinel_0.40.0_windows_amd64.zip\n`;
        }
        throw new Error('Unexpected fetchText URL: ' + url);
    }
});

tr.registerMock('undici', { ProxyAgent: class { } });

// The .sig is genuinely absent (404) and requireGpgSignature is false: the real
// gpg-verifier would warn and return false. Mocked directly to false here so
// this fixture stays focused on the CALLER's disclosure behavior.
tr.registerMock('./gpg-verifier', {
    verifyGpgSignature: async (_sha256SumsContent: string, _signatureUrl: string, _required: boolean) => false
});

tr.registerMock('fs', {
    readdirSync: () => [],
    chmodSync: () => { },
    createReadStream: () => require('stream').Readable.from(Buffer.from('fake-zip'))
});

tr.registerMock('crypto', {
    randomUUID: () => 'test-uuid',
    createHash: () => {
        const hash: any = new (require('stream').Writable)({ write(_c: any, _e: any, cb: any) { cb(); } });
        hash.digest = () => EXPECTED_SHA256;
        return hash;
    }
});

tr.registerMock('azure-pipelines-tool-lib/tool', {
    findLocalTool: () => null,
    downloadTool: async () => '/tmp/sentinel.zip',
    extractZip: async () => '/tmp/sentinel-extracted',
    cacheDir: async () => '/tmp/sentinel-cached',
    cleanVersion: (v: string) => v,
    prependPath: () => { }
});

const a: ma.TaskLibAnswers = {
    find: { '/tmp/sentinel-cached': ['/tmp/sentinel-cached/sentinel.exe'] }
};
tr.setAnswers(a);
tr.run();
