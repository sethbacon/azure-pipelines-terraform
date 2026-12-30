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
import httpClient = require('../src/http-client');
import toolIntegrity = require('../src/tool-integrity');

export interface InstallerUnderTest {
    /** The name in the tool cache, and of the executable. */
    tool: string;
    inputs?: Record<string, string>;
    /** Installs version 1.9.8 and returns the path of the executable. */
    install: () => Promise<string>;
    /** The download is the executable itself, not an archive. */
    raw?: boolean;
}

/**
 * What an install leaves in the agent's tool cache, on real files. The network and the
 * extraction are stubbed; the tool library's own cacheDir() and findLocalTool() run.
 */
export function cacheContentsSuite({ tool, inputs: ownInputs, install, raw }: InstallerUnderTest): void {
    describe(`${tool}: contents of the cached folder`, () => {
        /* eslint-disable @typescript-eslint/no-explicit-any -- monkeypatch the shared modules */
        const patched: Array<[any, Record<string, any>]> = [
            [tasks, {
                getInput: (name: string) => inputs[name],
                getBoolInput: (name: string) => inputs[name] === 'true',
                warning: (message: string) => { warnings.push(message); },
                loc: (key: string, ...args: unknown[]) => [key, ...args].join(' '),
                setVariable: () => { },
                debug: () => { },
            }],
            [ado, {
                readUrlInput: (name: string) => inputs[name],
                getBoolInputDefaultTrue: (name: string) => inputs[name] !== 'false',
            }],
            [tools, { extractZip: extract, extractTar: extract }],
            [httpClient, {
                fetchJson: async () => ({ download_url: 'https://storage.example.com/download', sha256: withChecksum ? sha256(DOWNLOAD) : undefined }),
                downloadToFile: async (_url: string, to: string) => { downloads++; fs.writeFileSync(to, DOWNLOAD); },
            }],
        ];
        /* eslint-enable @typescript-eslint/no-explicit-any */
        const originals = patched.map(([module, stubs]) => Object.fromEntries(Object.keys(stubs).map(name => [name, module[name]])));
        const environment = { AGENT_TOOLSDIRECTORY: process.env.AGENT_TOOLSDIRECTORY, AGENT_TEMPDIRECTORY: process.env.AGENT_TEMPDIRECTORY };

        const EXE = process.platform === 'win32' ? `${tool}.exe` : tool;
        const BYTES = 'the released executable';
        const DOWNLOAD = raw ? BYTES : 'the archive';
        const OLD_MARKER = '.installer-verified.sha256';
        const LICENCES = { 'EULA.txt': 'terms', 'LICENSE.txt': 'licence', 'TermsOfEvaluation.txt': 'terms' };
        const PLANTED = { git: 'a planted program', 'nested/program': 'another one' };
        const sha256 = (data: string) => crypto.createHash('sha256').update(data).digest('hex');

        let root: string, folder: string, warnings: string[], downloads: number, withChecksum: boolean;
        let inputs: Record<string, string>;
        let archive: Record<string, string>;

        async function extract(): Promise<string> {
            const extracted = fs.mkdtempSync(path.join(root, 'temp', 'extracted-'));
            write(extracted, archive);
            return extracted;
        }

        function write(directory: string, files: Record<string, string>): void {
            for (const [name, content] of Object.entries(files)) {
                fs.mkdirSync(path.dirname(path.join(directory, name)), { recursive: true });
                fs.writeFileSync(path.join(directory, name), content);
            }
        }

        /** An entry as an earlier version of the installer left it: the whole archive. */
        function cachedByOldVersion(files: Record<string, string>): void {
            write(folder, files);
            fs.writeFileSync(`${folder}.complete`, '');
        }

        const isMarked = (exe: string) => toolIntegrity.verifyCachedTool(folder, exe, tool, {
            source: `registry:https://registry.example.com ${tool}`, signatureRequired: false,
        });
        const cached = () => fs.readdirSync(folder).sort();
        const filesOf = (...names: string[]) => names.sort();

        beforeEach(() => {
            root = fs.mkdtempSync(path.join(os.tmpdir(), 'cache-contents-'));
            folder = path.join(root, 'tools', tool, '1.9.8', os.arch());
            fs.mkdirSync(path.join(root, 'temp'));
            process.env.AGENT_TOOLSDIRECTORY = path.join(root, 'tools');
            process.env.AGENT_TEMPDIRECTORY = path.join(root, 'temp');
            warnings = [];
            downloads = 0;
            withChecksum = true;
            inputs = {
                downloadSource: 'registry', registryUrl: 'https://registry.example.com', registryMirrorName: tool,
                registryAllowedHosts: 'registry.example.com,storage.example.com', ...ownInputs,
            };
            archive = { [EXE]: BYTES, ...LICENCES };
            patched.forEach(([module, stubs]) => Object.assign(module, stubs));
        });
        afterEach(() => {
            patched.forEach(([module], index) => Object.assign(module, originals[index]));
            for (const [name, value] of Object.entries(environment)) {
                if (value === undefined) delete process.env[name]; else process.env[name] = value;
            }
            fs.rmSync(root, { recursive: true, force: true });
        });

        if (raw) {
            it('holds only the executable', async () => {
                const exe = await install();
                assert.deepStrictEqual(cached(), [EXE]);
                assert.strictEqual(await isMarked(exe), true);
            });
        } else {
            it('holds only the executable and its licence terms', async () => {
                // On Windows a mirror may write the name in another case, and the tool is still found.
                const shipped = process.platform === 'win32' ? EXE.toUpperCase() : EXE;
                archive = { [shipped]: BYTES, ...LICENCES, ...PLANTED };
                const exe = await install();
                assert.strictEqual(exe, path.join(folder, shipped));
                assert.deepStrictEqual(cached(), filesOf(shipped, ...Object.keys(LICENCES)));
                assert.strictEqual(await isMarked(exe), true);
            });

            it('does not take a marker from the archive', async () => {
                inputs.requireChecksum = 'false';
                withChecksum = false;
                archive[OLD_MARKER] = sha256(BYTES);
                const exe = await install();
                assert.deepStrictEqual(cached(), filesOf(EXE, ...Object.keys(LICENCES)));
                assert.strictEqual(await isMarked(exe), false, 'nothing was verified');
            });
        }

        it('is verified once, and then used without a download', async () => {
            await install();
            await install();
            assert.strictEqual(downloads, 1);
        });

        it('is verified again when an earlier version cached it, and loses what does not belong there', async () => {
            cachedByOldVersion({ ...archive, ...PLANTED, [OLD_MARKER]: sha256(BYTES) });
            const exe = await install();
            assert.strictEqual(downloads, 1, 'a marker inside the folder must not be trusted');
            assert.deepStrictEqual(cached(), filesOf(EXE, ...Object.keys(LICENCES)));
            assert.deepStrictEqual(warnings.filter(w => w.startsWith('CachedToolOtherFilesRemoved')), [`CachedToolOtherFilesRemoved ${tool} 1.9.8 "git", "nested"`]);
            assert.strictEqual(await isMarked(exe), true);
            await install();
            assert.strictEqual(downloads, 1, 'only the first use after the update downloads it');
        });

        it('loses its own old marker without a warning', async () => {
            cachedByOldVersion({ ...archive, [OLD_MARKER]: sha256(BYTES), [`${OLD_MARKER}.0b6f.tmp`]: '' });
            await install();
            assert.deepStrictEqual(cached(), filesOf(EXE, ...Object.keys(LICENCES)));
            assert.deepStrictEqual(warnings.filter(w => w.startsWith('CachedTool')), []);
        });

        it('is left alone when the cached executable is not the released one', async () => {
            cachedByOldVersion({ ...archive, [EXE]: 'something else', git: 'evidence' });
            await assert.rejects(install(), /CachedToolReverificationMismatch/);
            assert.deepStrictEqual(cached(), filesOf('git', EXE, ...Object.keys(LICENCES)));
        });

        it('has no marker left from a folder that was deleted', async () => {
            await install();
            fs.rmSync(folder, { recursive: true });
            inputs.requireChecksum = 'false';
            withChecksum = false;
            const exe = await install();
            assert.strictEqual(await isMarked(exe), false);
        });
    });
}
