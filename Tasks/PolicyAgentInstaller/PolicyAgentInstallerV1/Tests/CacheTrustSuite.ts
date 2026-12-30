// SHARED MODULE: byte-identical in the Tests directories of the three installer tasks
// (scripts/check-shared-modules.js).
import * as assert from 'assert';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import tasks = require('azure-pipelines-task-lib/task');
import tools = require('azure-pipelines-tool-lib/tool');
import ado = require('@4cloudguru/pipeline-task-ado');
import { VerificationFailure } from '@4cloudguru/pipeline-task-core';
import httpClient = require('../src/http-client');

type Inputs = Record<string, string>;

/** One job on the agent: its inputs, and what it is expected to do with the shared cache. */
interface Job {
    inputs: Inputs;
    /** The source publishes no signature for this job. */
    unsigned?: true;
    /** Whether it downloads the release, or uses the cached one as it is. */
    downloads: boolean;
    /** It fails with an error that has this text. */
    fails?: string;
}

export interface InstallerUnderTest {
    /** The name in the tool cache, and of the executable. */
    tool: string;
    inputs?: Inputs;
    /** Installs version 1.9.8. */
    install: () => Promise<string>;
    /** The input that requires a signature, when upstream publishes one, and the function that checks it. */
    signature?: { input: string; module: object; check: string; requiredAt: number };
}

const REGISTRY = { downloadSource: 'registry', registryUrl: 'https://one.example.com', registryMirrorName: 'mirror-a' };
const MIRROR = { downloadSource: 'mirror', mirrorBaseUrl: 'https://one.example.com/files' };

/**
 * What one job's install is worth to the next job on the same agent: a sequence of jobs on
 * one tool cache, on real files. The network, the extraction and the signature check are
 * stubbed.
 */
