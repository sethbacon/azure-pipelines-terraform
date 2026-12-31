import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import tasks = require('azure-pipelines-task-lib/task');
import { TerraformCommandHandlerAWS } from '../src/aws-terraform-command-handler';

/**
 * With Workload Identity Federation, init gave Terraform the bucket's region only as
 * AWS_REGION. Terraform did not save it, so the next command looked for the bucket in the
 * provider's region (#1392).
 */
describe('Region of the S3 state backend with Workload Identity Federation (#1392)', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch the shared task-lib module
    const t = tasks as any;
    const original = { getInput: t.getInput, debug: t.debug, warning: t.warning };
    let dir: string;
    let warnings: string[];

    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-s3-region-'));
        warnings = [];
        t.debug = () => { /* silence */ };
        t.warning = (message: string) => { warnings.push(message); };
        t.getInput = (name: string) => ({
            backendServiceAWS: 'AWS', backendAuthSchemeAWS: 'WorkloadIdentityFederation',
            backendAWSBucketName: 'state', backendAWSKey: 'prod.tfstate',
            backendAWSRoleArn: 'arn:aws:iam::123456789012:role/state', backendAWSRegion: 'eu-west-1',
            workingDirectory: dir,
        } as Record<string, string>)[name];
    });
    afterEach(() => {
        Object.assign(t, original);
        fs.rmSync(dir, { recursive: true, force: true });
    });

    async function initArguments(): Promise<string[]> {
        const args: string[] = [];
        const runner = { arg: (value: string) => { args.push(value); return runner; } };
        const handler = new TerraformCommandHandlerAWS();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the sign-in itself is not under test
        (handler as any).applyBackendWifEnvironment = async () => { /* no token */ };
        await handler.handleBackend(runner as never);
        return args;
    }
    const savedBackend = (type: string, config: Record<string, unknown>) => {
        fs.mkdirSync(path.join(dir, '.terraform'));
        fs.writeFileSync(path.join(dir, '.terraform', 'terraform.tfstate'), JSON.stringify({ backend: { type, config } }));
    };
    const region = '-backend-config=region=eu-west-1';

    it('gives init the region of the bucket', async () => {
        assert.deepStrictEqual(await initArguments(), ['-backend-config=bucket=state', '-backend-config=key=prod.tfstate', region]);
        assert.deepStrictEqual(warnings, []);
    });

    it('gives it again to a directory that has saved it, and to one that used another backend', async () => {
        savedBackend('s3', { bucket: 'state', region: 'eu-west-1' });
        assert.ok((await initArguments()).includes(region));
        fs.rmSync(path.join(dir, '.terraform'), { recursive: true });
        savedBackend('local', { path: null });
        assert.ok((await initArguments()).includes(region));
        assert.deepStrictEqual(warnings, []);
    });

    it('does not add it to a directory that an earlier version set up without one, and warns', async () => {
        savedBackend('s3', { bucket: 'state', region: null });
        assert.deepStrictEqual(await initArguments(), ['-backend-config=bucket=state', '-backend-config=key=prod.tfstate']);
        assert.strictEqual(warnings.length, 1);
        assert.match(warnings[0], /clean workspace/);
    });
});
