import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import tasks = require('azure-pipelines-task-lib/task');
import { ParentCommandHandler, STATE_COMMANDS } from '../../src/parent-handler';
import { EnvironmentVariableHelper } from '@4cloudguru/pipeline-task-ado';

/**
 * Direct unit tests for ParentCommandHandler's cross-cloud backend credential
 * injection decision logic. `tasks.getInput` is mocked by function
 * reassignment (as the other direct-style tests in this suite do) rather than
 * via raw `process.env['INPUT_*']` values: the real azure-pipelines-task-lib
 * reads inputs from an in-memory vault that is populated once per process
 * from `process.env` and then has those variables deleted — only
 * TaskMockRunner's full sandbox (which swaps in a separate mock-task module)
 * makes plain env vars work, so a direct-style test must mock the function
 * itself. The full success path (cross-cloud plan actually succeeding
 * end-to-end with a mocked terraform exec) is covered by the TaskMockRunner
 * scenarios under Tests/PlanTests/BackendDecoupling/.
 */
describe('ParentCommandHandler backend credential injection', function () {
  const tmpDirs: string[] = [];
  const originalGetInput = tasks.getInput;

  function makeWorkingDirectoryWithBackend(backendType: string, config?: Record<string, unknown>): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parent-handler-cross-cloud-'));
    tmpDirs.push(dir);
    fs.mkdirSync(path.join(dir, '.terraform'));
    fs.writeFileSync(
      path.join(dir, '.terraform', 'terraform.tfstate'),
      JSON.stringify({ backend: { type: backendType, ...(config ? { config } : {}) } }),
    );
    return dir;
  }

  /** Mimics the real getInput(name, required) contract: throws when required and falsy. */
  function mockInputs(values: Record<string, string | undefined>): void {
    (tasks as any).getInput = (name: string, required?: boolean) => {
      const val = values[name];
      if (required && !val) {
        throw new Error(`Input required: ${name}`);
      }
      return val;
    };
  }

  afterEach(() => {
    for (const dir of tmpDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    (tasks as any).getInput = originalGetInput;
    EnvironmentVariableHelper.clearTrackedVariables();
  });

  it('cross-cloud (aws provider + azurerm backend) plan throws an actionable error naming the detected backend when backend inputs are missing', async () => {
    const workDir = makeWorkingDirectoryWithBackend('azurerm');
    mockInputs({ workingDirectory: workDir }); // no backendServiceArm

    await assert.rejects(
      () => new ParentCommandHandler().execute('aws', 'plan'),
      (err: Error) => {
        assert.match(err.message, /Cross-cloud state backend credential setup failed for command 'plan'/);
        assert.match(err.message, /'azurerm'/);
        assert.match(err.message, /'aws'/);
        return true;
      },
    );
  });

  it('same-cloud (aws provider + s3 backend) does not attempt cross-cloud injection', async () => {
    const workDir = makeWorkingDirectoryWithBackend('s3');
    mockInputs({ workingDirectory: workDir }); // no AWS provider inputs either

    await assert.rejects(
      () => new ParentCommandHandler().execute('aws', 'plan'),
      (err: Error) => {
        assert.ok(
          !/Cross-cloud state backend credential setup failed/.test(err.message),
          `same-cloud setup should not report a cross-cloud backend error, got: ${err.message}`,
        );
        return true;
      },
    );
  });

  it('STATE_COMMANDS includes only commands that read/write remote state', () => {
    for (const expected of ['plan', 'apply', 'destroy', 'refresh', 'import', 'output', 'state', 'workspace', 'forceunlock']) {
      assert.ok(STATE_COMMANDS.has(expected), `expected STATE_COMMANDS to include '${expected}'`);
    }
    for (const excluded of ['init', 'validate', 'fmt', 'get', 'test', 'show', 'custom']) {
      assert.ok(!STATE_COMMANDS.has(excluded), `expected STATE_COMMANDS to exclude '${excluded}'`);
    }
  });

  // #1180: the backend and the provider being the same cloud does not mean
  // they are the same identity.
  describe('same cloud, separate service connections', () => {
    it('azurerm backend + azurerm provider on one connection stays a no-op', async () => {
      const workDir = makeWorkingDirectoryWithBackend('azurerm');
      mockInputs({
        workingDirectory: workDir,
        backendServiceArm: 'SC-SHARED',
        environmentServiceNameAzureRM: 'SC-SHARED',
      });

      await assert.rejects(
        () => new ParentCommandHandler().execute('azurerm', 'plan'),
        (err: Error) => {
          assert.ok(
            !/Refusing to run/.test(err.message),
            `one shared connection is unambiguous and must not be rejected, got: ${err.message}`,
          );
          return true;
        },
      );
    });

    it('azurerm backend on a different connection fails closed rather than silently using the provider identity', async () => {
      const workDir = makeWorkingDirectoryWithBackend('azurerm');
      mockInputs({
        workingDirectory: workDir,
        backendServiceArm: 'SC-BACKEND',
        environmentServiceNameAzureRM: 'SC-PROVIDER',
      });

      await assert.rejects(
        () => new ParentCommandHandler().execute('azurerm', 'plan'),
        (err: Error) => {
          assert.match(err.message, /Refusing to run 'plan'/);
          assert.match(err.message, /backendServiceArm/);
          assert.match(err.message, /environmentServiceNameAzureRM/);
          assert.match(err.message, /ARM_\*/);
          // Every remedy the user can actually act on.
          assert.match(err.message, /backendAzureRmUseCliFlagsForAuthentication/);
          assert.match(err.message, /input variables/);
          assert.match(err.message, /same service connection for both/);
          return true;
        },
      );
    });

    it('s3 backend on a different connection fails closed and cites the AWS inputs', async () => {
      const workDir = makeWorkingDirectoryWithBackend('s3');
      mockInputs({
        workingDirectory: workDir,
        backendServiceAWS: 'SC-BACKEND',
        environmentServiceNameAWS: 'SC-PROVIDER',
      });

      await assert.rejects(
        () => new ParentCommandHandler().execute('aws', 'plan'),
        (err: Error) => {
          assert.match(err.message, /Refusing to run 'plan'/);
          assert.match(err.message, /backendServiceAWS/);
          assert.match(err.message, /AWS_\*/);
          return true;
        },
      );
    });

    it('accepts a different connection when init already bound the backend to its own credential', async () => {
      // What backendAzureRmUseCliFlagsForAuthentication: true leaves behind.
      const workDir = makeWorkingDirectoryWithBackend('azurerm', {
        client_id: '00000000-0000-0000-0000-000000000000',
        use_oidc: true,
      });
      mockInputs({
        workingDirectory: workDir,
        backendServiceArm: 'SC-BACKEND',
        environmentServiceNameAzureRM: 'SC-PROVIDER',
      });

      await assert.rejects(
        () => new ParentCommandHandler().execute('azurerm', 'plan'),
        (err: Error) => {
          assert.ok(
            !/Refusing to run/.test(err.message),
            `a backend bound at init resolves its own credential and must keep working, got: ${err.message}`,
          );
          return true;
        },
      );
    });

    it('gcs backend on a different connection injects, since GOOGLE_BACKEND_CREDENTIALS is the backend\'s alone', async () => {
      const workDir = makeWorkingDirectoryWithBackend('gcs');
      mockInputs({
        workingDirectory: workDir,
        backendServiceGCP: 'SC-BACKEND',
        environmentServiceNameGCP: 'SC-PROVIDER',
      });

      await assert.rejects(
        () => new ParentCommandHandler().execute('gcp', 'plan'),
        (err: Error) => {
          assert.ok(
            !/Refusing to run/.test(err.message),
            `gcp can express two identities and must not be rejected, got: ${err.message}`,
          );
          // Proves injection was attempted rather than skipped.
          assert.match(err.message, /State backend credential setup failed for command 'plan'/);
          return true;
        },
      );
    });

    // #1383: under workload identity federation the connection only requests a token;
    // the role or the service account is the identity.
    describe('one connection, several identities', () => {
      const WIF = 'WorkloadIdentityFederation';
      const aws = { backendServiceAWS: 'SC', environmentServiceNameAWS: 'SC' };
      const awsWif = { ...aws, backendAuthSchemeAWS: WIF, environmentAuthSchemeAWS: WIF, awsRoleArn: 'arn:aws:iam::1:role/deploy' };
      const gcp = {
        backendServiceGCP: 'SC', environmentServiceNameGCP: 'SC', backendAuthSchemeGCP: WIF, environmentAuthSchemeGCP: WIF,
        gcpServiceAccountEmail: 'deploy@p.iam', gcpProjectNumber: '1', gcpWorkloadIdentityPoolId: 'pool', gcpWorkloadIdentityProviderId: 'ado',
      };
      const gcpBackend = {
        backendGCPServiceAccountEmail: 'deploy@p.iam', backendGCPProjectNumber: '1', backendGCPWorkloadIdentityPoolId: 'pool', backendGCPWorkloadIdentityProviderId: 'ado',
      };
      const REFUSED = /Refusing to run 'plan': '(\w+)' names a different (service connection|identity) than '(\w+)'/;
      const INJECTED = /State backend credential setup failed for command 'plan'/;
      let warnings: string[];
      const original = { warning: tasks.warning, loc: tasks.loc };

      beforeEach(() => {
        warnings = [];
        Object.assign(tasks, { warning: (m: string) => { warnings.push(m); }, loc: (key: string, ...args: string[]) => [key, ...args].join(' ') });
      });
      afterEach(() => { Object.assign(tasks, original); });

      async function planError(cloud: 'aws' | 'gcp', inputs: Record<string, string>): Promise<string> {
        mockInputs({ workingDirectory: makeWorkingDirectoryWithBackend(cloud === 'aws' ? 's3' : 'gcs'), ...inputs });
        // Every row ends in an error: no service connection exists here. Which one tells what the task decided.
        return new ParentCommandHandler().execute(cloud, 'plan').then(() => 'no error', (err: Error) => err.message);
      }

      it('aws: another role is refused', async () => {
        const message = await planError('aws', { ...awsWif, backendAWSRoleArn: 'arn:aws:iam::1:role/state' });
        assert.deepStrictEqual(REFUSED.exec(message)?.slice(1), ['backendAWSRoleArn', 'identity', 'awsRoleArn']);
        assert.match(message, /leave 'backendServiceAWS' out of this step/);
      });
      it('aws: a role for the backend beside static keys for the provider is refused', async () => {
        const message = await planError('aws', { ...aws, backendAuthSchemeAWS: WIF, environmentAuthSchemeAWS: 'ServiceConnection', backendAWSRoleArn: 'arn:aws:iam::1:role/state' });
        assert.deepStrictEqual(REFUSED.exec(message)?.slice(1), ['backendAuthSchemeAWS', 'identity', 'environmentAuthSchemeAWS']);
      });
      it('aws: another connection is still named as such', async () => {
        const message = await planError('aws', { ...awsWif, backendServiceAWS: 'OTHER', backendAWSRoleArn: 'arn:aws:iam::1:role/state' });
        assert.deepStrictEqual(REFUSED.exec(message)?.slice(1), ['backendServiceAWS', 'service connection', 'environmentServiceNameAWS']);
      });
      for (const [what, inputs] of [
        ['the same role', { ...awsWif, backendAWSRoleArn: awsWif.awsRoleArn }],
        ['no role for the backend', awsWif],
        ['a role but no connection for the backend', { ...awsWif, backendServiceAWS: '', backendAWSRoleArn: 'arn:aws:iam::1:role/state' }],
        ['static keys on both', { ...aws, backendAuthSchemeAWS: 'ServiceConnection', environmentAuthSchemeAWS: 'ServiceConnection', backendAWSRoleArn: 'left over' }],
      ] as const) {
        it(`aws: ${what} is one identity`, async () => {
          assert.doesNotMatch(await planError('aws', inputs), REFUSED);
          assert.deepStrictEqual(warnings.filter(w => w.startsWith('BackendUses')), []);
        });
      }
      it('aws: a backend left on the default scheme keeps the provider identity, with a warning', async () => {
        assert.doesNotMatch(await planError('aws', { ...awsWif, backendAuthSchemeAWS: 'ServiceConnection' }), REFUSED);
        assert.ok(warnings.includes('BackendUsesProviderIdentity backendServiceAWS backendAuthSchemeAWS environmentAuthSchemeAWS'), warnings.join('\n'));
      });
      it('aws: a backend that init bound to its own credential is left alone', async () => {
        mockInputs({ ...awsWif, backendAWSRoleArn: 'arn:aws:iam::1:role/state', workingDirectory: makeWorkingDirectoryWithBackend('s3', { profile: 'state' }) });
        await assert.rejects(new ParentCommandHandler().execute('aws', 'plan'), (err: Error) => !REFUSED.test(err.message));
      });

      it('gcp: the same service account through the same provider is one identity', async () => {
        assert.doesNotMatch(await planError('gcp', { ...gcp, ...gcpBackend }), INJECTED);
      });
      for (const name of Object.keys(gcpBackend)) {
        it(`gcp: another ${name} gets its own credential`, async () => {
          assert.match(await planError('gcp', { ...gcp, ...gcpBackend, [name]: 'other' }), INJECTED);
        });
      }
    });

    // #1304: the provider pass cannot reach the native oci backend, so its
    // credentials are supplied on every state command, even with no backend
    // connection named and nothing bound at init.
    it('oci backend with an oci provider injects even on one connection', async () => {
      const workDir = makeWorkingDirectoryWithBackend('oci', { bucket: 'b', namespace: 'n', key: 'k', user_ocid: null });
      mockInputs({ workingDirectory: workDir, provider: 'oci' }); // no environmentServiceNameOCI

      await assert.rejects(
        () => new ParentCommandHandler().execute('oci', 'plan'),
        (err: Error) => {
          assert.match(err.message, /the 'oci' backend needs its credentials on every state command/);
          assert.match(err.message, /environmentServiceNameOCI/);
          return true;
        },
      );
    });
  });

  it('cross-cloud (aws provider + oci backend) names backendServiceOCI when it is missing (#1304)', async () => {
    const workDir = makeWorkingDirectoryWithBackend('oci');
    mockInputs({ workingDirectory: workDir, provider: 'aws' });

    await assert.rejects(
      () => new ParentCommandHandler().execute('aws', 'plan'),
      (err: Error) => {
        assert.match(err.message, /Cross-cloud state backend credential setup failed for command 'plan'/);
        assert.match(err.message, /'oci'/);
        assert.match(err.message, /backendServiceOCI/);
        return true;
      },
    );
  });

  // #1309: the caches above leave unset keys out; terraform never does. It
  // writes every attribute of the backend's schema, null when unset (measured:
  // the s3 fixture beside BackendDetectionL0 has every credential key as null).
  // Against that shape the bound-at-init check used to answer yes for every
  // backend, so none of the separate-connection handling above ever ran.
  describe('same cloud, separate service connections, against the cache terraform writes (#1309)', () => {
    const s3Cache = JSON.parse(fs.readFileSync(
      path.join(__dirname, '..', 'BackendDetectionTests', 's3-backend-cache.json'), 'utf8')).backend.config;
    const azurermCache = {
      storage_account_name: 'sa', container_name: 'tfstate', key: 'prod.tfstate',
      client_id: null, client_secret: null, oidc_token: null, ado_pipeline_service_connection_id: null,
      access_key: null, sas_token: null, use_msi: null, use_cli: null,
    };
    const gcsCache = { bucket: 'tfstate', prefix: null, credentials: null, access_token: null, impersonate_service_account: null };

    const rows = [
      { cloud: 'azurerm', backendType: 'azurerm', config: azurermCache, backendInput: 'backendServiceArm', providerInput: 'environmentServiceNameAzureRM', expect: /Refusing to run 'plan'/ },
      { cloud: 'aws', backendType: 's3', config: s3Cache, backendInput: 'backendServiceAWS', providerInput: 'environmentServiceNameAWS', expect: /Refusing to run 'plan'/ },
      { cloud: 'gcp', backendType: 'gcs', config: gcsCache, backendInput: 'backendServiceGCP', providerInput: 'environmentServiceNameGCP', expect: /State backend credential setup failed for command 'plan'/ },
    ];

    for (const row of rows) {
      it(`${row.backendType}: a different backend connection is acted on, not mistaken for one bound at init`, async () => {
        const workDir = makeWorkingDirectoryWithBackend(row.backendType, row.config);
        mockInputs({ workingDirectory: workDir, [row.backendInput]: 'SC-BACKEND', [row.providerInput]: 'SC-PROVIDER' });

        await assert.rejects(
          () => new ParentCommandHandler().execute(row.cloud, 'plan'),
          (err: Error) => {
            assert.match(err.message, row.expect);
            return true;
          },
        );
      });
    }

    it('azurerm: a credential init really bound still exempts the step', async () => {
      const workDir = makeWorkingDirectoryWithBackend('azurerm', {
        ...azurermCache, client_id: '00000000-0000-0000-0000-000000000000', use_oidc: true,
      });
      mockInputs({ workingDirectory: workDir, backendServiceArm: 'SC-BACKEND', environmentServiceNameAzureRM: 'SC-PROVIDER' });

      await assert.rejects(
        () => new ParentCommandHandler().execute('azurerm', 'plan'),
        (err: Error) => {
          assert.ok(!/Refusing to run/.test(err.message), `a backend bound at init must keep working, got: ${err.message}`);
          return true;
        },
      );
    });
  });
});
