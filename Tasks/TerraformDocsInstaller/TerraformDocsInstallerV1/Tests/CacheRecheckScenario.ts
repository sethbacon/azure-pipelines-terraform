// SHARED MODULE: byte-identical in the Tests directories of the three installer tasks
// (scripts/check-shared-modules.js).
import tmrm = require('azure-pipelines-task-lib/mock-run');
import crypto = require('crypto');
import fs = require('fs');
import path = require('path');
import stream = require('stream');

/**
 * A cache hit that has to be verified again, with every answer of the source given by the
 * SCENARIO variable. The http client, the signature check and the hashing are the real
 * ones; only the network, the disk and the tool library are replaced.
 */
export interface Answer {
    status?: number;
    body?: string;
    location?: string;
    /** The connection is refused. */
    refused?: boolean;
    /** What tools.downloadTool rejects with, for the kinds that have no status. */
    error?: { message: string; code?: string };
}

export interface Scenario {
    inputs: Record<string, string>;
    /** The name of the executable, and of the file that is downloaded. */
    tool: string;
    asset: string;
    /** By a part of the URL; the first that matches is used. Anything else is answered well. */
    answers?: Record<string, Answer>;
    /** What the registry says; by default an allowed URL and the right checksum. */
    registry?: Record<string, unknown>;
    unresolved?: string;
    diskFull?: boolean;
    /** The cached executable has a valid integrity marker, of a signed release. */
    marker?: boolean;
}

const scenario = JSON.parse(process.env.SCENARIO!) as Scenario;
// Every file has the same content, so this is the hash of the download and of both executables.
const HASH = crypto.createHash('sha256').update('content').digest('hex');
const MARKER = '.installer-verified.sha256';
const RECORD = `${HASH}\n${JSON.stringify({ source: 'upstream', signatureRequired: true, signed: true })}`;

Math.random = () => 0; // the shortest wait between attempts

function answerFor(url: string): Answer {
    console.log(`REQUEST ${url}`);
    const given = Object.entries(scenario.answers ?? {}).find(([part]) => url.includes(part));
    if (given) return given[1];
    if (url.includes('/terraform/binaries/')) {
        return { body: JSON.stringify(scenario.registry ?? { download_url: `https://storage.example.net/${scenario.asset}`, sha256: HASH }) };
    }
    if (/\.(sig|pem)$/.test(url)) return { status: 404 };
    return { body: /(SHA256SUMS|\.sha256|\.sha256sum)$/.test(url) ? `${HASH}  ${scenario.asset}\n` : 'content' };
}

globalThis.fetch = (async (url: string) => {
    const { status = 200, body = '', location, refused } = answerFor(url);
    if (refused) throw Object.assign(new TypeError('fetch failed'), { cause: new Error('connect ECONNREFUSED') });
    return new Response(body, { status, headers: { 'retry-after': '0', ...(location ? { location } : {}) } });
}) as unknown as typeof fetch;

const tr = new tmrm.TaskMockRunner(path.join(__dirname, 'RunInstaller.js'));
for (const [name, value] of Object.entries(scenario.inputs)) tr.setInput(name, value);

tr.registerMock('os', { type: () => 'Linux', arch: () => 'x64', tmpdir: () => '/tmp' });
tr.registerMock('dns', {
    promises: {
        lookup: async (host: string) => {
            if (host === scenario.unresolved) throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: 'ENOTFOUND', syscall: 'getaddrinfo' });
            return [{ address: '93.184.216.34', family: 4 }];
        },
    },
});
tr.registerMock('fs', {
    ...fs,
    readdirSync: () => [],
    existsSync: (file: string) => file.includes(MARKER) && scenario.marker === true,
    readFileSync: (file: string) => {
        if (!file.includes(MARKER)) return Buffer.from('content');
        if (scenario.marker !== true) throw Object.assign(new Error('ENOENT: no such file or directory'), { code: 'ENOENT' });
        return RECORD;
    },
    writeFileSync: (file: string) => console.log(`WRITTEN ${file}`),
    createReadStream: () => stream.Readable.from([Buffer.from('content')]),
    createWriteStream: () => new stream.Writable({
        write: (_chunk, _encoding, done) => done(scenario.diskFull ? Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC', syscall: 'write' }) : null),
    }),
    renameSync: () => { },
    unlinkSync: () => { },
    chmodSync: () => { },
    promises: { ...fs.promises, unlink: async () => { } },
});
tr.registerMock('azure-pipelines-tool-lib/tool', {
    findLocalTool: () => '/tmp/cached',
    downloadTool: async (url: string, file: string) => {
        const { status = 200, refused, error } = answerFor(url);
        if (refused) throw Object.assign(new Error('connect ECONNREFUSED 192.0.2.1:443'), { code: 'ECONNREFUSED', syscall: 'connect' });
        if (error) throw Object.assign(new Error(error.message), { code: error.code });
        if (status !== 200) throw Object.assign(new Error(`Unexpected HTTP response: ${status}`), { httpStatusCode: status });
        return `/tmp/${file}`;
    },
    extractZip: async () => '/tmp/fresh',
    extractTar: async () => '/tmp/fresh',
    cacheDir: async () => { throw new Error('must not cache again on a cache hit'); },
    cleanVersion: (version: string) => version,
    prependPath: () => { },
});
tr.setAnswers({
    find: { '/tmp/cached': [`/tmp/cached/${scenario.tool}`], '/tmp/fresh': [`/tmp/fresh/${scenario.tool}`] },
    which: { cosign: '/usr/bin/cosign' },
    checkPath: { '/usr/bin/cosign': true },
});
tr.run();
