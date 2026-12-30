import * as assert from 'assert';
import * as fs from 'fs';
import * as http from 'http';
import * as https from 'https';
import { AddressInfo, Socket } from 'net';
import * as os from 'os';
import * as path from 'path';
import tasks = require('azure-pipelines-task-lib/task');
import { SecureFileLoader } from '../src/secure-file-loader';
import { TLS_CERT, TLS_KEY } from './loopback-tls';
import { ConnectSeen, startConnectProxy } from './proxy-connect-server';

/**
 * Downloads a secure file through a real CONNECT proxy from a server with a self-signed
 * certificate, using the vendored helper as it is. That helper turns certificate
 * verification off when the agent has a proxy, which sent the job's access token to
 * whoever answered (#1377).
 */
describe('Secure file download behind a proxy (#1377)', function () {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch the shared task-lib module
    const t = tasks as any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the agent's TLS settings as task-lib publishes them
    const g = global as any;
    const agentTls = ['_vsts_task_lib_cert', '_vsts_task_lib_cert_ca', '_vsts_task_lib_skip_cert_validation'];
    const original = { ...tasks };
    const originalTls = agentTls.map(name => [name, g[name]]);
    let dir: string;
    let server: https.Server;
    let proxy: http.Server;
    let tunnels: ConnectSeen[];
    let sockets: Socket[];
    let requests: Array<{ method?: string; authorization?: string }>;

    const listen = (s: http.Server | https.Server) =>
        new Promise<number>(resolve => s.listen(0, '127.0.0.1', () => resolve((s.address() as AddressInfo).port)));

    beforeEach(async () => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-securefile-tls-'));
        requests = [];
        server = https.createServer({ cert: TLS_CERT, key: TLS_KEY }, (req, res) => {
            requests.push({ method: req.method, authorization: req.headers.authorization });
            if (req.method === 'OPTIONS') {
                const location = (id: string, area: string, resourceName: string, routeTemplate: string) => ({
                    id, area, resourceName, routeTemplate, resourceVersion: 1, minVersion: '1.0', maxVersion: '7.2', releasedVersion: '0.0',
                });
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ count: 2, value: [
                    location('e81700f7-3be2-46de-8624-2eb35882fcaa', 'Location', 'ResourceAreas', '_apis/{resource}/{areaId}'),
                    location('adcfd8bc-b184-43ba-bd84-7c8c6a2ff421', 'distributedtask', 'securefiles', '{project}/_apis/{area}/{resource}/{secureFileId}'),
                ] }));
            } else if (/ResourceAreas/i.test(req.url!)) {
                res.setHeader('Content-Type', 'application/json');
                res.end('{"count":0,"value":null}');
            } else {
                res.end('secret = "value"\n');
            }
        });
        const started = startConnectProxy();
        proxy = started.server;
        tunnels = started.seen;
        sockets = [];
        for (const s of [server, proxy]) s.on('connection', (socket: Socket) => { sockets.push(socket); });
        const [port, proxyPort] = await Promise.all([listen(server), listen(proxy)]);

        const variables: Record<string, string> = {
            'System.TeamFoundationCollectionUri': `https://localhost:${port}/`,
            'SYSTEM.TEAMPROJECT': 'project',
            'Agent.TempDirectory': dir,
        };
        t.getVariable = (name: string) => variables[name];
        t.getEndpointAuthorizationParameter = () => 'job-token';
        t.getHttpProxyConfiguration = () => ({ proxyUrl: `http://127.0.0.1:${proxyPort}`, proxyBypassHosts: [] });
        t.getSecureFileTicket = () => 'ticket';
        t.getSecureFileName = () => 'vars.tfvars';
        t.debug = () => { /* silence */ };
        for (const name of agentTls) delete g[name];
    });

    afterEach(async () => {
        Object.assign(t, original);
        for (const [name, value] of originalTls) {
            if (value === undefined) delete g[name]; else g[name] = value;
        }
        const closed = [server, proxy].map(s => new Promise(resolve => s.close(resolve)));
        for (const socket of sockets) socket.destroy();
        await Promise.all(closed);
        fs.rmSync(dir, { recursive: true, force: true });
    });

    it('refuses a certificate it cannot verify, before it sends the access token', async () => {
        await assert.rejects(new SecureFileLoader().downloadSecureFile('id'), /self-signed certificate/);
        assert.ok(tunnels.length > 0, 'the connection must have gone through the proxy');
        assert.deepStrictEqual(requests, []);
        assert.deepStrictEqual(fs.readdirSync(dir), []);
    });

    const downloads = async () => {
        const file = await new SecureFileLoader().downloadSecureFile('id');
        assert.strictEqual(fs.readFileSync(file, 'utf8'), 'secret = "value"\n');
        assert.ok(tunnels.length > 0, 'the connection must have gone through the proxy');
        assert.ok(requests.some(request => request.method === 'GET' && request.authorization), 'the helper\'s credentials must be used');
    };

    it("downloads the file when the agent's own certificate authority signed the certificate", async () => {
        const caDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-securefile-ca-'));
        const ca = path.join(caDir, 'ca.pem');
        fs.writeFileSync(ca, TLS_CERT);
        try {
            Object.assign(g, { _vsts_task_lib_cert: true, _vsts_task_lib_cert_ca: ca });
            await downloads();
        } finally {
            fs.rmSync(caDir, { recursive: true, force: true });
        }
    });

    it('downloads the file on an agent whose operator turned verification off', async () => {
        g._vsts_task_lib_skip_cert_validation = true;
        await downloads();
    });
});
