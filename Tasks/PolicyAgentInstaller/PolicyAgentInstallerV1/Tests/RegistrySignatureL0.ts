import * as assert from 'assert';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import tasks = require('azure-pipelines-task-lib/task');
import tools = require('azure-pipelines-tool-lib/tool');
import ado = require('@4cloudguru/pipeline-task-ado');
import httpClient = require('../src/http-client');
import gpgVerifier = require('../src/gpg-verifier');
import toolIntegrity = require('../src/tool-integrity');
import { downloadPolicyAgent } from '../src/policy-agent-installer';

/**
 * A registry can hand out the signed SHA256SUMS of the agents that HashiCorp publishes.
 * Up to version 1.23.2 the task installed them on the registry's own word (#1393). The
 * network, the signature check and the extraction are stubbed; the tool cache is real.
 */
describe('Policy agents from a registry (#1393)', () => {
    const VERSION = '1.9.8';
    const DOWNLOAD = 'the download';
    const SUMS_URL = 'https://storage.example.com/SHA256SUMS?X-Amz-Signature=sums-token';
    const SIGNATURE_URL = 'https://storage.example.com/SHA256SUMS.sig?X-Amz-Signature=signature-token';
    const EXE = process.platform === 'win32' ? '.exe' : '';
    const sha256 = (data: string) => crypto.createHash('sha256').update(data).digest('hex');
    const archiveOf = (agent: string, version = VERSION) =>
        `${agent}_${version}_${toolIntegrity.getPlatformString()}_${{ x64: 'amd64', arm64: 'arm64' }[os.arch() as 'x64']}.zip`;

    let root: string, inputs: Record<string, string>, warnings: string[], secrets: string[], fetched: string[];
    let answer: Record<string, string>, sums: string;
    let signatureChecks: Array<{ sums: string; url: string; required: boolean }>;
    let checkSignature: () => boolean;

    /* eslint-disable @typescript-eslint/no-explicit-any -- monkeypatch the shared modules */
    const cacheFile = tools.cacheFile;
    const patched: Array<[any, Record<string, any>]> = [
        [tasks, {
            getInput: (name: string) => inputs[name],
            getBoolInput: (name: string) => inputs[name] === 'true',
            warning: (message: string) => { warnings.push(message); },
            loc: (key: string, ...args: unknown[]) => [key, ...args].join(' '),
            setSecret: (secret: string) => { secrets.push(secret); },
            setVariable: () => { },
            debug: () => { },
        }],
        [ado, {
            readUrlInput: (name: string) => inputs[name],
            getBoolInputDefaultTrue: (name: string) => inputs[name] !== 'false',
        }],
        [tools, {
            cacheFile,
            extractZip: async () => {
                const extracted = fs.mkdtempSync(path.join(root, 'temp', 'extracted-'));
                fs.writeFileSync(path.join(extracted, inputs.policyAgent + EXE), 'the executable');
                return extracted;
            },
        }],
        [httpClient, {
            fetchJson: async () => answer,
            fetchText: async (url: string) => { fetched.push(url); return sums; },
            downloadToFile: async (_url: string, to: string) => { fs.writeFileSync(to, DOWNLOAD); },
        }],
        [gpgVerifier, {
            verifyGpgSignature: async (content: string, url: string, required: boolean) => {
                signatureChecks.push({ sums: content, url, required });
                return checkSignature();
            },
        }],
    ];
    /* eslint-enable @typescript-eslint/no-explicit-any */
    const originals = patched.map(([module, stubs]) => Object.fromEntries(Object.keys(stubs).map(name => [name, module[name]])));
    const environment = { AGENT_TOOLSDIRECTORY: process.env.AGENT_TOOLSDIRECTORY, AGENT_TEMPDIRECTORY: process.env.AGENT_TEMPDIRECTORY };

    function select(agent: string): void {
        inputs.policyAgent = inputs.registryMirrorName = agent;
        sums = `${sha256('another file')}  another.zip\n${sha256(DOWNLOAD)}  ${archiveOf(agent)}\n`;
    }
    const folder = () => path.join(root, 'tools', inputs.policyAgent, VERSION, os.arch());
    const downloads = () => fs.readdirSync(path.join(root, 'temp')).filter(name => !name.startsWith('extracted-'));
    /** Only a signature satisfies a job that uses another source. */
    const isMarkedAsSigned = (exe: string) => toolIntegrity.verifyCachedTool(folder(), exe, 'agent', { source: 'upstream', signatureRequired: true });

    beforeEach(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), 'registry-signature-'));
        fs.mkdirSync(path.join(root, 'temp'));
        process.env.AGENT_TOOLSDIRECTORY = path.join(root, 'tools');
        process.env.AGENT_TEMPDIRECTORY = path.join(root, 'temp');
        inputs = {
            downloadSource: 'registry', registryUrl: 'https://registry.example.com',
            registryAllowedHosts: 'registry.example.com,storage.example.com',
        };
        [warnings, secrets, fetched, signatureChecks] = [[], [], [], []];
        checkSignature = () => true;
        answer = {
            download_url: 'https://storage.example.com/download', sha256: sha256(DOWNLOAD),
            shasums_url: SUMS_URL, shasums_signature_url: SIGNATURE_URL,
        };
        select('sentinel');
        patched.forEach(([module, stubs]) => Object.assign(module, stubs));
    });
    afterEach(() => {
        patched.forEach(([module], index) => Object.assign(module, originals[index]));
        for (const [name, value] of Object.entries(environment)) {
            if (value === undefined) delete process.env[name]; else process.env[name] = value;
        }
        fs.rmSync(root, { recursive: true, force: true });
    });

    for (const agent of ['sentinel', 'tfpolicy', 'tfpolicy-plugin']) {
        it(`${agent}: checks the signature that the registry advertises`, async () => {
            select(agent);
            const exe = await downloadPolicyAgent(VERSION);
            assert.deepStrictEqual(signatureChecks, [{ sums, url: SIGNATURE_URL, required: true }]);
            assert.deepStrictEqual(warnings, []);
            assert.strictEqual(await isMarkedAsSigned(exe), true);
        });
    }

    it('needs no sha256 from the registry beside the signed one', async () => {
        delete answer.sha256;
        await downloadPolicyAgent(VERSION);
        assert.strictEqual(signatureChecks.length, 1);
    });

    const refused: Array<[string, () => void, RegExp]> = [
        ['a signature that is not valid', () => { checkSignature = () => { throw new Error('bad signature'); }; }, /bad signature/],
        ['an archive that only the registry\'s own sha256 matches', () => { sums = `${sha256('the released archive')}  ${archiveOf('sentinel')}\n`; }, /Sha256VerificationFailed/],
        ['the signed sums of another version', () => { sums = `${sha256(DOWNLOAD)}  ${archiveOf('sentinel', '1.9.7')}\n`; }, /checksum not found/],
    ];
    for (const key of ['shasums_url', 'shasums_signature_url']) {
        refused.push([`a ${key} without HTTPS`, () => { answer[key] = 'http://storage.example.com/x'; }, /InsecureUrlRejected/]);
        refused.push([`a ${key} on a host that is not allowed`, () => { answer[key] = 'https://elsewhere.example.com/x'; }, /RegistryDownloadHostNotAllowed elsewhere/]);
    }
    for (const [name, arrange, error] of refused) {
        it(`refuses ${name}`, async () => {
            arrange();
            await assert.rejects(downloadPolicyAgent(VERSION), error);
            assert.deepStrictEqual(downloads(), [], 'the archive must be deleted');
            assert.strictEqual(fs.existsSync(folder()), false, 'nothing may be cached');
            if (/InsecureUrl|NotAllowed/.test(error.source)) assert.deepStrictEqual(fetched, [], 'nothing may be requested');
        });
    }

    it('says so when the signature is missing and not required', async () => {
        inputs.requireGpgSignature = 'false';
        checkSignature = () => false;
        const exe = await downloadPolicyAgent(VERSION);
        assert.strictEqual(signatureChecks[0].required, false);
        assert.deepStrictEqual(warnings, ['GpgVerificationSkippedChecksumOnly']);
        assert.strictEqual(await isMarkedAsSigned(exe), false);
    });

    it('says so when the registry advertises no signature', async () => {
        delete answer.shasums_signature_url;
        await downloadPolicyAgent(VERSION);
        assert.match(warnings.join(), /^RegistryTrustAnchorIsChecksumOnly/);
        assert.deepStrictEqual(signatureChecks, []);
    });

    it('masks the access tokens in both URLs', async () => {
        await downloadPolicyAgent(VERSION);
        for (const token of ['sums-token', 'signature-token']) assert.ok(secrets.includes(token), token);
    });

    describe('opa, which has no signature and is the executable itself', () => {
        beforeEach(() => { select('opa'); });

        it('leaves no copy beside the download and the tool cache', async () => {
            const before = fs.readdirSync(os.tmpdir());
            const exe = await downloadPolicyAgent(VERSION);
            assert.strictEqual(fs.readFileSync(exe, 'utf8'), DOWNLOAD);
            assert.deepStrictEqual(fs.readdirSync(os.tmpdir()).filter(name => name.startsWith('opa-') && !before.includes(name)), []);
            assert.deepStrictEqual(signatureChecks, []);
        });

        it('is not used, and not kept, when the cached copy differs from the verified download', async () => {
            tools.cacheFile = async (source, target, tool, version, arch) => {
                fs.writeFileSync(source, 'something else');
                return cacheFile(source, target, tool, version, arch);
            };
            await assert.rejects(downloadPolicyAgent(VERSION), /Sha256VerificationFailed/);
            assert.strictEqual(tools.findLocalTool('opa', VERSION), undefined);
        });
    });
});
