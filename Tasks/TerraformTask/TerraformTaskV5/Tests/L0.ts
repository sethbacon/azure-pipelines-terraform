import * as assert from 'assert';
import * as ttm from 'azure-pipelines-task-lib/mock-test';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

// Direct unit tests for OCI WIF token-exchange URL validation & transport.
import './OciTokenExchangeL0';
import './AzurermCredentialEnvTableL0';
import './GcpWifProjectIdL0';
// Direct unit tests for the OIDC ID-token generator (WIF fallback).
import './IdTokenGeneratorL0';
// Direct unit tests for the shared retry.ts module (retryAsync + parseRetryAfterMs).
import './RetryL0';
// Direct unit tests for the agent HTTP proxy configuration helper.
import './ProxyConfigL0';
import './ProxyParityL0';
import './RoleSessionNameManifestL0';
// The classic editor must show the backend group backendType selects (#1305).
import './BackendGroupVisibilityL0';
// Terraform's native OCI Object Storage state backend (#1304).
import './OciNativeBackendL0';
// A backend bound at init saves its tenant, so it signs in to its own (#1311).
import './AzurermBackendTenantBindingL0';
// Severity classification for the credential-neutralizing guard: the agent sets
// SYSTEM_OIDCREQUESTURI on every job, so warning about it was noise by construction.
import './NeutralizeSeverityL0';
// Direct unit tests for the secure var-file loader.
import './SecureFileLoaderL0';
import './SecureFileProxyTlsL0';
// Direct unit tests for post-hoc chmod on third-party secure-file downloads.
import './SecureTempL0';
// Direct unit tests for the bounded stdout-capture guard (#632).
import './ExecStdoutCaptureL0';
// Table-driven CLASS test for the output-boundary defect class (batch E).
import './OutputBoundaryClassL0';
import './ExecWithTimeoutL0';
// Direct unit tests for the emergency-only output-file cleanup split (#650).
import './EmergencyOnlyCleanupL0';
import './TempFileManagerL0';
// Direct unit tests for OCI WIF temp-dir resolution (Agent.TempDirectory).
import './OciWifTempDirL0';
// Direct unit test for emergency cleanup before a handler is assigned.
import './EmergencyCleanupNoHandlerL0';
// Direct unit tests for tool-path resolution (terraformLocation vs PATH).
import './ResolveToolPathL0';
import './AutomationEnvL0';
import './PolicyEnforcementL0';
import './PolicyResultsL0';
// Direct unit tests for OCI WIF synthetic-config field validation.
import './OciWifConfigValidationL0';
// Direct unit tests for the generated OCI backend config file's secret-file write.
import './OciBackendConfigFileL0';
// CLASS test (#675 option 3): which commands can reach the OCI PAR backend cache cleanup.
import './OciBackendCacheCommandReachClassL0';
import './ArgvTokenBoundaryL0';
// Direct unit tests for the optional MSI user-assigned client ID.
import './ManagedIdentityClientIdL0';
// Direct unit tests for the opt-in runAzLogin path (gate, argv, secret masking).
import './RunAzLoginL0';
// Direct unit tests for handleProviderWIF's config content, fingerprint, and
// secret masking / cleanup-ordering guarantees (#680).
import './OciWifHandleProviderL0';
// Direct unit tests for handleProvider's classic (non-WIF, API-key) private
// key masking guarantees (#723).
import './OciApiKeyPrivateKeyMaskingL0';
// Table-driven CLASS test: credential emitted before it was registered as a secret
// (the packer-extension audit's #185/#195/#186/#193/#66 class, re-enumerated here).
import './PreMaskingClassL0';
// Direct unit tests for cross-cloud state backend detection.
import './BackendDetectionTests/BackendDetectionL0';
// Direct unit tests for ParentCommandHandler's cross-cloud injection decisions.
import './ParentHandlerTests/CrossCloudInjectionL0';
// Direct unit tests for each handler's cross-cloud configureBackendCredentials().
import './CrossCloudBackendCredentialTests/AzureConfigureBackendCredentialsL0';
import './CrossCloudBackendCredentialTests/AwsConfigureBackendCredentialsL0';
import './CrossCloudBackendCredentialTests/GcpConfigureBackendCredentialsL0';
import './CrossCloudBackendCredentialTests/HcpOciGenericConfigureBackendCredentialsL0';
// Direct unit tests for the binaryName allowlist (terraform/tofu only).
import './BinaryNameAllowlistL0';
// Direct unit tests for the GCP static-key token_uri (Audience) validation.
import './GcpTokenUriValidationL0';
// Direct unit tests for the hoisted auth-scheme validator shared by AWS/GCP/OCI.
import './AuthSchemeValidatorL0';
// Direct unit tests for the OIDC request-endpoint allowlist (#1026 follow-up).
import './OidcRequestUrlGuardL0';

// The credential fail-closed class test (#97 and its siblings).
import './CredentialFailClosedMatrixL0';
// Table-driven CLASS test: captured terraform output re-emitted to the console
// or written to a file without the ##vso neutralizer / sensitivity detection /
// cleanup registration its sibling code paths apply (#869, #868).
import './CaptureOutputProtectionClassL0';
// Table-driven CLASS test: hardened temp-file writes for plan/state/output/
// verification-derived content -- a whole-repo site enumeration (#881/#882/#887).
import './HardenedTempWritesClassL0';
import './CredentialInputTypeClassL0';
// This task's half of the prototype-chain lookup class (#884/#897): command
// dispatch, which the signature found still keyed by a plain object literal.
import './PrototypeSafeLookupClassL0';
// Direct unit tests for the plan/apply digest REDACTION CORE (WP-1, the single
// most security-critical unit): recursive redaction, digest builders, freeform
// diagnostic scrub, and the golden-fixture regression + no-leak tripwire.
import './results/RedactL0';
import './results/PlanDigestL0';
import './results/ApplyDigestL0';
import './results/SecretScrubL0';
import './results/RemoveKnownSecretsL0';
import './results/GoldenFixturesL0';
// Phase 5 (P5-WP-1): state-inventory digest builder + destroy marker, plus the
// Phase 5 golden-fixture regression + no-leak tripwire.
import './results/StateDigestL0';
import './results/Phase5GoldenFixturesL0';
// Direct unit tests for maskHasSensitiveLeaf, the shared sensitivity predicate
// warnIfSensitiveOutputs was rerouted onto (design §5.2.7, WP-2).
import './MaskHasSensitiveLeafL0';
import './SensitiveScanL0';
// End-to-end coverage for index.ts's SIGTERM/SIGINT registration: emergency
// cleanup runs, then the signal is re-raised (#758).
import './SignalHandlerL0';
// Class test for "a credential value never reaches the masker, or reaches a
// surface the masker does not cover" (#1105): the secure var-file extractor's
// string-unaware comment pre-pass and missing heredoc support, plus the legacy
// plan-results attachment publishing unscrubbed plan stdout.
import './SecretUnmaskedSurfaceClassL0';
// Logging commands in terraform's own output are neutralized on every invocation,
// with allowTerraformLoggingCommands as the opt-out.
import './LoggingCommandFilterL0';
import './ReprintedOutputFilterL0';
import './SecureVarFileGrammarL0';
import './SubcommandArgumentsL0';
// What a step leaves behind: attachments, the pulled state, saved plan files.
import './SecretValuesInOutputL0';
import './TokenRefreshL0';
import './AwsBackendRegionL0';
import './SensitiveOutputMaskingL0';
import './GenericBackendCredentialL0';
import './OptionLikeInputsL0';

