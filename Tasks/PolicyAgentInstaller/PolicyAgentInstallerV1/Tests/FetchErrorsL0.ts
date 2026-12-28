// SHARED MODULE: byte-identical in the Tests directories of the three installer tasks
// (scripts/check-shared-modules.js).
import * as assert from 'assert';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as http from 'http';
import type { AddressInfo } from 'net';
import * as os from 'os';
import * as path from 'path';
import * as tools from 'azure-pipelines-tool-lib/tool';
import { HttpError, VerificationFailure } from '@4cloudguru/pipeline-task-core';
import { isSourceUnreachable, reworded } from '../src/fetch-errors';
import { downloadToFile, fetchText } from '../src/http-client';

/** Both clients the installers download with, against a real local server where that is possible. */
describe('fetch-errors: which errors mean that the source is unreachable', function () {
    this.timeout(30000);

    const URL_USED = 'https://releases.example.com/x';
    const destination = () => path.join(folder, crypto.randomUUID());
    const real = { fetch: globalThis.fetch, random: Math.random };
    let folder: string;
    let server: http.Server;
    let host: string;
    let closed: string;

    const listen = (s: http.Server) => new Promise<string>(resolve => {
        s.listen(0, '127.0.0.1', () => resolve(`127.0.0.1:${(s.address() as AddressInfo).port}`));
    });

    before(async () => {
        folder = fs.mkdtempSync(path.join(os.tmpdir(), 'fetch-errors-'));
        Math.random = () => 0; // the shortest wait between attempts
        server = http.createServer((request, response) => {
            if (request.url === '/break-off') {
                response.writeHead(200, { 'content-length': '100' });
                response.write('part', () => setTimeout(() => response.destroy(), 20));
            } else if (request.url === '/hang-up') {
                request.socket.destroy();
            } else {
                response.writeHead(Number(request.url!.slice(1)));
                response.end();
            }
        });
        host = await listen(server);
        const other = http.createServer();
        closed = await listen(other);
        await new Promise(resolve => other.close(resolve));
    });
    after(async () => {
        Math.random = real.random;
        await new Promise(resolve => server.close(resolve));
        fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
    });
    afterEach(() => { globalThis.fetch = real.fetch; });

    const failureOf = (run: Promise<unknown>) => run.then(() => assert.fail('expected a rejection'), (error: unknown) => error);

    const ANSWERS: { what: string; target: () => string; unreachable: boolean }[] = [
        { what: 'a refused connection', target: () => `http://${closed}/`, unreachable: true },
        { what: 'a connection that is closed without an answer', target: () => `http://${host}/hang-up`, unreachable: true },
        { what: 'an answer that breaks off', target: () => `http://${host}/break-off`, unreachable: true },
        { what: 'a failed TLS handshake', target: () => `https://${host}/`, unreachable: true },
        ...[500, 503, 429].map(status => ({ what: `HTTP ${status}`, target: () => `http://${host}/${status}`, unreachable: true })),
        // Not 407: fetch() reports it as "fetch failed", because the proxy and not the source gave it.
        ...[302, 400, 401, 403, 404, 410].map(status => ({ what: `HTTP ${status}`, target: () => `http://${host}/${status}`, unreachable: false })),
    ];

    for (const { what, target, unreachable } of ANSWERS) {
        it(`${what} ${unreachable ? 'does' : 'does not'}, through each client`, async () => {
            // The shared client takes https only, so its request is sent on to the local server.
            globalThis.fetch = ((_url: string, init: RequestInit) => real.fetch(target(), init)) as typeof fetch;
            const errors = {
                fetchText: await failureOf(fetchText(URL_USED)),
                downloadToFile: await failureOf(downloadToFile(URL_USED, destination(), 5000, async () => { })),
                downloadTool: await failureOf(tools.downloadTool(target(), destination())),
            };
            for (const [client, error] of Object.entries(errors)) {
                assert.strictEqual(isSourceUnreachable(error), unreachable, `${client}: ${String(error)}`);
            }
        });
    }

    it('a timeout does, through the shared client', async () => {
        globalThis.fetch = ((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
            init.signal!.addEventListener('abort', () => reject(init.signal!.reason));
        })) as typeof fetch;
        const error = await failureOf(fetchText(URL_USED, 20));
        assert.match(String(error), /timed out/);
        assert.ok(isSourceUnreachable(error));
    });

    it('the errors of tools.downloadTool that a local server cannot give do', () => {
        assert.ok(isSourceUnreachable(new Error('Request timeout: /x')));
        for (const code of ['SELF_SIGNED_CERT_IN_CHAIN', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'CERT_HAS_EXPIRED', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
            'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'ERR_TLS_CERT_ALTNAME_INVALID', 'INVALID_CA', 'ENETUNREACH', 'EHOSTUNREACH', 'ETIMEDOUT', 'ECONNABORTED', 'EPIPE']) {
            assert.ok(isSourceUnreachable(Object.assign(new Error('failed'), { code })), code);
        }
        // A firewall on the agent.
        assert.ok(isSourceUnreachable(Object.assign(new Error('connect EACCES 192.0.2.1:443'), { code: 'EACCES', syscall: 'connect' })));
    });

    it('a failed lookup does, also when the shared client re-threw it for a redirect', () => {
        assert.ok(isSourceUnreachable(Object.assign(new Error('getaddrinfo ENOTFOUND cdn.example.net'), { code: 'ENOTFOUND', syscall: 'getaddrinfo' })));
        assert.ok(isSourceUnreachable(new HttpError('getaddrinfo EAI_AGAIN cdn.example.net', false)));
    });

    it('a destination that cannot be written does not, through each client', async () => {
        const file = destination();
        fs.writeFileSync(file, '');
        const below = path.join(file, 'x');
        globalThis.fetch = (async () => new Response('content')) as unknown as typeof fetch;
        for (const error of [await failureOf(downloadToFile(URL_USED, below, 5000, async () => { })), await failureOf(tools.downloadTool(`http://${host}/200`, below))]) {
            assert.ok(!isSourceUnreachable(error), String(error));
        }
    });

    it('a full disk, a mistake in the code, an invalid URL, a failed verification and a non-error do not', () => {
        for (const other of [
            Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC', syscall: 'write' }),
            new TypeError('x is not a function'), Object.assign(new TypeError('Invalid URL'), { code: 'ERR_INVALID_URL' }),
            new Error('Redirect from HTTPS to HTTP protocol.'), new Error('Could not load: fetch failed'), new VerificationFailure('bad'),
            { code: 'ECONNREFUSED' }, 'fetch failed', undefined,
        ]) {
            assert.strictEqual(isSourceUnreachable(other), false, String(other));
        }
    });

    it('a new message keeps the kind of the error, and nothing else', () => {
        const unreachable = reworded(new TypeError('fetch failed'), 'Download failed');
        assert.strictEqual(unreachable.message, 'Download failed');
        assert.ok(isSourceUnreachable(unreachable));
        assert.ok(isSourceUnreachable(reworded(unreachable, 'Again')));
        assert.ok(!isSourceUnreachable(reworded(new HttpError('HTTP 404', false), 'Download failed: fetch failed')));
        assert.ok(!('cause' in unreachable), 'the first error can hold a signed URL');
    });
});