export function cacheTrustSuite({ tool, inputs: ownInputs, install, signature }: InstallerUnderTest): void {
    describe(`${tool}: what a cached version is worth to the next job`, () => {
        const BYTES = 'the released executable';
        const digest = crypto.createHash('sha256').update(BYTES).digest('hex');
        const EXE = process.platform === 'win32' ? `${tool}.exe` : tool;

        let root: string, asset: string, downloads: number, job: Job;
        const downloaded = (url: string, to: string) => {
            downloads++;
            asset = url.slice(url.lastIndexOf('/') + 1);
            fs.writeFileSync(to, BYTES);
            return to;
        };
        const extract = async () => {
            const directory = fs.mkdtempSync(path.join(root, 'temp', 'extracted-'));
            fs.writeFileSync(path.join(directory, EXE), BYTES);
            return directory;
        };
        const checksums = async () => `${digest}  ${asset}\n`;
        const input = (name: string) => ({ mirrorAllowedHosts: 'one.example.com,two.example.com', registryAllowedHosts: 'one.example.com,two.example.com,storage.example.com', ...ownInputs, ...job.inputs } as Inputs)[name];

        /* eslint-disable @typescript-eslint/no-explicit-any -- monkeypatch the shared modules */
        const patched: Array<[any, Record<string, any>]> = [
            [tasks, {
                getInput: input,
                getBoolInput: (name: string) => input(name) === 'true',
                warning: () => { },
                loc: (key: string, ...args: unknown[]) => [key, ...args].join(' '),
                setVariable: () => { },
                setSecret: () => { },
                debug: () => { },
            }],
            [ado, { readUrlInput: input, getBoolInputDefaultTrue: (name: string) => input(name) !== 'false' }],
            [tools, { extractZip: extract, extractTar: extract, downloadTool: async (url: string, name: string) => downloaded(url, path.join(root, 'temp', name)) }],
            [httpClient, {
                fetchJson: async () => ({ download_url: 'https://storage.example.com/download', sha256: digest }),
                fetchText: checksums,
                fetchTextAllow404: checksums,
                downloadToFile: async (url: string, to: string) => { downloaded(url, to); },
            }],
        ];
        if (signature) {
            patched.push([signature.module, {
                [signature.check]: async (...args: unknown[]) => {
                    if (!job.unsigned) return true;
                    if (args[signature.requiredAt]) throw new VerificationFailure('a signature is required');
                    return false;
                },
            }]);
        }
        /* eslint-enable @typescript-eslint/no-explicit-any */
        const originals = patched.map(([module, stubs]) => Object.fromEntries(Object.keys(stubs).map(name => [name, module[name]])));
        const environment = { AGENT_TOOLSDIRECTORY: process.env.AGENT_TOOLSDIRECTORY, AGENT_TEMPDIRECTORY: process.env.AGENT_TEMPDIRECTORY };
        const marker = () => path.join(root, 'tools', tool, '1.9.8', `${os.arch()}.installer-verified.sha256`);

        beforeEach(() => {
            root = fs.mkdtempSync(path.join(os.tmpdir(), 'cache-trust-'));
            fs.mkdirSync(path.join(root, 'temp'));
            process.env.AGENT_TOOLSDIRECTORY = path.join(root, 'tools');
            process.env.AGENT_TEMPDIRECTORY = path.join(root, 'temp');
            patched.forEach(([module, stubs]) => Object.assign(module, stubs));
        });
        afterEach(() => {
            patched.forEach(([module], index) => Object.assign(module, originals[index]));
            for (const [name, value] of Object.entries(environment)) {
                if (value === undefined) delete process.env[name]; else process.env[name] = value;
            }
            fs.rmSync(root, { recursive: true, force: true });
        });

        async function run(jobs: Job[]): Promise<void> {
            for (const [index, next] of jobs.entries()) {
                job = next;
                downloads = 0;
                if (next.fails) await assert.rejects(install(), (err: Error) => err.message.includes(next.fails!), `job ${index + 1}`);
                else await install();
                assert.strictEqual(downloads, next.downloads ? 1 : 0, `downloads of job ${index + 1}: ${JSON.stringify(next.inputs)}`);
            }
        }

        const upstream: Inputs = {};
        const cases: Array<[string, Job[]]> = [
            ['a registry is not trusted on the word of another registry', [
                { inputs: REGISTRY, downloads: true },
                { inputs: { ...REGISTRY, registryUrl: 'https://two.example.com' }, downloads: true },
            ]],
            ['nor on the word of another mirror in the same registry', [
                { inputs: REGISTRY, downloads: true },
                { inputs: { ...REGISTRY, registryMirrorName: 'mirror-b' }, downloads: true },
            ]],
            ['a version from a registry is verified again for a job that uses the upstream release', [
                { inputs: REGISTRY, downloads: true },
                { inputs: upstream, downloads: true },
                { inputs: upstream, downloads: false },
            ]],
            ['the same registry again needs no download', [
                { inputs: REGISTRY, downloads: true },
                { inputs: REGISTRY, downloads: false },
            ]],
            ['the credentials in a URL do not make it another source', [
                { inputs: { ...REGISTRY, registryUrl: 'https://user:first-pw@one.example.com' }, downloads: true },
                { inputs: { ...REGISTRY, registryUrl: 'https://user:second-pw@one.example.com' }, downloads: false },
            ]],
        ];
        if (signature) {
            const optional = { [signature.input]: 'false' };
            cases.push(
                ['a version cached without a signature is verified again when one is required', [
                    { inputs: optional, unsigned: true, downloads: true },
                    { inputs: optional, unsigned: true, downloads: false },
                    { inputs: upstream, downloads: true },
                    { inputs: upstream, downloads: false },
                    { inputs: MIRROR, downloads: false },
                ]],
                ['and refused when the source does not publish the required signature', [
                    { inputs: optional, unsigned: true, downloads: true },
                    { inputs: upstream, unsigned: true, downloads: true, fails: 'a signature is required' },
                ]],
                ['the same goes for a mirror', [
                    { inputs: { ...MIRROR, ...optional }, unsigned: true, downloads: true },
                    { inputs: { ...MIRROR, ...optional }, unsigned: true, downloads: false },
                    { inputs: MIRROR, unsigned: true, downloads: true, fails: 'a signature is required' },
                    { inputs: MIRROR, downloads: true },
                    { inputs: MIRROR, downloads: false },
                ]],
                ['a mirror is not trusted on the word of the upstream release', [
                    { inputs: optional, unsigned: true, downloads: true },
                    { inputs: { ...MIRROR, ...optional }, unsigned: true, downloads: true },
                ]],
                ['a version from a registry that offers no signature is verified again when the requirement is raised', [
                    { inputs: { ...REGISTRY, requireGpgSignature: 'false' }, downloads: true },
                    { inputs: REGISTRY, downloads: true },
                    { inputs: { ...REGISTRY, requireGpgSignature: 'false' }, downloads: false },
                ]],
                ['a signed version from a mirror counts for the upstream release', [
                    { inputs: MIRROR, downloads: true },
                    { inputs: upstream, downloads: false },
                ]],
                ['a signed version counts for every job, whatever its source', [
                    { inputs: upstream, downloads: true },
                    { inputs: optional, downloads: false },
                    { inputs: MIRROR, downloads: false },
                    { inputs: REGISTRY, downloads: false },
                ]],
                ['a check without a signature does not replace the record of one', [
                    { inputs: upstream, downloads: true },
                    { inputs: { ...REGISTRY, forceOnlineReverification: 'true' }, downloads: true },
                    { inputs: upstream, downloads: false },
                ]],
            );
        } else {
            cases.push(['a mirror is not trusted on the word of the upstream release', [
                { inputs: upstream, downloads: true },
                { inputs: MIRROR, downloads: true },
                { inputs: MIRROR, downloads: false },
            ]], ['a setting about signatures changes nothing for a tool that has none', [
                { inputs: { requireGpgSignature: 'false' }, downloads: true },
                { inputs: upstream, downloads: false },
            ]]);
        }
        for (const [what, jobs] of cases) it(what, () => run(jobs));

        it('a marker that has only a digest, as 1.23.1 wrote it, is verified again once', async () => {
            await run([{ inputs: REGISTRY, downloads: true }]);
            fs.writeFileSync(marker(), digest);
            await run([{ inputs: REGISTRY, downloads: true }, { inputs: REGISTRY, downloads: false }]);
        });

        it('a marker holds no credentials', async () => {
            await run([{ inputs: { ...REGISTRY, registryUrl: 'https://user:first-pw@one.example.com' }, downloads: true }]);
            const content = fs.readFileSync(marker(), 'utf8');
            assert.match(content, /"source":"registry:https:\/\/one\.example\.com\/? mirror-a"/);
            assert.doesNotMatch(content, /user|first-pw/);
        });
    });
}