describe('Terraform Test Suite', function () {

    before(() => {
        //NOTE: This is here because when debugging in VSCode this is populated and the spawn() method in the testing framework which starts a new NodeJS process does not handle the path with spaces that is set in it.
        delete process.env.NODE_OPTIONS
    });

    after(() => {
        // show/output/custom (file mode) now write real files with restricted
        // permissions via writeCommandOutputFile() instead of the previously
        // no-op-under-test tasks.writeFile() -- clean up the scratch directory
        // those scenarios create so repeated local `npm test` runs don't
        // accumulate real files on disk.
        fs.rmSync('DummyWorkingDirectory', { recursive: true, force: true });
    });

    /* terraform init tests */

    function runValidations(validator: () => void, tr: ttm.MockTestRunner) {
        try {
            validator();
        }
        catch (error) {
            console.log("STDERR", tr.stderr);
            console.log("STDOUT", tr.stdout);
            throw error;
        }
    }

    it('azure init should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './InitTests/Azure/AzureInitSuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('AzureInitSuccessNoAdditionalArgsL0 should have succeeded.'), 'Should have printed: AzureInitSuccessNoAdditionalArgsL0 should have succeeded.');
        }, tr)
    });

    it('azure init should succeed with no additional args and default settings', async () => {
        let tp = path.join(__dirname, './InitTests/Azure/AzureInitSuccessNoAdditionalArgsAndDefaultSettings.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('AzureInitSuccessNoAdditionalArgsAndDefaultSettingsL0 should have succeeded.'), 'Should have printed: AzureInitSuccessNoAdditionalArgsL0 should have succeeded.');
        }, tr)
    });

    it('azure init should succeed with lower case authentication scheme', async () => {
        let tp = path.join(__dirname, './InitTests/Azure/AzureInitSuccessLowerCaseAuthenticationScheme.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('AzureInitSuccessLowerCaseAuthenticationSchemeL0 should have succeeded.'), 'Should have printed: AzureInitSuccessLowerCaseAuthenticationSchemeL0 should have succeeded.');
        }, tr)

    });

    // #97: an absent authorization scheme used to default silently to Workload
    // Identity Federation (warning only), which -- combined with the azurerm
    // provider's own fallbacks -- could authenticate as the agent's ambient
    // identity. It must now fail closed, like every other provider handler.
    it('azure init should FAIL with missing authentication scheme (#97)', async () => {
        let tp = path.join(__dirname, './InitTests/Azure/AzureInitMissingAuthenticationSchemeRejects.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 0, 'terraform must not be invoked without a resolved authorization scheme. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length > 0, 'should have an error issue');
            assert(
                tr.errorIssues.some((e) => e.includes('has no authorization scheme')),
                'should name the missing authorization scheme. errors: ' + tr.errorIssues
            );
        }, tr);
    });


    it('azure init should fail with malformed authentication scheme', async () => {
        let tp = path.join(__dirname, './InitTests/Azure/AzureInitSuccessMalformedAuthenticationScheme.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.errorIssues.some((e) => e.includes('Unrecognized authorization scheme')), 'should fail with "Unrecognized authorization scheme". errors: ' + tr.errorIssues);
            assert(tr.stdOutContained('AzureInitSuccessMalformedAuthenticationSchemeL0 should have failed.'), 'Should have printed: AzureInitSuccessMalformedAuthenticationSchemeL0 should have failed.');
        }, tr);
    });

    it('azure init should succeed with authentication scheme ManagedServiceIdentity', async () => {
        let tp = path.join(__dirname, './InitTests/Azure/AzureInitSuccessAuthenticationSchemeManagedServiceIdentity.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AzureInitSuccessAuthenticationSchemeManagedServiceIdentityL0 should have succeeded.'), 'Should have printed: AzureInitSuccessAuthenticationSchemeManagedServiceIdentityL0 should have succeeded.');
        }, tr);
    });

    it('azure init should set ARM_CLIENT_ID for a user-assigned MSI identity', async () => {
        let tp = path.join(__dirname, './InitTests/Azure/AzureInitSuccessManagedServiceIdentityUserAssigned.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(
                tr.stdOutContained('Set environment variable: ARM_CLIENT_ID'),
                'ARM_CLIENT_ID should be set when the MSI connection carries a user-assigned identity client ID',
            );
        }, tr);
    });

    it('azure init should succeed with authentication scheme ManagedServiceIdentity and DefaultSettings', async () => {
        let tp = path.join(__dirname, './InitTests/Azure/AzureInitSuccessAuthenticationSchemeManagedServiceIdentityAndDefaultSettings.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AzureInitSuccessAuthenticationSchemeManagedServiceIdentityAndDefaultSettingsL0 should have succeeded.'), 'Should have printed: AzureInitSuccessAuthenticationSchemeManagedServiceIdentityAndDefaultSettingsL0 should have succeeded.');
        }, tr);
    });

    it('azure init should succeed with authentication scheme WorkloadIdentityFederation', async () => {
        let tp = path.join(__dirname, './InitTests/Azure/AzureInitSuccessAuthenticationSchemeWorkloadIdentityFederation.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AzureInitSuccessAuthenticationSchemeWorkloadIdentityFederationL0 should have succeeded.'), 'Should have printed: AzureInitSuccessAuthenticationSchemeWorkloadIdentityFederationL0 should have succeeded.');
        }, tr);
    });

    it('azure init should succeed with authentication scheme WorkloadIdentityFederation and default settings', async () => {
        let tp = path.join(__dirname, './InitTests/Azure/AzureInitSuccessAuthenticationSchemeWorkloadIdentityFederationAndDefaultSettings.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AzureInitSuccessAuthenticationSchemeWorkloadIdentityFederationAndDefaultSettingsL0 should have succeeded.'), 'Should have printed: AzureInitSuccessAuthenticationSchemeWorkloadIdentityFederationAndDefaultSettingsL0 should have succeeded.');
        }, tr);
    });

    it('azure init should succeed with authentication scheme WorkloadIdentityFederation and id token fallback', async () => {
        let tp = path.join(__dirname, './InitTests/Azure/AzureInitSuccessAuthenticationSchemeWorkloadIdentityFederationAndIDTokenFallback.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AzureInitSuccessAuthenticationSchemeWorkloadIdentityFederationAndIDTokenFallbackL0 should have succeeded.'), 'Should have printed: AzureInitSuccessAuthenticationSchemeWorkloadIdentityFederationAndIDTokenFallbackL0 should have succeeded.');
        }, tr);
    });

    it('azure init should succeed with authentication scheme WorkloadIdentityFederation and cli flags', async () => {
        let tp = path.join(__dirname, './InitTests/Azure/AzureInitSuccessAuthenticationSchemeWorkloadIdentityFederationAndCLIFlags.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AzureInitSuccessAuthenticationSchemeWorkloadIdentityFederationAndCLIFlagsL0 should have succeeded.'), 'Should have printed: AzureInitSuccessAuthenticationSchemeWorkloadIdentityFederationAndCLIFlagsL0 should have succeeded.');
        }, tr);
    });

    it('azure init should succeed with additional args', async () => {
        let tp = path.join(__dirname, './InitTests/Azure/AzureInitSuccessAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('AzureInitSuccessAdditionalArgsL0 should have succeeded.'), 'Should have printed: AzureInitSuccessAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('azure init should succeed with empty working directory', async () => {
        let tp = path.join(__dirname, './InitTests/Azure/AzureInitSuccessEmptyWorkingDir.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('AzureInitSuccessEmptyWorkingDirL0 should have succeeded.'), 'Should have printed: AzureInitSuccessEmptyWorkingDirL0 should have succeeded.');
        }, tr);
    });

    it('azure init should fail with invalid working directory', async () => {
        let tp = path.join(__dirname, './InitTests/Azure/AzureInitFailInvalidWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('There are some problems with the configuration, described below.\n\nThe Terraform configuration must be valid before initialization so that Terraform can determine which modules and providers need to be installed.'), 'Should have shown error message');
        }, tr);
    });

    it('aws init should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './InitTests/AWS/AWSInitSuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AWSInitSuccessNoAdditionalArgsL0 should have succeeded.'), 'Should have printed: AWSInitSuccessNoAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('aws init should succeed with additional args', async () => {
        let tp = path.join(__dirname, './InitTests/AWS/AWSInitSuccessAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AWSInitSuccessAdditionalArgsL0 should have succeeded.'), 'Should have printed: AWSInitSuccessAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('aws init should succeed with empty working directory', async () => {
        let tp = path.join(__dirname, './InitTests/AWS/AWSInitSuccessEmptyWorkingDir.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AWSInitSuccessEmptyWorkingDirL0 should have succeeded.'), 'Should have printed: AWSInitSuccessEmptyWorkingDirL0 should have succeeded.');
        }, tr);
    });

    it('aws init should fail with invalid working directory', async () => {
        let tp = path.join(__dirname, './InitTests/AWS/AWSInitFailInvalidWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('There are some problems with the configuration, described below.\n\nThe Terraform configuration must be valid before initialization so that Terraform can determine which modules and providers need to be installed.'), 'Should have shown error message');
        }, tr);
    });

    it('gcp init should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './InitTests/GCP/GCPInitSuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('GCPInitSuccessNoAdditionalArgsL0 should have succeeded.'), 'Should have printed: GCPInitSuccessNoAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('gcp init should succeed with additional args', async () => {
        let tp = path.join(__dirname, './InitTests/GCP/GCPInitSuccessAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('GCPInitSuccessAdditionalArgsL0 should have succeeded.'), 'Should have printed: GCPInitSuccessAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('gcp init should succeed with empty working directory', async () => {
        let tp = path.join(__dirname, './InitTests/GCP/GCPInitSuccessEmptyWorkingDir.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('GCPInitSuccessEmptyWorkingDirL0 should have succeeded.'), 'Should have printed: GCPInitSuccessEmptyWorkingDirL0 should have succeeded.');
        }, tr);
    });

    it('gcp init should fail with invalid working directory', async () => {
        let tp = path.join(__dirname, './InitTests/GCP/GCPInitFailInvalidWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('There are some problems with the configuration, described below.\n\nThe Terraform configuration must be valid before initialization so that Terraform can determine which modules and providers need to be installed.'), 'Should have shown error message');
        }, tr);
    });

    /* terraform validate tests */

    it('azure validate should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './ValidateTests/Azure/AzureValidateSuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AzureValidateSuccessNoAdditionalArgsL0 should have succeeded.'), 'Should have printed: AzureValidateSuccessNoAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('azure validate should succeed with additional args', async () => {
        let tp = path.join(__dirname, './ValidateTests/Azure/AzureValidateSuccessAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AzureValidateSuccessAdditionalArgsL0 should have succeeded.'), 'Should have printed: AzureValidateSuccessAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('azure validate should succeed with empty working directory', async () => {
        let tp = path.join(__dirname, './ValidateTests/Azure/AzureValidateSuccessEmptyWorkingDir.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AzureValidateSuccessEmptyWorkingDirL0 should have succeeded.'), 'Should have printed: AzureValidateSuccessEmptyWorkingDirL0 should have succeeded.');
        }, tr);
    });

    it('azure validate should fail with invalid working directory', async () => {
        let tp = path.join(__dirname, './ValidateTests/Azure/AzureValidateFailInvalidWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('Execution failed: invalid config files'), 'Should have shown error message');
        }, tr);
    });

    it('aws validate should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './ValidateTests/AWS/AWSValidateSuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AWSValidateSuccessNoAdditionalArgsL0 should have succeeded.'), 'Should have printed: AWSValidateSuccessNoAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('aws validate should succeed with additional args', async () => {
        let tp = path.join(__dirname, './ValidateTests/AWS/AWSValidateSuccessAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AWSValidateSuccessAdditionalArgsL0 should have succeeded.'), 'Should have printed: AWSValidateSuccessAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('aws validate should succeed with empty working directory', async () => {
        let tp = path.join(__dirname, './ValidateTests/AWS/AWSValidateSuccessEmptyWorkingDir.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AWSValidateSuccessEmptyWorkingDirL0 should have succeeded.'), 'Should have printed: AWSValidateSuccessEmptyWorkingDirL0 should have succeeded.');
        }, tr);
    });

    it('aws validate should fail with invalid working directory', async () => {
        let tp = path.join(__dirname, './ValidateTests/AWS/AWSValidateFailInvalidWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('Execution failed: invalid config files'), 'Should have shown error message');
        }, tr);
    });

    it('gcp validate should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './ValidateTests/GCP/GCPValidateSuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('GCPValidateSuccessNoAdditionalArgsL0 should have succeeded.'), 'Should have printed: GCPValidateSuccessNoAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('gcp validate should succeed with additional args', async () => {
        let tp = path.join(__dirname, './ValidateTests/GCP/GCPValidateSuccessAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('GCPValidateSuccessAdditionalArgsL0 should have succeeded.'), 'Should have printed: GCPValidateSuccessAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('gcp validate should succeed with empty working directory', async () => {
        let tp = path.join(__dirname, './ValidateTests/GCP/GCPValidateSuccessEmptyWorkingDir.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('GCPValidateSuccessEmptyWorkingDirL0 should have succeeded.'), 'Should have printed: GCPValidateSuccessEmptyWorkingDirL0 should have succeeded.');
        }, tr);
    });

    it('gcp validate should fail with invalid working directory', async () => {
        let tp = path.join(__dirname, './ValidateTests/GCP/GCPValidateFailInvalidWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('Execution failed: invalid config files'), 'Should have shown error message');
        }, tr);
    });

    /* terraform plan tests */

    it('azure plan should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanSuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('AzurePlanSuccessNoAdditionalArgsL0 should have succeeded.'), 'Should have printed: AzurePlanSuccessNoAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('azure plan should succeed with additional args', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanSuccessAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('AzurePlanSuccessAdditionalArgsL0 should have succeeded.'), 'Should have printed: AzurePlanSuccessAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('azure plan should fail with invalid working directory', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanFailInvalidWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('Execution failed: invalid config files'), 'Should have shown error message');
        }, tr);
    });

    it('azure plan should fail with empty working directory', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanFailEmptyWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('Error: No configuration files'), 'Should have shown error message');
        }, tr);
    });

    it('aws plan should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './PlanTests/AWS/AWSPlanSuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AWSPlanSuccessNoAdditionalArgsL0 should have succeeded.'), 'Should have printed: AWSPlanSuccessNoAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('aws plan should succeed with additional args', async () => {
        let tp = path.join(__dirname, './PlanTests/AWS/AWSPlanSuccessAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AWSPlanSuccessAdditionalArgsL0 should have succeeded.'), 'Should have printed: AWSPlanSuccessAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('aws plan should fail with invalid working directory', async () => {
        let tp = path.join(__dirname, './PlanTests/AWS/AWSPlanFailInvalidWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('Execution failed: invalid config files'), 'Should have shown error message');
        }, tr);
    });

    it('aws plan should fail with empty working directory', async () => {
        let tp = path.join(__dirname, './PlanTests/AWS/AWSPlanFailEmptyWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('Error: No configuration files'), 'Should have shown error message');
        }, tr);
    });

    it('gcp plan should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './PlanTests/GCP/GCPPlanSuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('GCPPlanSuccessNoAdditionalArgsL0 should have succeeded.'), 'Should have printed: GCPPlanSuccessNoAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('gcp plan should succeed with additional args', async () => {
        let tp = path.join(__dirname, './PlanTests/GCP/GCPPlanSuccessAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('GCPPlanSuccessAdditionalArgsL0 should have succeeded.'), 'Should have printed: GCPPlanSuccessAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('gcp plan should fail with invalid working directory', async () => {
        let tp = path.join(__dirname, './PlanTests/GCP/GCPPlanFailInvalidWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('Execution failed: invalid config files'), 'Should have shown error message');
        }, tr);
    });

    it('gcp plan should fail with empty working directory', async () => {
        let tp = path.join(__dirname, './PlanTests/GCP/GCPPlanFailEmptyWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('Error: No configuration files'), 'Should have shown error message');
        }, tr);
    });

    /* terraform apply tests */

    it('azure apply should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './ApplyTests/Azure/AzureApplySuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 1, 'should have 1 warnings');
            assert(tr.stdOutContained('AzureApplySuccessNoAdditionalArgsL0 should have succeeded.'), 'Should have printed: AzureApplySuccessNoAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('azure apply should succeed with authentication scheme ManagedServiceIdentity', async () => {
        let tp = path.join(__dirname, './ApplyTests/Azure/AzureApplySuccessAuthenticationSchemeManagedServiceIdentity.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AzureApplySuccessAuthenticationSchemeManagedServiceIdentityL0 should have succeeded.'), 'Should have printed: AzureApplySuccessAuthenticationSchemeManagedServiceIdentityL0 should have succeeded.');
        }, tr);
    });

    it('azure apply should succeed with authentication scheme WorkloadIdentityFederation', async () => {
        let tp = path.join(__dirname, './ApplyTests/Azure/AzureApplySuccessAuthenticationSchemeWorkloadIdentityFederation.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AzureApplySuccessAuthenticationSchemeWorkloadIdentityFederationL0 should have succeeded.'), 'Should have printed: AzureApplySuccessAuthenticationSchemeWorkloadIdentityFederationL0 should have succeeded.');
        }, tr);
    });

    it('azure apply should succeed with additional args with -auto-approve', async () => {
        let tp = path.join(__dirname, './ApplyTests/Azure/AzureApplySuccessAdditionalArgsWithAutoApprove.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('AzureApplySuccessAdditionalArgsWithAutoApproveL0 should have succeeded.'), 'Should have printed: AzureApplySuccessAdditionalArgsWithAutoApproveL0 should have succeeded.');
        }, tr);
    });

    it('azure apply should succeed with additional args without -auto-approve', async () => {
        let tp = path.join(__dirname, './ApplyTests/Azure/AzureApplySuccessAdditionalArgsWithoutAutoApprove.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('AzureApplySuccessAdditionalArgsWithoutAutoApproveL0 should have succeeded.'), 'Should have printed: AzureApplySuccessAdditionalArgsWithoutAutoApproveL0 should have succeeded.');
        }, tr);
    });

    it('azure apply should fail with invalid working directory', async () => {
        let tp = path.join(__dirname, './ApplyTests/Azure/AzureApplyFailInvalidWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('Execution failed: invalid config files'), 'Should have shown error message');
        }, tr);
    });

    it('azure apply should fail with empty working directory', async () => {
        let tp = path.join(__dirname, './ApplyTests/Azure/AzureApplyFailEmptyWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('Error: No configuration files'), 'Should have shown error message');
        }, tr);
    });

    it('aws apply should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './ApplyTests/AWS/AWSApplySuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AWSApplySuccessNoAdditionalArgsL0 should have succeeded.'), 'Should have printed: AWSApplySuccessNoAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('aws apply should succeed with additional args with -auto-approve', async () => {
        let tp = path.join(__dirname, './ApplyTests/AWS/AWSApplySuccessAdditionalArgsWithAutoApprove.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AWSApplySuccessAdditionalArgsWithAutoApproveL0 should have succeeded.'), 'Should have printed: AWSApplySuccessAdditionalArgsWithAutoApproveL0 should have succeeded.');
        }, tr);
    });

    it('aws apply should succeed with additional args without -auto-approve', async () => {
        let tp = path.join(__dirname, './ApplyTests/AWS/AWSApplySuccessAdditionalArgsWithoutAutoApprove.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AWSApplySuccessAdditionalArgsWithoutAutoApproveL0 should have succeeded.'), 'Should have printed: AWSApplySuccessAdditionalArgsWithoutAutoApproveL0 should have succeeded.');
        }, tr);
    });

    it('aws apply should fail with invalid working directory', async () => {
        let tp = path.join(__dirname, './ApplyTests/AWS/AWSApplyFailInvalidWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('Execution failed: invalid config files'), 'Should have shown error message');
        }, tr);
    });

    it('aws apply should fail with empty working directory', async () => {
        let tp = path.join(__dirname, './ApplyTests/AWS/AWSApplyFailEmptyWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('Error: No configuration files'), 'Should have shown error message');
        }, tr);
    });

    it('gcp apply should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './ApplyTests/GCP/GCPApplySuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('GCPApplySuccessNoAdditionalArgsL0 should have succeeded.'), 'Should have printed: GCPApplySuccessNoAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('gcp apply should succeed with additional args with -auto-approve', async () => {
        let tp = path.join(__dirname, './ApplyTests/GCP/GCPApplySuccessAdditionalArgsWithAutoApprove.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('GCPApplySuccessAdditionalArgsWithAutoApproveL0 should have succeeded.'), 'Should have printed: GCPApplySuccessAdditionalArgsWithAutoApproveL0 should have succeeded.');
        }, tr);
    });

    it('gcp apply should succeed with additional args without -auto-approve', async () => {
        let tp = path.join(__dirname, './ApplyTests/GCP/GCPApplySuccessAdditionalArgsWithoutAutoApprove.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('GCPApplySuccessAdditionalArgsWithoutAutoApproveL0 should have succeeded.'), 'Should have printed: GCPApplySuccessAdditionalArgsWithoutAutoApproveL0 should have succeeded.');
        }, tr);
    });

    it('gcp apply should fail with invalid working directory', async () => {
        let tp = path.join(__dirname, './ApplyTests/GCP/GCPApplyFailInvalidWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('Execution failed: invalid config files'), 'Should have shown error message');
        }, tr);
    });

    it('gcp apply should fail with empty working directory', async () => {
        let tp = path.join(__dirname, './ApplyTests/GCP/GCPApplyFailEmptyWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('Error: No configuration files'), 'Should have shown error message');
        }, tr);
    });

    /* terraform destroy tests */

    it('azure destroy should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './DestroyTests/Azure/AzureDestroySuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('AzureDestroySuccessNoAdditionalArgsL0 should have succeeded.'), 'Should have printed: AzureDestroySuccessNoAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('azure destroy should succeed with additional args with -auto-approve', async () => {
        let tp = path.join(__dirname, './DestroyTests/Azure/AzureDestroySuccessAdditionalArgsWithAutoApprove.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('AzureDestroySuccessAdditionalArgsWithAutoApproveL0 should have succeeded.'), 'Should have printed: AzureDestroySuccessAdditionalArgsWithAutoApproveL0 should have succeeded.');
        }, tr);
    });

    it('azure destroy should succeed with additional args without -auto-approve', async () => {
        let tp = path.join(__dirname, './DestroyTests/Azure/AzureDestroySuccessAdditionalArgsWithoutAutoApprove.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('AzureDestroySuccessAdditionalArgsWithoutAutoApproveL0 should have succeeded.'), 'Should have printed: AzureDestroySuccessAdditionalArgsWithoutAutoApproveL0 should have succeeded.');
        }, tr);
    });

    it('azure destroy should fail with invalid working directory', async () => {
        let tp = path.join(__dirname, './DestroyTests/Azure/AzureDestroyFailInvalidWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 1, 'should have 1 warning');
            assert(tr.stdOutContained('Execution failed: invalid config files'), 'Should have shown error message');
        }, tr);
    });

    it('aws destroy should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './DestroyTests/AWS/AWSDestroySuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AWSDestroySuccessNoAdditionalArgsL0 should have succeeded.'), 'Should have printed: AWSDestroySuccessNoAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('aws destroy should succeed with additional args with -auto-approve', async () => {
        let tp = path.join(__dirname, './DestroyTests/AWS/AWSDestroySuccessAdditionalArgsWithAutoApprove.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AWSDestroySuccessAdditionalArgsWithAutoApproveL0 should have succeeded.'), 'Should have printed: AWSDestroySuccessAdditionalArgsWithAutoApproveL0 should have succeeded.');
        }, tr);
    });

    it('aws destroy should succeed with additional args without -auto-approve', async () => {
        let tp = path.join(__dirname, './DestroyTests/AWS/AWSDestroySuccessAdditionalArgsWithoutAutoApprove.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('AWSDestroySuccessAdditionalArgsWithoutAutoApproveL0 should have succeeded.'), 'Should have printed: AWSDestroySuccessAdditionalArgsWithoutAutoApproveL0 should have succeeded.');
        }, tr);
    });

    it('aws destroy should fail with invalid working directory', async () => {
        let tp = path.join(__dirname, './DestroyTests/AWS/AWSDestroyFailInvalidWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('Execution failed: invalid config files'), 'Should have shown error message');
        }, tr);
    });

    it('gcp destroy should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './DestroyTests/GCP/GCPDestroySuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('GCPDestroySuccessNoAdditionalArgsL0 should have succeeded.'), 'Should have printed: GCPDestroySuccessNoAdditionalArgsL0 should have succeeded.');
        }, tr);
    });

    it('gcp destroy should succeed with additional args with -auto-approve', async () => {
        let tp = path.join(__dirname, './DestroyTests/GCP/GCPDestroySuccessAdditionalArgsWithAutoApprove.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('GCPDestroySuccessAdditionalArgsWithAutoApproveL0 should have succeeded.'), 'Should have printed: GCPDestroySuccessAdditionalArgsWithAutoApproveL0 should have succeeded.');
        }, tr);
    });

    it('gcp destroy should succeed with additional args without -auto-approve', async () => {
        let tp = path.join(__dirname, './DestroyTests/GCP/GCPDestroySuccessAdditionalArgsWithoutAutoApprove.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('GCPDestroySuccessAdditionalArgsWithoutAutoApproveL0 should have succeeded.'), 'Should have printed: GCPDestroySuccessAdditionalArgsWithoutAutoApproveL0 should have succeeded.');
        }, tr);
    });

    it('gcp destroy should fail with invalid working directory', async () => {
        let tp = path.join(__dirname, './DestroyTests/GCP/GCPDestroyFailInvalidWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('Execution failed: invalid config files'), 'Should have shown error message');
        }, tr);
    });

    /* OCI provider tests */

    it('oci init should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './InitTests/OCI/OCIInitSuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('OCIInitSuccessNoAdditionalArgsL0 should have succeeded.'));
        }, tr);
    });

    it('oci plan should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './PlanTests/OCI/OCIPlanSuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('OCIPlanSuccessNoAdditionalArgsL0 should have succeeded.'));
        }, tr);
    });

    it('oci apply should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './ApplyTests/OCI/OCIApplySuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('OCIApplySuccessNoAdditionalArgsL0 should have succeeded.'));
        }, tr);
    });

    it('oci destroy should succeed with no additional args', async () => {
        let tp = path.join(__dirname, './DestroyTests/OCI/OCIDestroySuccessNoAdditionalArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('OCIDestroySuccessNoAdditionalArgsL0 should have succeeded.'));
        }, tr);
    });

    it('oci apply should fail with empty working directory', async () => {
        let tp = path.join(__dirname, './ApplyTests/OCI/OCIApplyFailEmptyWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.stdOutContained('Error: No configuration files'), 'Should have shown error message');
        }, tr);
    });

    it('oci apply should fail with invalid working directory', async () => {
        let tp = path.join(__dirname, './ApplyTests/OCI/OCIApplyFailInvalidWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.stdOutContained('Error: Invalid working directory'), 'Should have shown error message');
        }, tr);
    });

    it('oci apply should succeed with additional args with -auto-approve', async () => {
        let tp = path.join(__dirname, './ApplyTests/OCI/OCIApplySuccessAdditionalArgsWithAutoApprove.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('OCIApplySuccessAdditionalArgsWithAutoApproveL0 should have succeeded.'), 'Should have printed: OCIApplySuccessAdditionalArgsWithAutoApproveL0 should have succeeded.');
        }, tr);
    });

    it('oci apply should succeed with workload identity federation (#695)', async () => {
        let tp = path.join(__dirname, './ApplyTests/OCI/OCIApplyWIFSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('OCIApplyWIFSuccessL0 should have succeeded.'), 'Should have printed: OCIApplyWIFSuccessL0 should have succeeded.');
        }, tr);
    });

    it('oci plan should fail with empty working directory', async () => {
        let tp = path.join(__dirname, './PlanTests/OCI/OCIPlanFailEmptyWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.stdOutContained('Error: No configuration files'), 'Should have shown error message');
        }, tr);
    });

    it('oci destroy should fail with empty working directory', async () => {
        let tp = path.join(__dirname, './DestroyTests/OCI/OCIDestroyFailEmptyWorkingDirectory.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
            assert(tr.stdOutContained('Error: No configuration files'), 'Should have shown error message');
        }, tr);
    });

    it('oci init should fail with invalid PAR URL', async () => {
        let tp = path.join(__dirname, './InitTests/OCI/OCIInitFailInvalidParUrl.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.errorIssues.some((e) => e.includes('OCI PAR URL must use HTTPS scheme')), 'should fail with "OCI PAR URL must use HTTPS scheme". errors: ' + tr.errorIssues);
            assert(tr.stdOutContained('OCIInitFailInvalidParUrlL0 should have failed.'), 'Should have printed: OCIInitFailInvalidParUrlL0 should have failed.');
        }, tr);
    });

    /* test for multiple providers */

    it('warnIfMultipleProviders should not warn for single provider', async () => {
        let tp = path.join(__dirname, './MultipleProviderTests/SingleProviderNoWarning.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 0, 'the terraform providers capture is silent -- no [command] line is echoed (#492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
        }, tr);
    });

    it('warnIfMultipleProviders should warn correctly for multiple providers', async () => {
        let tp = path.join(__dirname, './MultipleProviderTests/MultipleProviderWarning.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 0, 'the terraform providers capture is silent -- no [command] line is echoed (#492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 1, 'should have one warning');
            assert(tr.createdWarningIssue('Multiple provider blocks specified in the .tf files in the current working directory.'), 'Should have created warning: Multiple provider blocks specified in the .tf files in the current working drectory.');
        }, tr);
    });

    /* terraform workspace tests */

    it('workspace select should succeed', async () => {
        let tp = path.join(__dirname, './WorkspaceTests/WorkspaceSelectSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('WorkspaceSelectSuccessL0 should have succeeded.'), 'Should have printed: WorkspaceSelectSuccessL0 should have succeeded.');
        }, tr);
    });

    it('workspace list should succeed', async () => {
        let tp = path.join(__dirname, './WorkspaceTests/WorkspaceListSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('WorkspaceListSuccessL0 should have succeeded.'), 'Should have printed: WorkspaceListSuccessL0 should have succeeded.');
        }, tr);
    });

    it('workspace select should fail for nonexistent workspace', async () => {
        let tp = path.join(__dirname, './WorkspaceTests/WorkspaceFail.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
        }, tr);
    });

    it('workspace new should succeed', async () => {
        let tp = path.join(__dirname, './WorkspaceTests/WorkspaceNewSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('WorkspaceNewSuccessL0 should have succeeded.'), 'Should have printed: WorkspaceNewSuccessL0 should have succeeded.');
        }, tr);
    });

    it('workspace delete should succeed', async () => {
        let tp = path.join(__dirname, './WorkspaceTests/WorkspaceDeleteSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('WorkspaceDeleteSuccessL0 should have succeeded.'), 'Should have printed: WorkspaceDeleteSuccessL0 should have succeeded.');
        }, tr);
    });

    it('workspace show should succeed', async () => {
        let tp = path.join(__dirname, './WorkspaceTests/WorkspaceShowSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('WorkspaceShowSuccessL0 should have succeeded.'), 'Should have printed: WorkspaceShowSuccessL0 should have succeeded.');
        }, tr);
    });

    /* terraform state tests */

    it('state list should succeed', async () => {
        let tp = path.join(__dirname, './StateTests/StateListSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('StateListSuccessL0 should have succeeded.'), 'Should have printed: StateListSuccessL0 should have succeeded.');
        }, tr);
    });

    it('state push should succeed and emit warning', async () => {
        let tp = path.join(__dirname, './StateTests/StatePushWarning.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length >= 1, 'should have at least one warning');
        }, tr);
    });

    it('state show should succeed', async () => {
        let tp = path.join(__dirname, './StateTests/StateShowSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('StateShowSuccessL0 should have succeeded.'), 'Should have printed: StateShowSuccessL0 should have succeeded.');
        }, tr);
    });

    it('state mv should succeed', async () => {
        let tp = path.join(__dirname, './StateTests/StateMvSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('StateMvSuccessL0 should have succeeded.'), 'Should have printed: StateMvSuccessL0 should have succeeded.');
        }, tr);
    });

    it('state rm should succeed', async () => {
        let tp = path.join(__dirname, './StateTests/StateRmSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('StateRmSuccessL0 should have succeeded.'), 'Should have printed: StateRmSuccessL0 should have succeeded.');
        }, tr);
    });

    it('state pull should succeed', async () => {
        let tp = path.join(__dirname, './StateTests/StatePullSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(!tr.stdOutContained('"lineage"'), 'should not print the state');
            assert(tr.stdOutContained('variable=stateFilePath;isOutput=true'), 'should name the file for later steps');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('StatePullSuccessL0 should have succeeded.'), 'Should have printed: StatePullSuccessL0 should have succeeded.');
        }, tr);
    });

    /* terraform fmt tests */

    it('fmt check should succeed when all files are formatted', async () => {
        let tp = path.join(__dirname, './FmtTests/FmtCheckSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('FmtCheckSuccessL0 should have succeeded.'), 'Should have printed: FmtCheckSuccessL0 should have succeeded.');
        }, tr);
    });

    it('fmt check should fail when files need formatting', async () => {
        let tp = path.join(__dirname, './FmtTests/FmtFail.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
        }, tr);
    });

    it('fmt check does not misclassify a stderr-only crash as unformatted files (#826)', async () => {
        let tp = path.join(__dirname, './FmtTests/FmtCheckCrash.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('FmtCheckCrashL0 should have succeeded.'), 'Should have printed: FmtCheckCrashL0 should have succeeded.');
        }, tr);
    });

    it('fmt check surfaces the unformatted-files message, not a generic failure (#826)', async () => {
        let tp = path.join(__dirname, './FmtTests/FmtCheckNotFormatted.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('FmtCheckNotFormattedL0 should have succeeded.'), 'Should have printed: FmtCheckNotFormattedL0 should have succeeded.');
        }, tr);
    });

    /* terraform get tests */

    it('get should succeed', async () => {
        let tp = path.join(__dirname, './GetTests/GetSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 0, 'should have no warnings');
            assert(tr.stdOutContained('GetSuccessL0 should have succeeded.'), 'Should have printed: GetSuccessL0 should have succeeded.');
        }, tr);
    });

    it('get should fail when module download fails', async () => {
        let tp = path.join(__dirname, './GetTests/GetFail.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
        }, tr);
    });

    /* generic backend init tests */

    it('generic backend init should succeed with key=value config args', async () => {
        let tp = path.join(__dirname, './InitTests/Generic/GenericInitSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('GenericInitSuccessL0 should have succeeded.'), 'Should have printed: GenericInitSuccessL0 should have succeeded.');
        }, tr);
    });

    /* hcp backend init tests */

    it('hcp backend init should succeed with token, organization, and workspace', async () => {
        let tp = path.join(__dirname, './InitTests/HCP/HCPInitSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('HCPInitSuccessL0 should have succeeded.'), 'Should have printed: HCPInitSuccessL0 should have succeeded.');
        }, tr);
    });

    /*
     * generic/hcp plan+destroy tests (#1034): both handlers were previously
     * exercised only via init -- these prove handleProvider's no-op is safe
     * end to end through the same plan()/destroy() flow every other provider
     * runs, not merely that the class can be constructed. Deliberately not a
     * full var-file/target-resources/parallelism matrix like AWS/Azure/GCP/
     * OCI get: that logic lives entirely in the base class, already covered
     * there, and neither handler branches on it.
     */

    it('generic backend plan should succeed', async () => {
        let tp = path.join(__dirname, './PlanTests/Generic/GenericPlanSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('GenericPlanSuccessL0 should have succeeded.'));
        }, tr);
    });

    it('generic backend destroy should succeed', async () => {
        let tp = path.join(__dirname, './DestroyTests/Generic/GenericDestroySuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('GenericDestroySuccessL0 should have succeeded.'));
        }, tr);
    });

    it('hcp backend plan should succeed', async () => {
        let tp = path.join(__dirname, './PlanTests/HCP/HCPPlanSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('HCPPlanSuccessL0 should have succeeded.'));
        }, tr);
    });

    it('hcp backend destroy should succeed', async () => {
        let tp = path.join(__dirname, './DestroyTests/HCP/HCPDestroySuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('HCPDestroySuccessL0 should have succeeded.'));
        }, tr);
    });

    /* aws workload identity federation tests */

    it('aws plan should succeed with workload identity federation', async () => {
        let tp = path.join(__dirname, './PlanTests/AWS/AWSPlanWIFSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AWSPlanWIFSuccessL0 should have succeeded.'), 'Should have printed: AWSPlanWIFSuccessL0 should have succeeded.');
        }, tr);
    });

    /* gcp workload identity federation tests */

    it('gcp plan should succeed with workload identity federation', async () => {
        let tp = path.join(__dirname, './PlanTests/GCP/GCPPlanWIFSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('GCPPlanWIFSuccessL0 should have succeeded.'), 'Should have printed: GCPPlanWIFSuccessL0 should have succeeded.');
        }, tr);
    });

    it('oci plan should succeed with workload identity federation', async () => {
        let tp = path.join(__dirname, './PlanTests/OCI/OCIPlanWIFSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('OCIPlanWIFSuccessL0 should have succeeded.'), 'Should have printed: OCIPlanWIFSuccessL0 should have succeeded.');
        }, tr);
    });

    it('oci plan should fail with an invalid WIF identity domain url', async () => {
        let tp = path.join(__dirname, './PlanTests/OCI/OCIPlanWIFFailInvalidDomainUrl.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.errorIssues.some((e) => e.includes('OCI identity domain URL must use HTTPS scheme')), 'should fail with "OCI identity domain URL must use HTTPS scheme". errors: ' + tr.errorIssues);
            assert(tr.stdOutContained('OCIPlanWIFFailInvalidDomainUrlL0 should have failed.'), 'Should have printed: OCIPlanWIFFailInvalidDomainUrlL0 should have failed.');
        }, tr);
    });

    /* aws/gcp/oci invalid auth scheme tests */

    it('aws plan should fail with invalid auth scheme', async () => {
        let tp = path.join(__dirname, './PlanTests/AWS/AWSPlanInvalidAuthScheme.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 0, 'tool should not have been invoked. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
        }, tr);
    });

    it('gcp plan should fail with invalid auth scheme', async () => {
        let tp = path.join(__dirname, './PlanTests/GCP/GCPPlanInvalidAuthScheme.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 0, 'tool should not have been invoked. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
        }, tr);
    });

    it('oci plan should fail with invalid auth scheme', async () => {
        let tp = path.join(__dirname, './PlanTests/OCI/OCIPlanInvalidAuthScheme.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.invokedToolCount === 0, 'tool should not have been invoked. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 1, 'should have one error');
        }, tr);
    });

    /* terraform plan/apply -replace flag tests */

    it('azure plan should succeed with -replace flag', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanWithReplaceAddress.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzurePlanWithReplaceAddressL0 should have succeeded.'), 'Should have printed: AzurePlanWithReplaceAddressL0 should have succeeded.');
        }, tr);
    });

    it('azure apply should succeed with -replace flag', async () => {
        let tp = path.join(__dirname, './ApplyTests/Azure/AzureApplyWithReplaceAddress.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureApplyWithReplaceAddressL0 should have succeeded.'), 'Should have printed: AzureApplyWithReplaceAddressL0 should have succeeded.');
        }, tr);
    });

    /* aws/gcp workload identity federation apply tests */

    it('aws apply should succeed with workload identity federation', async () => {
        let tp = path.join(__dirname, './ApplyTests/AWS/AWSApplyWIFSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AWSApplyWIFSuccessL0 should have succeeded.'), 'Should have printed: AWSApplyWIFSuccessL0 should have succeeded.');
        }, tr);
    });

    it('gcp apply should succeed with workload identity federation', async () => {
        let tp = path.join(__dirname, './ApplyTests/GCP/GCPApplyWIFSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('GCPApplyWIFSuccessL0 should have succeeded.'), 'Should have printed: GCPApplyWIFSuccessL0 should have succeeded.');
        }, tr);
    });

    /* aws/gcp workload identity federation destroy tests */

    it('aws destroy should succeed with workload identity federation', async () => {
        let tp = path.join(__dirname, './DestroyTests/AWS/AWSDestroyWIFSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AWSDestroyWIFSuccessL0 should have succeeded.'), 'Should have printed: AWSDestroyWIFSuccessL0 should have succeeded.');
        }, tr);
    });

    it('gcp destroy should succeed with workload identity federation', async () => {
        let tp = path.join(__dirname, './DestroyTests/GCP/GCPDestroyWIFSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('GCPDestroyWIFSuccessL0 should have succeeded.'), 'Should have printed: GCPDestroyWIFSuccessL0 should have succeeded.');
        }, tr);
    });

    /* terraform show tests */

    it('azure show to console should succeed', async () => {
        let tp = path.join(__dirname, './ShowTests/AzureShowConsoleSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 0, 'the show-to-console capture is now silent too (audit id0) -- no [command] line is echoed. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('Executed Successfully'), 'Should have echoed the captured stdout to the console');
            assert(tr.stdOutContained('AzureShowConsoleSuccessL0 should have succeeded.'), 'Should have printed: AzureShowConsoleSuccessL0 should have succeeded.');
        }, tr);
    });

    it('azure show to console with json warns on sensitive outputs and still echoes the content (audit id0)', async () => {
        let tp = path.join(__dirname, './ShowTests/AzureShowConsoleJsonSensitive.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 0, 'the show-to-console capture is silent -- no [command] line is echoed. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length >= 1, 'should have warned about the sensitive output');
            assert(tr.stdOutContained('"connection_string"'), 'the console path still echoes the captured JSON (outputTo=console is intended to show it)');
            assert(tr.stdOutContained('AzureShowConsoleJsonSensitiveL0 should have succeeded.'));
        }, tr);
    });

    it('azure show to console with json and failOnSensitiveOutputs=true fails BEFORE echoing anything to the console (audit id0)', async () => {
        let tp = path.join(__dirname, './ShowTests/AzureShowConsoleJsonSensitiveStrict.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.stdout.includes('ShowSensitiveOutputsConsoleStrictFailure'),
                'should fail with the strict console sensitive-outputs error. stdout: ' + tr.stdout
            );
            assert(!tr.stdout.includes('SuperSecretConnectionString'),
                'the sensitive value must never reach the console at all under failOnSensitiveOutputs (stronger than the file path, which must delete an already-written file)');
        }, tr);
    });


    it('azure show to file should succeed', async () => {
        let tp = path.join(__dirname, './ShowTests/AzureShowFileSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 0, 'the show-to-file capture is silent -- no [command] line is echoed (#492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureShowFileSuccessL0 should have succeeded.'), 'Should have printed: AzureShowFileSuccessL0 should have succeeded.');
        }, tr);
    });

    it('aws show to console should succeed', async () => {
        let tp = path.join(__dirname, './ShowTests/AWSShowConsoleSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 0, 'the show-to-console capture is now silent too (audit id0) -- no [command] line is echoed. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AWSShowConsoleSuccessL0 should have succeeded.'), 'Should have printed: AWSShowConsoleSuccessL0 should have succeeded.');
        }, tr);
    });

    it('gcp show to console should succeed', async () => {
        let tp = path.join(__dirname, './ShowTests/GCPShowConsoleSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 0, 'the show-to-console capture is now silent too (audit id0) -- no [command] line is echoed. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('GCPShowConsoleSuccessL0 should have succeeded.'), 'Should have printed: GCPShowConsoleSuccessL0 should have succeeded.');
        }, tr);
    });

    /* terraform output tests */

    it('azure output should succeed', async () => {
        let tp = path.join(__dirname, './OutputTests/AzureOutputSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 0, 'the output -json capture is silent -- no [command] line is echoed (#492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureOutputSuccessL0 should have succeeded.'), 'Should have printed: AzureOutputSuccessL0 should have succeeded.');
        }, tr);
    });

    it('aws output should succeed', async () => {
        let tp = path.join(__dirname, './OutputTests/AWSOutputSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 0, 'the output -json capture is silent -- no [command] line is echoed (#492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AWSOutputSuccessL0 should have succeeded.'), 'Should have printed: AWSOutputSuccessL0 should have succeeded.');
        }, tr);
    });

    it('gcp output should succeed', async () => {
        let tp = path.join(__dirname, './OutputTests/GCPOutputSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 0, 'the output -json capture is silent -- no [command] line is echoed (#492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('GCPOutputSuccessL0 should have succeeded.'), 'Should have printed: GCPOutputSuccessL0 should have succeeded.');
        }, tr);
    });

    it('oci output should succeed', async () => {
        let tp = path.join(__dirname, './OutputTests/OCIOutputSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 0, 'the output -json capture is silent -- no [command] line is echoed (#492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('OCIOutputSuccessL0 should have succeeded.'), 'Should have printed: OCIOutputSuccessL0 should have succeeded.');
        }, tr);
    });

    it('aws output rejects a control-character-laced value instead of forwarding it unsanitized', async () => {
        let tp = path.join(__dirname, './OutputTests/AWSOutputControlCharsRejected.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'the command itself should still succeed');
            assert(
                tr.warningIssues.some((w) => w.includes("Output 'malicious_output' failed output-variable validation")),
                'should warn that the malicious output was rejected. warnings: ' + tr.warningIssues
            );
            // #492: execWithStdoutCapture forces silent:true, so terraform's raw
            // `output -json` is no longer echoed to the log at all -- the
            // rejected value must appear NOWHERE in stdout, and separately must
            // never reach an ADO ##vso[task.setvariable] logging command (what a
            // downstream step actually consumes).
            assert(!tr.stdout.includes('rm -rf /'),
                'the raw output -json echo is silenced (#492); the malicious value must not appear anywhere in the log');
            assert(!tr.stdout.includes('##vso[task.setvariable variable=TF_OUT_malicious_output'),
                'the control-character value must never reach a ##vso[task.setvariable] line');
            assert(tr.stdout.includes('##vso[task.setvariable variable=TF_OUT_safe_output'), 'the well-formed sibling output should still be set');
        }, tr);
    });

    it('aws output discloses a sensitive output at debug level when the file will be auto-cleaned (default)', async () => {
        // cleanupOutputFileIfSensitive defaults to true, so the fixture (which
        // sets neither cleanup input) hits the common path: the exposure is
        // already scheduled for deletion at the end of this step, so this
        // disclosure does not need warning severity to be actionable.
        let tp = path.join(__dirname, './OutputTests/AWSOutputSensitiveWarning.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(
                tr.stdout.includes('sensitive output') && tr.stdout.includes('db_password'),
                'should still disclose the sensitive output at debug level. stdout: ' + tr.stdout
            );
            assert(
                !tr.warningIssues.some((w) => w.includes('sensitive output') && w.includes('db_password')),
                'must not warn when auto-cleanup is already scheduled to remove the exposure. warnings: ' + tr.warningIssues
            );
            // #492 (reopen regression floor): the raw `output -json` cleartext --
            // which includes the sensitive value -- must never be echoed to the
            // build log. The ##vso[task.setvariable issecret=true] line still
            // carries the bare value (the agent masks it because setSecret
            // precedes it), so assert on the raw JSON fragment, which can only
            // come from a ToolRunner echo.
            assert(!tr.stdout.includes('"value": "hunter2"'),
                'the raw output -json echo (cleartext sensitive value) must not reach the build log (#492)');
        }, tr);
    });

    it('aws output warns when a sensitive output is written to the JSON file and auto-cleanup is disabled', async () => {
        // The operator explicitly opted out of BOTH cleanup inputs, so the file
        // genuinely persists in cleartext -- the case that keeps full warning
        // severity.
        let tp = path.join(__dirname, './OutputTests/AWSOutputSensitiveWarningNoCleanup.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(
                tr.warningIssues.some((w) => w.includes('sensitive output') && w.includes('db_password')),
                'should warn about the sensitive output when it will not be auto-cleaned. warnings: ' + tr.warningIssues
            );
            assert(!tr.stdout.includes('"value": "hunter2"'),
                'the raw output -json echo (cleartext sensitive value) must not reach the build log (#492)');
        }, tr);
    });

    it('aws output with cleanupOutputFile=true removes the JSON file after the step finishes', async () => {
        let tp = path.join(__dirname, './OutputTests/AWSOutputCleanupRemovesFile.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        const workingDirectory = path.join(os.tmpdir(), 'tf-output-cleanup-test');
        const agentTempDirectory = path.join(os.tmpdir(), 'tf-output-cleanup-agenttemp');
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            // task-lib itself drops a .taskkey file into Agent.TempDirectory;
            // only the task's own output file matters here.
            const remaining = (fs.existsSync(agentTempDirectory) ? fs.readdirSync(agentTempDirectory) : []).filter((f) => f !== '.taskkey');
            assert.strictEqual(remaining.length, 0, `expected the output JSON file to be cleaned up from Agent.TempDirectory, found: ${remaining.join(', ')}`);
            const inWorkingDir = fs.existsSync(workingDirectory) ? fs.readdirSync(workingDirectory) : [];
            assert.strictEqual(inWorkingDir.length, 0, `nothing may be written to the working directory (#492), found: ${inWorkingDir.join(', ')}`);
        }, tr);
        fs.rmSync(workingDirectory, { recursive: true, force: true });
        fs.rmSync(agentTempDirectory, { recursive: true, force: true });
    });

    it('aws output with failOnSensitiveOutputs=true fails when a sensitive output would be retained, and deletes the file', async () => {
        let tp = path.join(__dirname, './OutputTests/AWSOutputSensitiveStrictFails.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        const workingDirectory = path.join(os.tmpdir(), 'tf-output-strict-fail-test');
        const agentTempDirectory = path.join(os.tmpdir(), 'tf-output-strict-fail-agenttemp');
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.stdout.includes('OutputSensitiveOutputsStrictFailure'),
                'should fail with the strict sensitive-outputs error. stdout: ' + tr.stdout
            );
            const remaining = (fs.existsSync(agentTempDirectory) ? fs.readdirSync(agentTempDirectory) : []).filter((f) => f !== '.taskkey');
            assert.strictEqual(remaining.length, 0, `the sensitive output file must be deleted on a strict failure, found: ${remaining.join(', ')}`);
            const inWorkingDir = fs.existsSync(workingDirectory) ? fs.readdirSync(workingDirectory) : [];
            assert.strictEqual(inWorkingDir.length, 0, `nothing may be written to the working directory (#492), found: ${inWorkingDir.join(', ')}`);
        }, tr);
        fs.rmSync(workingDirectory, { recursive: true, force: true });
        fs.rmSync(agentTempDirectory, { recursive: true, force: true });
    });

    it('aws output with failOnSensitiveOutputs=true still succeeds (warning only) when cleanupOutputFile is also set', async () => {
        let tp = path.join(__dirname, './OutputTests/AWSOutputSensitiveStrictCleanup.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        const workingDirectory = path.join(os.tmpdir(), 'tf-output-strict-cleanup-test');
        const agentTempDirectory = path.join(os.tmpdir(), 'tf-output-strict-cleanup-agenttemp');
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(
                tr.stdout.includes('sensitive output') && tr.stdout.includes('db_password'),
                'should still disclose the sensitive output at debug level. stdout: ' + tr.stdout
            );
            assert(
                !tr.warningIssues.some((w) => w.includes('sensitive output') && w.includes('db_password')),
                'cleanupOutputFile is set, so this no longer needs warning severity. warnings: ' + tr.warningIssues
            );
            const remaining = (fs.existsSync(agentTempDirectory) ? fs.readdirSync(agentTempDirectory) : []).filter((f) => f !== '.taskkey');
            assert.strictEqual(remaining.length, 0, `expected the output JSON file to be cleaned up from Agent.TempDirectory, found: ${remaining.join(', ')}`);
            const inWorkingDir = fs.existsSync(workingDirectory) ? fs.readdirSync(workingDirectory) : [];
            assert.strictEqual(inWorkingDir.length, 0, `nothing may be written to the working directory (#492), found: ${inWorkingDir.join(', ')}`);
        }, tr);
        fs.rmSync(workingDirectory, { recursive: true, force: true });
        fs.rmSync(agentTempDirectory, { recursive: true, force: true });
    });

    it('aws output retains the JSON file by default under Agent.TempDirectory (never the working directory) with restrictive permissions', async () => {
        let tp = path.join(__dirname, './OutputTests/AWSOutputFileRetainedByDefault.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        const workingDirectory = path.join(os.tmpdir(), 'tf-output-retain-test');
        const agentTempDirectory = path.join(os.tmpdir(), 'tf-output-retain-agenttemp');
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            const inWorkingDir = fs.existsSync(workingDirectory) ? fs.readdirSync(workingDirectory) : [];
            assert.strictEqual(inWorkingDir.length, 0, `the output file must not be written to the working directory (#492), found: ${inWorkingDir.join(', ')}`);
            const files = (fs.existsSync(agentTempDirectory) ? fs.readdirSync(agentTempDirectory) : []).filter((f) => f !== '.taskkey');
            assert.strictEqual(files.length, 1, `expected exactly one retained output file in Agent.TempDirectory, found: ${files.join(', ')}`);
            const filePath = path.join(agentTempDirectory, files[0]);
            assert(fs.existsSync(filePath), 'the output JSON file should still exist for downstream steps to read');
            assert(
                tr.stdout.includes(filePath),
                `jsonOutputVariablesPath should point downstream steps at the relocated file (${filePath}). stdout: ` + tr.stdout
            );
            if (process.platform !== 'win32') {
                const mode = fs.statSync(filePath).mode & 0o777;
                assert.strictEqual(mode, 0o600, `expected mode 0600, got ${mode.toString(8)}`);
            }
        }, tr);
        fs.rmSync(workingDirectory, { recursive: true, force: true });
        fs.rmSync(agentTempDirectory, { recursive: true, force: true });
    });

    it('aws output with a sensitive output is auto-cleaned up at normal step end by default (#650)', async () => {
        let tp = path.join(__dirname, './OutputTests/AWSOutputSensitiveAutoCleanup.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        const workingDirectory = path.join(os.tmpdir(), 'tf-output-sensitive-autocleanup-test');
        const agentTempDirectory = path.join(os.tmpdir(), 'tf-output-sensitive-autocleanup-agenttemp');
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(
                tr.stdout.includes('sensitive output') && tr.stdout.includes('db_password'),
                'should still disclose the sensitive output at debug level. stdout: ' + tr.stdout
            );
            assert(
                !tr.warningIssues.some((w) => w.includes('sensitive output') && w.includes('db_password')),
                'auto-cleanup is on, so this no longer needs warning severity. warnings: ' + tr.warningIssues
            );
            const remaining = (fs.existsSync(agentTempDirectory) ? fs.readdirSync(agentTempDirectory) : []).filter((f) => f !== '.taskkey');
            assert.strictEqual(remaining.length, 0, `expected the sensitive output JSON file to be auto-cleaned up by default (#650), found: ${remaining.join(', ')}`);
        }, tr);
        fs.rmSync(workingDirectory, { recursive: true, force: true });
        fs.rmSync(agentTempDirectory, { recursive: true, force: true });
    });

    it('aws output with cleanupOutputFileIfSensitive=false retains a sensitive output file at normal step end (#650 opt-out)', async () => {
        let tp = path.join(__dirname, './OutputTests/AWSOutputSensitiveAutoCleanupOptOut.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        const workingDirectory = path.join(os.tmpdir(), 'tf-output-sensitive-autocleanup-optout-test');
        const agentTempDirectory = path.join(os.tmpdir(), 'tf-output-sensitive-autocleanup-optout-agenttemp');
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            const files = (fs.existsSync(agentTempDirectory) ? fs.readdirSync(agentTempDirectory) : []).filter((f) => f !== '.taskkey');
            assert.strictEqual(files.length, 1, `expected the sensitive output file to be retained when opted out (#650), found: ${files.join(', ')}`);
        }, tr);
        fs.rmSync(workingDirectory, { recursive: true, force: true });
        fs.rmSync(agentTempDirectory, { recursive: true, force: true });
    });

    it('aws show -json to file auto-scrubs+deletes a sensitive plan file at normal step end (#802)', async () => {
        let tp = path.join(__dirname, './ShowTests/AWSShowSensitiveAutoCleanup.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        const workingDirectory = path.join(os.tmpdir(), 'tf-show-sensitive-autocleanup-test');
        const showFile = path.join(workingDirectory, 'plan.json');
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(!fs.existsSync(showFile), `expected the sensitive show file to be scrubbed+deleted at normal step end (#802), but it still exists: ${showFile}`);
        }, tr);
        fs.rmSync(workingDirectory, { recursive: true, force: true });
    });

    it('aws show -json to file with cleanupShowFileIfSensitive=false retains the sensitive plan file at normal step end (#802 opt-out)', async () => {
        let tp = path.join(__dirname, './ShowTests/AWSShowSensitiveAutoCleanupOptOut.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        const workingDirectory = path.join(os.tmpdir(), 'tf-show-sensitive-autocleanup-optout-test');
        const showFile = path.join(workingDirectory, 'plan.json');
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(fs.existsSync(showFile), `expected the sensitive show file to be retained when opted out (#802), but it was deleted: ${showFile}`);
        }, tr);
        fs.rmSync(workingDirectory, { recursive: true, force: true });
    });

    it('aws output with malformed -json warns (not debug) for both sensitive-detection and TF_OUT_* export (#783)', async () => {
        let tp = path.join(__dirname, './OutputTests/AWSOutputMalformedJsonWarns.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded (a parse failure is a warning, not an error)');
            assert(
                tr.warningIssues.some((w) => w.includes('no TF_OUT_* variables were set')),
                'setOutputVariables parse failure should surface a warning (not debug-only). warnings: ' + tr.warningIssues,
            );
            assert(
                tr.warningIssues.some((w) => w.includes('sensitive-value safety warning did not run')),
                'warnIfSensitiveOutputFile parse failure should surface a warning (not debug-only). warnings: ' + tr.warningIssues,
            );
            assert(
                !tr.warningIssues.some((w) => w.includes('this is not valid')),
                'a warning must not quote the output it could not parse, which may hold a secret. warnings: ' + tr.warningIssues,
            );
        }, tr);
        fs.rmSync(path.join(os.tmpdir(), 'tf-output-malformed-json-warns-agenttemp'), { recursive: true, force: true });
    });

    /* terraform custom tests */

    it('azure custom command to console should succeed', async () => {
        let tp = path.join(__dirname, './CustomTests/AzureCustomConsoleSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureCustomConsoleSuccessL0 should have succeeded.'), 'Should have printed: AzureCustomConsoleSuccessL0 should have succeeded.');
        }, tr);
    });

    it('aws custom command to console should succeed', async () => {
        let tp = path.join(__dirname, './CustomTests/AWSCustomConsoleSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AWSCustomConsoleSuccessL0 should have succeeded.'), 'Should have printed: AWSCustomConsoleSuccessL0 should have succeeded.');
        }, tr);
    });

    it('CustomCommandUserinfoNotLogged: a credential in customCommand is registered before any line that could show it, and the customCommand= debug line is redacted (#1105)', async () => {
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(path.join(__dirname, './CustomTests/CustomCommandUserinfoNotLogged.js'));
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            const all = (tr.stdout + '\n' + tr.stderr).split('\n');
            const registered = all.findIndex((l) => l.includes('task.setsecret') && l.includes('CUSTOM-TOKEN-xyz'));
            assert(registered >= 0, 'the userinfo password must be registered with the masker');
            const firstVisible = all.findIndex((l) => !l.includes('task.setsecret') && l.includes('CUSTOM-TOKEN-xyz'));
            assert(firstVisible < 0 || firstVisible > registered, `the credential must be registered before the first line that carries it (registered at ${registered}, first visible at ${firstVisible}): ${all[firstVisible]}`);
            const debugLine = all.find((l) => l.includes('customCommand='));
            assert(debugLine && !debugLine.includes('CUSTOM-TOKEN-xyz'), 'the customCommand= debug line must be written redacted. line: ' + debugLine);
        }, tr);
    });

    /* terraform test command tests */

    it('azure test command should succeed', async () => {
        let tp = path.join(__dirname, './TestCommandTests/AzureTestSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureTestSuccessL0 should have succeeded.'), 'Should have printed: AzureTestSuccessL0 should have succeeded.');
        }, tr);
    });

    it('azure test command surfaces TerraformTestFailed with captured detail on a non-zero exit (#826)', async () => {
        let tp = path.join(__dirname, './TestCommandTests/AzureTestFail.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureTestFailL0 should have succeeded.'), 'Should have printed: AzureTestFailL0 should have succeeded.');
        }, tr);
    });

    it('aws test command should succeed', async () => {
        let tp = path.join(__dirname, './TestCommandTests/AWSTestSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AWSTestSuccessL0 should have succeeded.'), 'Should have printed: AWSTestSuccessL0 should have succeeded.');
        }, tr);
    });

    it('gcp test command should succeed', async () => {
        let tp = path.join(__dirname, './TestCommandTests/GCPTestSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('GCPTestSuccessL0 should have succeeded.'), 'Should have printed: GCPTestSuccessL0 should have succeeded.');
        }, tr);
    });

    it('oci test command should succeed', async () => {
        let tp = path.join(__dirname, './TestCommandTests/OCITestSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('OCITestSuccessL0 should have succeeded.'), 'Should have printed: OCITestSuccessL0 should have succeeded.');
        }, tr);
    });

    it('test command without service connection should succeed', async () => {
        let tp = path.join(__dirname, './TestCommandTests/NoAuthTestSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);

        await tr.runAsync();

        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('NoAuthTestSuccessL0 should have succeeded.'), 'Should have printed: NoAuthTestSuccessL0 should have succeeded.');
        }, tr);
    });

    /* backend type decoupling tests */

    it('init with s3 backend and azurerm provider should succeed', async () => {
        let tp = path.join(__dirname, './InitTests/BackendDecoupling/S3BackendAzureProviderInitSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('S3BackendAzureProviderInitSuccessL0 should have succeeded.'));
        }, tr);
    });

    /* cross-cloud state backend credential injection tests (plan/apply/...) */

    it('aws provider + azurerm backend plan should succeed via cross-cloud backend credential injection', async () => {
        let tp = path.join(__dirname, './PlanTests/BackendDecoupling/CrossCloudAwsProviderAzurermBackendPlanSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('CrossCloudAwsProviderAzurermBackendPlanSuccessL0 should have succeeded.'));
        }, tr);
    });

    it('aws provider + s3 backend plan should succeed without any azurerm inputs (same-cloud, no injection)', async () => {
        let tp = path.join(__dirname, './PlanTests/BackendDecoupling/SameCloudAwsProviderS3BackendPlanSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('SameCloudAwsProviderS3BackendPlanSuccessL0 should have succeeded.'));
        }, tr);
    });

    it('aws provider + azurerm backend plan should fail with an actionable error when azurerm backend inputs are missing', async () => {
        let tp = path.join(__dirname, './PlanTests/BackendDecoupling/CrossCloudAwsProviderAzurermBackendPlanMissingBackendInputsFail.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.stdOutContained("Cross-cloud state backend credential setup failed for command 'plan'"), 'should show the actionable cross-cloud error');
        }, tr);
    });

    /* backend workload identity federation tests */

    it('aws init should succeed with workload identity federation', async () => {
        let tp = path.join(__dirname, './InitTests/AWS/AWSInitWIFSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AWSInitWIFSuccessL0 should have succeeded.'));
        }, tr);
    });

    it('gcp init should succeed with workload identity federation', async () => {
        let tp = path.join(__dirname, './InitTests/GCP/GCPInitWIFSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('GCPInitWIFSuccessL0 should have succeeded.'));
        }, tr);
    });

    /* OCI expanded coverage tests */

    it('oci validate should succeed', async () => {
        let tp = path.join(__dirname, './ValidateTests/OCI/OCIValidateSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('OCIValidateSuccessL0 should have succeeded.'));
        }, tr);
    });

    it('oci show to console should succeed', async () => {
        let tp = path.join(__dirname, './ShowTests/OCIShowConsoleSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 0, 'the show-to-console capture is now silent too (audit id0) -- no [command] line is echoed. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('OCIShowConsoleSuccessL0 should have succeeded.'));
        }, tr);
    });

    /* import command tests */

    it('azure import should succeed', async () => {
        let tp = path.join(__dirname, './ImportTests/Azure/AzureImportSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureImportSuccessL0 should have succeeded.'));
        }, tr);
    });

    it('azure import should succeed with terraform variables', async () => {
        let tp = path.join(__dirname, './ImportTests/Azure/AzureImportSuccessWithVars.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureImportSuccessWithVarsL0 should have succeeded.'));
        }, tr);
    });

    /* force-unlock command tests */

    it('azure force-unlock should succeed', async () => {
        let tp = path.join(__dirname, './ForceUnlockTests/Azure/AzureForceUnlockSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length === 1, 'should have one warning about lock removal');
            assert(tr.stdOutContained('AzureForceUnlockSuccessL0 should have succeeded.'));
        }, tr);
    });

    /* show with sensitive output detection tests */

    it('azure show to file with json should detect sensitive outputs and destroy changes', async () => {
        let tp = path.join(__dirname, './ShowTests/AzureShowFileJsonSensitive.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 0, 'the show-to-file capture is silent -- no [command] line is echoed (#492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length >= 1, 'should have warnings about sensitive outputs or destroy changes');
            assert(tr.stdOutContained('AzureShowFileJsonSensitiveL0 should have succeeded.'));
            // #492: the `show -json` capture is silent -- the cleartext plan JSON
            // (which carries the sensitive connection_string value) is written to
            // the requested file only, never echoed to the build log.
            assert(!tr.stdout.includes('"value":"Server=..."'),
                'the raw show -json echo (cleartext sensitive value) must not reach the build log (#492)');
        }, tr);
    });

    it('azure show to file with json detects sensitivity nested under after_sensitive that a one-level scan would miss (design §5.2.7 regression)', async () => {
        let tp = path.join(__dirname, './ShowTests/AzureShowFileJsonNestedSensitiveResourceAttribute.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.warningIssues.length >= 1, 'should have warned about the nested sensitive resource attribute');
            assert(tr.stdOutContained('AzureShowFileJsonNestedSensitiveResourceAttributeL0 should have succeeded.'));
        }, tr);
    });

    it('azure show to file with json and failOnSensitiveOutputs=true fails on sensitive outputs, and deletes the file', async () => {
        let tp = path.join(__dirname, './ShowTests/AzureShowFileJsonSensitiveStrict.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();

        const workingDirectory = path.join(os.tmpdir(), 'tf-show-strict-fail-test');
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(
                tr.stdout.includes('ShowSensitiveOutputsStrictFailure'),
                'should fail with the strict sensitive-outputs error. stdout: ' + tr.stdout
            );
            const remaining = fs.existsSync(workingDirectory) ? fs.readdirSync(workingDirectory) : [];
            assert.strictEqual(remaining.length, 0, `the sensitive show output file must be deleted on a strict failure, found: ${remaining.join(', ')}`);
        }, tr);
        fs.rmSync(workingDirectory, { recursive: true, force: true });
    });

    /* terraform variables tests */

    it('azure plan should succeed with terraform variables', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanSuccessWithVars.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzurePlanSuccessWithVarsL0 should have succeeded.'));
        }, tr);
    });

    it('azure apply should succeed with terraform variables', async () => {
        let tp = path.join(__dirname, './ApplyTests/Azure/AzureApplySuccessWithVars.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureApplySuccessWithVarsL0 should have succeeded.'));
        }, tr);
    });

    /* destroy with variables tests */

    it('azure destroy should succeed with terraform variables', async () => {
        let tp = path.join(__dirname, './DestroyTests/Azure/AzureDestroySuccessWithVars.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureDestroySuccessWithVarsL0 should have succeeded.'));
        }, tr);
    });

    /* parallelism tests */

    it('azure plan should succeed with parallelism', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanSuccessWithParallelism.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzurePlanSuccessWithParallelismL0 should have succeeded.'));
        }, tr);
    });

    it('azure apply should succeed with parallelism', async () => {
        let tp = path.join(__dirname, './ApplyTests/Azure/AzureApplySuccessWithParallelism.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureApplySuccessWithParallelismL0 should have succeeded.'));
        }, tr);
    });

    /* lockfile-readonly init test */

    it('azure init should succeed with lockfile readonly', async () => {
        let tp = path.join(__dirname, './InitTests/Azure/AzureInitSuccessLockfileReadonly.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureInitSuccessLockfileReadonlyL0 should have succeeded.'));
        }, tr);
    });

    /* fmt with diff flag test */

    it('fmt check with diff should succeed', async () => {
        let tp = path.join(__dirname, './FmtTests/FmtCheckDiffSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('FmtCheckDiffSuccessL0 should have succeeded.'));
        }, tr);
    });

    /* test command with filter and junit */

    it('azure test should succeed with filter and junit', async () => {
        let tp = path.join(__dirname, './TestCommandTests/AzureTestWithFilterAndJunit.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureTestWithFilterAndJunitL0 should have succeeded.'));
        }, tr);
    });

    /* refresh command tests */

    it('azure refresh should succeed', async () => {
        let tp = path.join(__dirname, './RefreshTests/Azure/AzureRefreshSuccess.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureRefreshSuccessL0 should have succeeded.'));
        }, tr);
    });

    it('azure refresh should succeed with var-file and target', async () => {
        let tp = path.join(__dirname, './RefreshTests/Azure/AzureRefreshSuccessWithVarFileAndTarget.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'tool should have been invoked one time. actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureRefreshSuccessWithVarFileAndTargetL0 should have succeeded.'));
        }, tr);
    });

    /* var-file input tests */

    it('azure plan should succeed with var-file', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanSuccessWithVarFile.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzurePlanSuccessWithVarFileL0 should have succeeded.'));
        }, tr);
    });

    /* target resources input tests */

    it('azure plan should succeed with target resources', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanSuccessWithTarget.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.invokedToolCount === 1, 'only the live terraform command emits a [command] line (the providers probe capture is silent, #492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzurePlanSuccessWithTargetL0 should have succeeded.'));
        }, tr);
    });

    /* publish plan results tests */

    it('azure plan should succeed and publish plan results as attachment', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanSuccessPublishResults.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            // #492: both invocations (the providers probe and the publishPlanResults
            // plan capture) are silent -- no [command] line reaches the log.
            assert(tr.invokedToolCount === 0, 'both invocations are silent captures; no [command] line may be echoed (#492). actual: ' + tr.invokedToolCount);
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzurePlanSuccessPublishResultsL0 should have succeeded.'));
            // #492: the capture is silent, so plan() must re-echo the captured
            // human-readable plan itself (terraform redacts sensitive values in
            // that format) -- the live log keeps showing the plan.
            assert(tr.stdOutContained('Plan: 1 to add, 0 to change, 0 to destroy.'),
                'the human-readable plan output must still reach the build log via the post-capture echo (#492)');
        }, tr);
    });

    it('azure plan publish results attachment survives temp-file cleanup', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanPublishResultsAttachmentSurvivesCleanup.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzurePlanPublishResultsAttachmentSurvivesCleanupL0 should have succeeded.'));
        }, tr);
    });

    it('azure plan rejects a -json flag in commandOptions combined with publishPlanResults, before running terraform (#492 follow-up)', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanRejectsJsonFlagWithPublishResults.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            // The L0 script itself asserts plan() threw the -json/publishPlanResults
            // rejection and reports Succeeded only if so (mirrors
            // AzureApplyMessageNeutralizesVsoInjectionL0's convention) -- no
            // "terraform plan ... -json ..." exec answer is registered in the mock
            // scenario, so a real attempt to run it would have thrown an unrelated
            // "unable to find mock" error instead, which the L0 script's own message
            // match would have caught.
            assert(tr.stdOutContained('AzurePlanRejectsJsonFlagWithPublishResultsL0 should have succeeded.'));
        }, tr);
    });

    it('azure plan publish results attachment is written with restrictive permissions (#547)', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanPublishResultsAttachmentPermissions.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzurePlanPublishResultsAttachmentPermissionsL0 should have succeeded.'));
        }, tr);
    });

    it('a publishPlanResults-only run emits the byte-identical raw attachment and no summary attachment (backward-compat regression, design §12.3)', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanPublishResultsOnlyBackwardCompat.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzurePlanPublishResultsOnlyBackwardCompatL0 should have succeeded.'));
        }, tr);
    });

    it('azure plan neutralizes a ##vso[...]-shaped line embedded in the human-readable plan text before echoing to the console (audit id9)', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanMessageNeutralizesVsoInjection.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzurePlanMessageNeutralizesVsoInjectionL0 should have succeeded.'));
        }, tr);
    });

    it('passes the legacy terraform-plan-results attachment name raw (task-lib escapes it), not through sanitizeAttachmentName (compat regression)', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanPublishResultsRawNameCompat.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzurePlanPublishResultsRawNameCompatL0 should have succeeded.'));
        }, tr);
    });

    /* structured plan/apply summary tests (design §7) */

    it('azure plan should succeed and publish a redacted structured plan summary attachment', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanSuccessPublishSummary.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzurePlanSuccessPublishSummaryL0 should have succeeded.'));
            // #492: the digest's `terraform show -json <planfile>` capture is
            // silent -- the raw plan JSON must not be echoed to the build log
            // (only the redacted digest file is attached).
            assert(!tr.stdout.includes('"after":{"location":"eastus"}'),
                'the raw show -json echo must not reach the build log (#492)');
        }, tr);
    });

    it('publishPlanSummary rejects logging-command injection characters in the attachment name', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanPublishSummaryNameInjectionRejected.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzurePlanPublishSummaryNameInjectionRejectedL0 should have succeeded.'));
        }, tr);
    });

    it('plan honors a user-supplied -out= in commandOptions (no second injected -out=), builds the digest from the user plan, and leaves the user file after cleanup (#612)', async () => {
        let tp = path.join(__dirname, './PlanTests/Azure/AzurePlanUserOutHonored.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzurePlanUserOutHonoredL0 should have succeeded.'));
        }, tr);
    });

    it('azure apply should succeed and publish a redacted structured apply summary attachment, echoing @message to the console', async () => {
        let tp = path.join(__dirname, './ApplyTests/Azure/AzureApplySuccessPublishResults.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureApplySuccessPublishResultsL0 should have succeeded.'));
        }, tr);
    });

    it('azure apply neutralizes a ##vso[...]-shaped line embedded in an @message before echoing to the console (#678)', async () => {
        let tp = path.join(__dirname, './ApplyTests/Azure/AzureApplyMessageNeutralizesVsoInjection.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureApplyMessageNeutralizesVsoInjectionL0 should have succeeded.'));
        }, tr);
    });

    it('azure apply with publishApplyResults still fails the task on a non-zero exit code, and still attaches the failed-outcome summary', async () => {
        let tp = path.join(__dirname, './ApplyTests/Azure/AzureApplyFailurePublishResultsExitCodePreserved.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureApplyFailurePublishResultsExitCodePreservedL0 should have succeeded.'));
        }, tr);
    });

    it('azure apply with includeDiagnostics unset publishes a structured apply summary with NO diagnostics (safe default, opt-in)', async () => {
        let tp = path.join(__dirname, './ApplyTests/Azure/AzureApplyDefaultOmitsDiagnostics.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureApplyDefaultOmitsDiagnosticsL0 should have succeeded.'));
        }, tr);
    });

    it('azure apply of a saved plan (positional plan file) with publishApplyResults places -json BEFORE the plan file (#613)', async () => {
        let tp = path.join(__dirname, './ApplyTests/Azure/AzureApplySavedPlanPublishResults.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureApplySavedPlanPublishResultsL0 should have succeeded.'));
        }, tr);
    });

    it('azure apply structured path surfaces terraform stderr on a non-zero exit instead of swallowing it (#613)', async () => {
        let tp = path.join(__dirname, './ApplyTests/Azure/AzureApplySavedPlanStderrSurfaced.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureApplySavedPlanStderrSurfacedL0 should have succeeded.'));
        }, tr);
    });

    /* structured destroy/state summary tests (Phase 5 §5.5) */

    it('azure destroy should succeed and publish a redacted structured plan summary attachment with planMode "destroy"', async () => {
        let tp = path.join(__dirname, './DestroyTests/Azure/AzureDestroySuccessPublishSummary.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureDestroySuccessPublishSummaryL0 should have succeeded.'));
        }, tr);
    });

    it('azure destroy with publishPlanSummary still fails the task on a non-zero exit code, and still attaches the destroy summary', async () => {
        let tp = path.join(__dirname, './DestroyTests/Azure/AzureDestroyFailurePublishSummaryExitCodePreserved.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureDestroyFailurePublishSummaryExitCodePreservedL0 should have succeeded.'));
        }, tr);
    });

    it('a destroy run without publishPlanSummary emits no terraform-plan-summary attachment (backward-compat regression)', async () => {
        let tp = path.join(__dirname, './DestroyTests/Azure/AzureDestroyPublishSummaryBackwardCompat.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureDestroyPublishSummaryBackwardCompatL0 should have succeeded.'));
        }, tr);
    });

    it('destroy honors a user-supplied -out= in commandOptions (no second injected -out=) (#612 sibling)', async () => {
        let tp = path.join(__dirname, './DestroyTests/Azure/AzureDestroyUserOutHonored.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureDestroyUserOutHonoredL0 should have succeeded.'));
        }, tr);
    });

    it('azure show should succeed and publish a redacted structured state summary attachment', async () => {
        let tp = path.join(__dirname, './ShowTests/AzureShowStateSuccessPublishSummary.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureShowStateSuccessPublishSummaryL0 should have succeeded.'));
            // The primary `show` runs with outputTo=console -- that echo is the
            // user's explicit choice and must be preserved...
            assert(tr.stdOutContained('No state.'),
                'the console show output the user asked for must still reach the log');
            // ...but the separate `show -json` state capture behind the digest is
            // silent (#492): raw current-state JSON (every attribute in
            // cleartext) must never be echoed to the build log.
            assert(!tr.stdout.includes('"tenant_id":"00000000-0000-0000-0000-000000000000"'),
                'the raw state show -json echo must not reach the build log (#492)');
        }, tr);
    });

    it('publishStateResults rejects logging-command injection characters in the attachment name', async () => {
        let tp = path.join(__dirname, './ShowTests/AzureShowStatePublishSummaryNameInjectionRejected.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureShowStatePublishSummaryNameInjectionRejectedL0 should have succeeded.'));
        }, tr);
    });

    it('a show run without publishStateResults emits no terraform-state-summary attachment (backward-compat regression)', async () => {
        let tp = path.join(__dirname, './ShowTests/AzureShowPublishSummaryBackwardCompat.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureShowPublishSummaryBackwardCompatL0 should have succeeded.'));
        }, tr);
    });

    it('publishStateResults has no effect on a planfile show (positional-argument heuristic gate)', async () => {
        let tp = path.join(__dirname, './ShowTests/AzureShowPlanFileSkipsStateSummary.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors');
            assert(tr.stdOutContained('AzureShowPlanFileSkipsStateSummaryL0 should have succeeded.'));
        }, tr);
    });

    /* parent handler error tests */

    it('unknown provider should fail with descriptive error', async () => {
        let tp = path.join(__dirname, './ParentHandlerTests/UnknownProvider.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.failed, 'task should have failed');
            assert(tr.errorIssues.some((e) => e.includes('UnknownProviderL0 should have failed.')), 'should fail with "UnknownProviderL0 should have failed.". errors: ' + tr.errorIssues);
        }, tr);
    });

    /* environment variable helper tests */

    it('EnvironmentVariableHelper should set, track, re-register, and clear variables', async () => {
        let tp = path.join(__dirname, './EnvironmentVariableTests/EnvironmentVariableHelper.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    it('EnvironmentVariableHelper should handle empty name and value gracefully', async () => {
        let tp = path.join(__dirname, './EnvironmentVariableTests/EnvironmentVariableEdgeCases.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    /* emergency cleanup tests */

    it('emergencyCleanup should clear tracked environment variables', async () => {
        let tp = path.join(__dirname, './EmergencyCleanupTests/EmergencyCleanup.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    /* resource address regex tests */

    it('RESOURCE_ADDRESS_RE should accept valid and reject invalid addresses', async () => {
        let tp = path.join(__dirname, './ResourceAddressTests/ResourceAddress.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    /* command arg token tests */

    it('parseVarFileTokens/parseTargetTokens keep space-containing values as single tokens', async () => {
        let tp = path.join(__dirname, './CommandArgsTests/CommandArgs.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

    /* PEM normalizer tests */

    it('normalizePem should normalize valid keys and reject malformed input', async () => {
        let tp = path.join(__dirname, './PemNormalizerTests/PemNormalizer.js');
        let tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert(tr.succeeded, 'task should have succeeded');
            assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
        }, tr);
    });

});
