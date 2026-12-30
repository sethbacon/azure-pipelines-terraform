import tasks = require('azure-pipelines-task-lib/task');
import { ToolRunner } from 'azure-pipelines-task-lib/toolrunner';
import { TerraformAuthorizationCommandInitializer } from './terraform-commands';
import { BaseTerraformCommandHandler } from './base-terraform-command-handler';
import { EnvironmentVariableHelper, readUrlInput, readSecretInput } from '@4cloudguru/pipeline-task-ado';
import { generateIdToken } from '@4cloudguru/pipeline-task-ado';
import { exchangeOidcForUpst, validateIdentityDomainUrl } from '@4cloudguru/pipeline-task-ado';
import { writeSecretFile, tightenFilePermissions } from '@4cloudguru/pipeline-task-ado';
import { assertPlainUrlBase, normalizePem } from '@4cloudguru/pipeline-task-core';
import { resolveWifTempDir } from './temp-dir';
import {
    FINGERPRINT_PATTERN,
    neutralizeEnvironmentVariables,
    OCID_PATTERN,
    REGION_PATTERN,
    requireIdentityField,
    requireSecretField,
    assertIdentityValue,
} from './credential-guards';

/**
 * The configuration of the `oci` command line, for local-exec provisioners and
 * external data sources that call it. Terraform's oci provider reads none of these
 * names (#1380). Cleared so an inherited config file or profile on a self-hosted agent
 * cannot send those calls to a different tenancy/user (#187).
 */
const OCI_COMPETING_CREDENTIAL_ENV = [
    'OCI_CLI_CONFIG_FILE',
    'OCI_CLI_PROFILE',
    'OCI_CLI_AUTH',
    'OCI_CLI_TENANCY',
    'OCI_CLI_USER',
    'OCI_CLI_FINGERPRINT',
    'OCI_CLI_KEY_FILE',
    'OCI_CLI_REGION',
] as const;

/**
 * The TF_VAR_* identity values the API-key branch of this handler injects and
 * the WIF branch does not: a WIF run on an agent that inherited them (a previous
 * API-key step in the same job, an operator variable) would hand the provider a
 * user OCID, fingerprint and key path that describe a DIFFERENT identity than
 * the one the security token was minted for. TF_VAR_tenancy_ocid and
 * TF_VAR_region are not here because the WIF branch sets them itself
 * (azure-pipelines-terraform#1107 finding 3).
 */
const OCI_API_KEY_TF_VAR_ENV = [
    'TF_VAR_user_ocid',
    'TF_VAR_fingerprint',
    'TF_VAR_private_key_path',
];

/**
 * An inline private key, which the oci provider uses before the key file this handler
 * gives it (#1381). It reads every setting from `TF_VAR_<name>` first and from
 * `OCI_<NAME>` second (provider 9.12.1), so what the handler sets as TF_VAR_* already
 * wins over an inherited OCI_*, and only this one has to be cleared. The OCI_* names are
 * otherwise left alone: on Windows, OCI_AUTH and the OCI_auth of the state backend are
 * one variable. A key password selects no identity and may belong to the connection's key.
 */
const OCI_PROVIDER_INLINE_KEY_ENV = ['TF_VAR_private_key', 'OCI_PRIVATE_KEY'];

/**
 * Every variable Terraform's native `oci` state backend reads an identity from:
 * `OCI_<attribute>` first, then the bare attribute name, plus OCI_HOME_OVERRIDE,
 * which moves the `~/.oci/config` it reads a profile from (terraform 1.17.2,
 * #1304). Cleared before a backend identity is applied, so an inherited value
 * cannot replace or reshape it -- an inline private_key, for one, is preferred
 * over private_key_path. Bare `region` is left alone: it is a generic name, and
 * OCI_region, which outranks it, is always set.
 */
const OCI_BACKEND_CREDENTIAL_ENV = [
    'OCI_auth', 'auth',
    'OCI_tenancy_ocid', 'tenancy_ocid',
    'OCI_user_ocid', 'user_ocid',
    'OCI_fingerprint', 'fingerprint',
    'OCI_private_key', 'private_key',
    'OCI_private_key_path', 'private_key_path',
    'OCI_private_key_password', 'private_key_password',
    'OCI_config_file_profile', 'config_file_profile',
    'OCI_region',
    'OCI_HOME_OVERRIDE',
] as const;

/** One identity's validated WIF inputs: the provider's, or the state backend's. */
interface OciWifInputs {
    identityDomainUrl: string;
    clientId: string;
    tenancyOcid: string;
    region: string;
}

/** A minted WIF session: what a security-token profile names. */
interface OciWifSession {
    tenancyOcid: string;
    region: string;
    privateKeyPath: string;
    upstPath: string;
    fingerprint: string;
}

/** The API-key profile of a service connection. */
function apiKeyConfig(tenancy: string, user: string, region: string, fingerprint: string, keyFilePath: string): string {
    return [
        '[DEFAULT]',
        `tenancy=${tenancy}`,
        `user=${user}`,
        `region=${region}`,
        `fingerprint=${fingerprint}`,
        `key_file=${keyFilePath}`,
    ].join('\n') + '\n';
}

/** The `[DEFAULT]` security-token profile both the provider and the backend read. */
function sessionConfig(session: OciWifSession): string {
    return [
        '[DEFAULT]',
        `tenancy=${session.tenancyOcid}`,
        `region=${session.region}`,
        `key_file=${session.privateKeyPath}`,
        `fingerprint=${session.fingerprint}`,
        `security_token_file=${session.upstPath}`,
    ].join('\n') + '\n';
}
import path = require('path');
import crypto = require('crypto');
import { randomUUID as uuidV4 } from 'crypto';
import fs = require('fs');

// Re-exported for backward compatibility: existing tests and any external
// consumers import `resolveWifTempDir` from this module. The implementation
// now lives in `./temp-dir` and is shared with the AWS/GCP handlers, whose
// ephemeral WIF token/credential files follow the same Agent.TempDirectory
// preference.
export { resolveWifTempDir } from './temp-dir';

const OCI_TENANCY_OCID_RE = /^ocid1\.tenancy\.[a-z0-9.-]+$/;
const OCI_REGION_RE = /^[a-z0-9-]+$/;

/**
 * Validates the tenancy OCID before it is interpolated into the synthetic OCI
 * INI config (consumed via OCI_CLI_CONFIG_FILE). Without this, an embedded
 * newline could inject or override config keys (e.g. a crafted tenancy value
 * introducing its own key_file= line). The character set matches the OCID
 * grammar OCI itself uses, so no legitimate tenancy OCID is rejected.
 */
export function validateOciTenancyOcid(value: string, inputName = 'ociWifTenancyOcid'): string {
    if (!OCI_TENANCY_OCID_RE.test(value)) {
        throw new Error(`Invalid ${inputName} '${value}': must match the tenancy OCID grammar (ocid1.tenancy.<realm>...<unique-id>), with no embedded newlines or special characters.`);
    }
    return value;
}

/** Same INI-injection concern as validateOciTenancyOcid, for the region field. */
export function validateOciRegion(value: string, inputName = 'ociWifRegion'): string {
    if (!OCI_REGION_RE.test(value)) {
        throw new Error(`Invalid ${inputName} '${value}': must contain only lowercase letters, digits, and hyphens.`);
    }
    return value;
}

/**
 * Validates an OCI pre-authenticated request (PAR) URL and returns it escaped for
 * safe interpolation into the generated HCL `backend "http"` block's quoted `address`
 * string (config-<uuid>.tf). The PAR URL embeds a bearer token in its /p/<token>/
 * segment, so the caller MUST tasks.setSecret() it BEFORE calling this — the errors
 * thrown here deliberately never include the URL value. Enforces a parseable https://
 * URL, rejects control characters (CR/LF/TAB and the rest of C0, which new URL()
 * strips for parsing but would otherwise survive into the generated HCL string),
 * and rejects Terraform/shell template syntax (${ %{ $(( `) that could break out
 * of the interpolation; backslashes and double-quotes are backslash-escaped so the
 * value cannot terminate the surrounding HCL string.
 */
export function validateAndEscapeOciParUrl(parUrl: string): string {
    let parsedUrl: URL;
    try {
        parsedUrl = new URL(parUrl);
    } catch {
        // Do not interpolate the PAR URL into the error: it is a bearer credential.
        throw new Error('OCI PAR URL is not a valid URL.');
    }
    if (parsedUrl.protocol !== 'https:') {
        throw new Error("OCI PAR URL must use HTTPS scheme.");
    }
    // Reject control characters outright (#548): new URL() silently strips
    // embedded tabs/newlines for PARSING, but the raw value is what gets
    // interpolated, so an embedded CR/LF would reach the quoted HCL `address`
    // string. Mirrors the anchored newline rejection in
    // validateOciTenancyOcid/validateOciRegion.
    if (/[\u0000-\u001f\u007f]/.test(parUrl)) {
        throw new Error('OCI PAR URL contains a control character (e.g. newline or tab), which is not allowed.');
    }
    const forbiddenPatterns = ['${', '%{', '$((', '`'];
    for (const pattern of forbiddenPatterns) {
        if (parUrl.includes(pattern)) {
            throw new Error(`OCI PAR URL contains forbidden template syntax: '${pattern}' is not allowed.`);
        }
    }
    return parUrl.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export class TerraformCommandHandlerOCI extends BaseTerraformCommandHandler {
    // Set by setupBackend() when this run generated a fresh OCI PAR backend
    // config file -- tells afterInit() whether the .terraform/terraform.tfstate
    // cache terraform init is about to (re-)write needs default-secure
    // permission tightening (#675).
    private parBackendGeneratedThisInit = false;

    constructor() {
        super();
        this.providerName = "oci";
    }

    private getPrivateKeyFilePath(privateKey: string) {
        // Mask the raw value first: a service connection may deliver the key
        // flattened to a single line (which itself starts with "-----BEGIN"),
        // so no boundary-line filtering here.
        for (const line of privateKey.split('\n')) {
            const trimmed = line.trim();
            if (trimmed) EnvironmentVariableHelper.registerSecret(trimmed);
        }
        const normalized = normalizePem(privateKey);
        // ADO's log masker matches per line, not across embedded newlines, so
        // the normalized (always multi-line) form needs its own per-line
        // masking too -- registering the raw string alone would never match
        // this byte-different on-disk form if it were ever echoed to a log.
        for (const line of normalized.split('\n')) {
            const trimmed = line.trim();
            if (trimmed && !trimmed.startsWith('-----')) EnvironmentVariableHelper.registerSecret(trimmed);
        }
        const privateKeyFilePath = path.join(resolveWifTempDir(), `keyfile-${uuidV4()}.pem`);
        writeSecretFile(privateKeyFilePath, normalized);
        this.trackTempFile(privateKeyFilePath);
        return privateKeyFilePath;
    }

    /**
     * The PAR mode's `http` backend authenticates with the PAR URL alone, so it
     * reads no service connection (#1304: it used to require one and ignore it).
     */
    private setupParBackend() {
        // Unfortunately this seems not to work with OCI provider for the tf statefile
        // https://developer.hashicorp.com/terraform/language/settings/backends/configuration#command-line-key-value-pairs
        //this.backendConfig.set('address', tasks.getInput("PAR url", true));
        //this.backendConfig.set('path', tasks.getInput("PAR path", true));
        //this.backendConfig.set('scheme', 'https');
        //PAR = OCI Object Storage preauthenticated request (for the statefile bucket)

        // Instead, will create a backend.tf config file for it in-flight when generate option was selected 'yes' (the default setting)
        if (tasks.getInput("backendOCIConfigGenerate", true) === 'yes') {
            tasks.debug('Generating backend tf statefile config.');
            const parUrl = (readSecretInput("backendOCIPar", true) || '');

            // The OCI pre-authenticated request (PAR) URL embeds a long secret token in
            // its /p/<token>/ path segment; possession of the whole URL grants read/write
            // to the Terraform state bucket, so it is a bearer credential. Register it as
            // a secret before any validation/interpolation (or error message) so it is
            // masked in build logs, matching how every other credential in this task is
            // handled.
            if (parUrl) {
                EnvironmentVariableHelper.registerSecret(parUrl);
            }
            // Validate the PAR URL (https-only, reject template-injection syntax) and
            // escape it for safe interpolation into the generated HCL address string.
            // parUrl was tasks.setSecret()'d above, so validation errors never leak it.
            const escapedParUrl = validateAndEscapeOciParUrl(parUrl);
            let config = "";
            config = config + "terraform {\n backend \"http\" {\n";
            config = config + " address = \"" + escapedParUrl + "\"\n";
            config = config + " update_method = \"PUT\"\n }\n }\n";

            const workingDirectory = tasks.getInput("workingDirectory") || '';
            // The config file must live INSIDE the working directory — terraform
            // init only loads *.tf files from there — so it cannot be relocated to
            // Agent.TempDirectory. Because the embedded PAR URL is a bearer
            // credential, the write goes through the shared writeSecretFile
            // primitive (exclusive O_EXCL create + 0600 on Unix, restrictive DACL
            // on Windows, fail closed) like every other secret file in this task,
            // instead of a plain symlink-following write plus a separate chmod
            // (#545); the uuid filename keeps the exclusive create collision-free.
            // Two-argument path.resolve (matching show()/custom()'s pattern in the
            // base handler): the single-argument form below treats a leading '/'
            // -- which `${workingDirectory}/...` produces when workingDirectory is
            // an explicit empty string in YAML -- as already absolute, escaping to
            // the filesystem root rather than resolving against cwd (#1031).
            const tfConfigFilePath = path.resolve(workingDirectory, `config-${uuidV4()}.tf`);
            writeSecretFile(tfConfigFilePath, config);
            this.trackTempFile(tfConfigFilePath);
            tasks.debug('Generating backend tf statefile config done.');
            this.registerOciBackendCacheForCleanup(workingDirectory);
            this.parBackendGeneratedThisInit = true;
        }
    }

    /**
     * Opt-in (default off), best-effort scrub of the OCI PAR bearer credential
     * that `terraform init` copies into `<workingDirectory>/.terraform/terraform.tfstate`
     * when this backend is generated (#675). Default off because most
     * pipelines run separate init/plan/apply steps against the *same* working
     * directory and each later step needs this cache to still be present --
     * the 'cleanupOCIBackendCache' input documents that it must only be
     * enabled on the last terraform command touching a given working
     * directory. Registering into `tempFiles` (rather than deleting inline)
     * reuses the existing scrub-then-unlink cleanup path (and its emergency/
     * SIGTERM coverage) uniformly with every other tracked credential file.
     */
    private registerOciBackendCacheForCleanup(workingDirectory: string): void {
        if (!tasks.getBoolInput("cleanupOCIBackendCache", false)) return;
        // Two-argument form -- see the #1031 comment on the config-file resolve
        // above.
        this.trackTempFile(path.resolve(workingDirectory, '.terraform/terraform.tfstate'));
    }

    /**
     * The third route to {@link registerOciBackendCacheForCleanup}, beside
     * `setupBackend()` (init) and `handleProvider()` (plan/apply/destroy/
     * refresh/import/output/show/custom): `workspace`, `state` and
     * `forceUnlock` run terraform against an already-`init`-ed working
     * directory with no provider auth at all, so before this override they
     * reached neither entry point and the opt-in scrub silently did nothing
     * there — the gap the `cleanupOCIBackendCache` help text used to admit
     * (#675, option 3).
     *
     * Same gating and the same safety argument as the `handleProvider()`
     * registration: it fires only on the operator's explicit
     * `cleanupOCIBackendCache` opt-in (so no default changes), and scrubbing a
     * cache that turns out not to exist is a no-op via `scrubAndUnlink`'s own
     * existence check. Not gated on `backendOCIConfigGenerate` for the reason
     * given there — that input's group is only visible/defaulted for
     * `command = init`.
     */
    protected async onStateTouchingCommand(workingDirectory: string): Promise<void> {
        this.registerOciBackendCacheForCleanup(workingDirectory);
    }

    /**
     * Default-secure companion to the opt-in scrub above (#675): whenever this
     * run generated a fresh OCI PAR backend, `terraform init` copies the PAR
     * bearer URL into `<workingDirectory>/.terraform/terraform.tfstate` under
     * the agent's default umask -- readable well beyond just the pipeline
     * account on a reused/self-hosted agent. Unlike the opt-in cache above,
     * this cannot wait for an explicit flag: it always tightens that file's
     * permissions to the current user only, invoked via the base class's
     * afterInit() hook, while still leaving the cache's *content* in place for
     * later init/plan/apply steps against the same working directory. Reuses
     * tightenFilePermissions (secure-temp.ts) -- the primitive already used by
     * secure-file-loader.ts for hardening a file this task did not write
     * itself -- rather than writeSecretFile, since the cache already exists on
     * disk by the time we get here. A no-op if the cache file doesn't exist
     * (e.g. init never reached the backend-init phase, or a future Terraform
     * http backend implementation stops writing it).
     *
     * `initFailed` (#675 follow-up): the base class now invokes this from a
     * `finally` around `terraform init`'s own execAsync, so it runs whether
     * init succeeded OR failed (e.g. backend configured fine, but a later
     * provider-install phase failed and rejected). On the SUCCESS path this
     * stays fail-closed exactly as before: a hardening failure fails this init
     * step rather than silently leaving the cache over-exposed. On the FAILURE
     * path this goes best-effort -- init() is about to re-throw the real init
     * error unchanged, and a hardening failure here must never mask or replace
     * it, so it is caught and reported as a warning instead.
     */
    protected async afterInit(initFailed: boolean): Promise<void> {
        if (!this.parBackendGeneratedThisInit) return;
        const workingDirectory = tasks.getInput("workingDirectory") || '';
        // Two-argument form -- see the #1031 comment on the config-file resolve
        // above.
        const cacheFilePath = path.resolve(workingDirectory, '.terraform/terraform.tfstate');
        if (!fs.existsSync(cacheFilePath)) return;
        if (initFailed) {
            try {
                tightenFilePermissions(cacheFilePath);
            } catch (error) {
                tasks.warning(`Failed to tighten permissions on the OCI PAR backend cache after a failed terraform init: ${error instanceof Error ? error.message : String(error)}`);
            }
            return;
        }
        tightenFilePermissions(cacheFilePath);
    }

    /**
     * Plan-file sibling of afterInit() above (#675 follow-up): Terraform's
     * config-snapshot plan format embeds the ACTIVE backend config -- including
     * an OCI PAR bearer URL, exactly like `.terraform/terraform.tfstate` -- into
     * every saved plan file, so a plan/destroy step against an OCI PAR backend
     * leaves an equally-live credential in whatever `-out=` file it produced.
     * Unlike afterInit(), this cannot gate on `parBackendGeneratedThisInit`:
     * plan/destroy commonly run as their OWN pipeline step, a separate process
     * from the `init` that originally generated the backend (that flag is
     * in-process-only and would be false here even against a genuinely
     * OCI-PAR-backed working directory). This handler is only ever
     * instantiated for `provider: oci`, so tightening every plan file it
     * produces is a safe, idempotent action, the same "safe even if this
     * working directory turns out not to have an OCI PAR backend after all"
     * reasoning `registerOciBackendCacheForCleanup` above already relies on --
     * a no-op via the `fs.existsSync` guard if `planFilePath` doesn't exist --
     * though a successful command whose plan file is missing warns rather than
     * returning silently, so a mis-derived path cannot quietly disable this.
     *
     * `commandFailed` mirrors afterInit()'s `initFailed`: fail-closed (throws)
     * when the command that produced this plan file succeeded, best-effort/warn
     * (never masks the command's own error) when it did not.
     */
    protected async afterPlanFileWritten(planFilePath: string, commandFailed: boolean): Promise<void> {
        if (!fs.existsSync(planFilePath)) {
            // After a SUCCESSFUL command the file should be there; its absence means the
            // path we derived disagrees with what Terraform actually wrote, and the real
            // plan file keeps the agent's default permissions (#875). On the failure path
            // an absent plan file is expected, so stay silent there.
            if (!commandFailed) {
                tasks.warning(`Could not tighten permissions on the saved Terraform plan file: nothing exists at "${planFilePath}". A plan file saved elsewhere keeps the agent's default permissions and embeds the active backend config, including the OCI PAR bearer URL.`);
            }
            return;
        }
        if (commandFailed) {
            try {
                tightenFilePermissions(planFilePath);
            } catch (error) {
                tasks.warning(`Failed to tighten permissions on the saved Terraform plan file after a failed command: ${error instanceof Error ? error.message : String(error)}`);
            }
            return;
        }
        tightenFilePermissions(planFilePath);
    }

    public async handleBackend(terraformToolRunner: ToolRunner): Promise<void> {
        if (this.resolveStateBackend() === 'objectStorage') {
            const backendServiceName = tasks.getInput("backendServiceOCI", true)!;
            // Where the state lives, not who may read it: terraform caches every
            // -backend-config value in .terraform/terraform.tfstate, so the
            // identity goes in OCI_* variables below instead (measured: values
            // supplied that way are recorded as null in that cache).
            this.backendConfig.set('bucket', tasks.getInput("backendOCIBucket", true)!);
            this.backendConfig.set('namespace', tasks.getInput("backendOCINamespace", true)!);
            this.backendConfig.set('key', tasks.getInput("backendOCIKey", true)!);
            await this.applyObjectStorageCredentials('backend', backendServiceName);
        } else {
            this.setupParBackend();
        }
        this.applyBackendConfig(terraformToolRunner);
    }

    /** `par` (the default, an `http` backend) or `objectStorage` (Terraform's native `oci` backend). */
    private resolveStateBackend(): 'par' | 'objectStorage' {
        const value = tasks.getInput("backendOCIStateBackend", false) || 'par';
        if (value !== 'par' && value !== 'objectStorage') {
            throw new Error(`Invalid backendOCIStateBackend '${value}': expected 'par' or 'objectStorage'.`);
        }
        return value;
    }

    /**
     * Supplies the native `oci` backend's identity before a state command
     * (plan/apply/...). backend-detection maps only the `oci` backend type here;
     * the PAR mode's `http` backend is never detected, because its cached URL
     * carries its own access.
     *
     * Uses the backend inputs when the step names backendServiceOCI. A same-cloud
     * step that names none falls back to the provider's identity, which then reads
     * state as it does for s3 and gcs. The provider pass cannot do that itself:
     * the backend reads none of the variables its WIF branch sets (#1304).
     * Every other step must name the backend connection.
     */
    public async configureBackendCredentials(): Promise<void> {
        const backendServiceName = tasks.getInput("backendServiceOCI", false);
        if (backendServiceName) {
            await this.applyObjectStorageCredentials('backend', backendServiceName);
        } else if (tasks.getInput("provider", false) === 'oci') {
            tasks.debug('No backendServiceOCI on this step; the oci state backend uses the provider identity.');
            await this.applyObjectStorageCredentials('provider', tasks.getInput("environmentServiceNameOCI", true)!);
        } else {
            tasks.getInput("backendServiceOCI", true);
        }
    }

    /**
     * Gives Terraform's native `oci` backend one identity, through the variables
     * it reads: `OCI_<attribute>` and, for a security token, a profile in
     * `$OCI_HOME_OVERRIDE/.oci/config` (its only config-path override). Measured on
     * terraform 1.17.2 against a local capture server (#1304). None of these names
     * is one the provider pass sets or clears, so a backend identity applied here
     * survives it.
     */
    private async applyObjectStorageCredentials(identity: 'backend' | 'provider', serviceName: string): Promise<void> {
        const scheme = this.resolveAuthScheme(identity === 'backend' ? "backendAuthSchemeOCI" : "environmentAuthSchemeOCI");
        if (scheme === "WorkloadIdentityFederation") {
            // Validated before anything is minted (#1029), as in handleProviderWIF.
            const wif = identity === 'backend' ? this.readBackendWifInputs() : this.readProviderWifInputs();
            const oidcToken = await generateIdToken(serviceName);
            EnvironmentVariableHelper.registerSecret(oidcToken);
            const session = await this.exchangeWifSession(oidcToken, wif);
            const { home } = this.writeProfile('oci-backend-home', sessionConfig(session));

            neutralizeEnvironmentVariables(OCI_BACKEND_CREDENTIAL_ENV, "OCI Object Storage backend (Workload Identity Federation)");
            EnvironmentVariableHelper.setEnvironmentVariable("OCI_auth", "SecurityToken");
            EnvironmentVariableHelper.setEnvironmentVariable("OCI_config_file_profile", "DEFAULT");
            EnvironmentVariableHelper.setEnvironmentVariable("OCI_region", session.region);
            EnvironmentVariableHelper.setEnvironmentVariable("OCI_HOME_OVERRIDE", home, false, true);
            return;
        }

        // The same reads, guards and grammars as handleProvider's API-key branch.
        const rawPrivateKey = requireSecretField(serviceName, "privateKey", { source: 'auth-migrating-from-data' });
        const tenancy = requireIdentityField(serviceName, "tenancy", { source: 'data', pattern: OCID_PATTERN, description: 'OCID' });
        const user = requireIdentityField(serviceName, "user", { source: 'data', pattern: OCID_PATTERN, description: 'OCID' });
        const region = requireIdentityField(serviceName, "region", { source: 'data', pattern: REGION_PATTERN, description: 'region identifier' });
        const fingerprint = requireIdentityField(serviceName, "fingerprint", { source: 'data', pattern: FINGERPRINT_PATTERN, description: 'key fingerprint' });
        const privateKeyFilePath = this.getPrivateKeyFilePath(rawPrivateKey);

        neutralizeEnvironmentVariables(OCI_BACKEND_CREDENTIAL_ENV, "OCI Object Storage backend (API key)");
        EnvironmentVariableHelper.setEnvironmentVariable("OCI_auth", "ApiKey");
        EnvironmentVariableHelper.setEnvironmentVariable("OCI_tenancy_ocid", tenancy, false, true);
        EnvironmentVariableHelper.setEnvironmentVariable("OCI_user_ocid", user, false, true);
        EnvironmentVariableHelper.setEnvironmentVariable("OCI_fingerprint", fingerprint, false, true);
        EnvironmentVariableHelper.setEnvironmentVariable("OCI_private_key_path", privateKeyFilePath, false, true);
        EnvironmentVariableHelper.setEnvironmentVariable("OCI_region", region);
    }

    /**
     * Writes an OCI profile to `<home>/.oci/config` in a directory of its own. The provider
     * and the native backend take no path for that file, only another home.
     */
    private writeProfile(prefix: string, profile: string): { home: string; configPath: string } {
        const home = path.join(resolveWifTempDir(), `${prefix}-${uuidV4()}`);
        const configDir = path.join(home, '.oci');
        fs.mkdirSync(configDir, { recursive: true, mode: 0o700 });
        this.trackTempDirectory(home);
        this.trackTempDirectory(configDir);
        const configPath = path.join(configDir, 'config');
        writeSecretFile(configPath, profile);
        this.trackTempFile(configPath);
        return { home, configPath };
    }

    public async handleProvider(command: TerraformAuthorizationCommandInitializer): Promise<void> {
        // Non-init commands (plan/apply/destroy/...) never call setupBackend(),
        // so this is the only place they can register the same opt-in cache
        // scrub for a working directory that was already `init`-ed with an OCI
        // PAR backend in an earlier step (#675) -- e.g. when apply/destroy is
        // the LAST command touching this working directory. Gated only on
        // cleanupOCIBackendCache itself (not also on backendOCIConfigGenerate,
        // unlike setupBackend()'s own registration): that input's group is
        // only visible/defaulted for `command = init` in the classic UI
        // designer, so relying on it resolving to "yes" here for a non-init
        // command would be fragile. An operator who explicitly opts into
        // cleanupOCIBackendCache has already stated their intent; scrubbing
        // the cache is a safe, idempotent no-op (via fs.existsSync in
        // scrubAndUnlink) if no OCI PAR backend was ever actually generated
        // in this working directory.
        this.registerOciBackendCacheForCleanup(tasks.getInput("workingDirectory") || '');

        const authScheme = this.resolveAuthScheme("environmentAuthSchemeOCI");

        if (authScheme === "WorkloadIdentityFederation") {
            await this.handleProviderWIF(command);
        } else {
            if (command.serviceProviderName) {
                // The privatekey descriptor now lives under the endpoint's auth
                // scheme, so ADO delivers it as ENDPOINT_AUTH_PARAMETER_*: vaulted
                // by task-lib, removed from process.env, and seeded into the agent's
                // masker at job start. None of that is true of ENDPOINT_DATA_*,
                // which tasks.getEndpointDataParameter also debug-logs at read time
                // (azure-pipelines-packer#185).
                //
                // Connections created before that change still carry the value as
                // endpoint data, so the read falls back to the hardened
                // readSecretEndpointDataParameter rather than failing. Fails closed
                // on an absent/empty key either way.
                const rawPrivateKey = requireSecretField(command.serviceProviderName, "privateKey", { source: 'auth-migrating-from-data' });
                const privateKeyFilePath = this.getPrivateKeyFilePath(rawPrivateKey);
                // Each of these used an `optional=false` accessor inside an `|| ''`
                // chain: the tail was unreachable (#194) and, more importantly, the
                // values reached TF_VAR_* with none of the grammar checks the WIF
                // path on this same handler already applied to the equivalent
                // fields (#199). The sibling packer extension's OCI handler has
                // validated exactly these four since it was written -- this branch
                // was the unguarded sibling.
                const tenancy = requireIdentityField(command.serviceProviderName, "tenancy", { source: 'data', pattern: OCID_PATTERN, description: 'OCID' });
                const user = requireIdentityField(command.serviceProviderName, "user", { source: 'data', pattern: OCID_PATTERN, description: 'OCID' });
                const region = requireIdentityField(command.serviceProviderName, "region", { source: 'data', pattern: REGION_PATTERN, description: 'region identifier' });
                const fingerprint = requireIdentityField(command.serviceProviderName, "fingerprint", { source: 'data', pattern: FINGERPRINT_PATTERN, description: 'key fingerprint' });

                // For the oci command line (#1082). The provider takes the key from the TF_VAR_*
                // values, which it reads whether or not the configuration declares them.
                const { home, configPath } = this.writeProfile('oci-provider-home', apiKeyConfig(tenancy, user, region, fingerprint, privateKeyFilePath));

                neutralizeEnvironmentVariables(OCI_COMPETING_CREDENTIAL_ENV, "OCI API key");
                neutralizeEnvironmentVariables(OCI_PROVIDER_INLINE_KEY_ENV, "OCI API key");
                // ApiKey is the provider's default. Set only against an inherited value
                // that asks for another kind of identity, because TF_VAR_auth also reaches
                // a configuration's own variable of that name.
                if (process.env.TF_VAR_auth || process.env.OCI_AUTH) {
                    EnvironmentVariableHelper.setEnvironmentVariable("TF_VAR_auth", "ApiKey");
                }
                // The provider fails on a profile name that its config file does not have,
                // even with a complete key. Without a name it needs no file, and another
                // provider alias may use the agent user's own.
                if (process.env.TF_VAR_config_file_profile || process.env.OCI_CONFIG_FILE_PROFILE) {
                    EnvironmentVariableHelper.setEnvironmentVariable("TF_HOME_OVERRIDE", home, false, true);
                    EnvironmentVariableHelper.setEnvironmentVariable("TF_VAR_config_file_profile", "DEFAULT");
                }
                EnvironmentVariableHelper.setEnvironmentVariable("OCI_CLI_CONFIG_FILE", configPath, false, true);
                EnvironmentVariableHelper.setEnvironmentVariable("OCI_CLI_PROFILE", "DEFAULT");
                EnvironmentVariableHelper.setEnvironmentVariable("TF_VAR_tenancy_ocid", tenancy, false, true);
                EnvironmentVariableHelper.setEnvironmentVariable("TF_VAR_user_ocid", user, false, true);
                EnvironmentVariableHelper.setEnvironmentVariable("TF_VAR_region", region);
                EnvironmentVariableHelper.setEnvironmentVariable("TF_VAR_fingerprint", fingerprint, false, true);
                EnvironmentVariableHelper.setEnvironmentVariable("TF_VAR_private_key_path", privateKeyFilePath, false, true);
            } else {
                // Silently injecting nothing leaves terraform to authenticate from
                // the agent's ambient OCI config or instance principal.
                throw new Error("An OCI service connection is required for this command. Set environmentServiceNameOCI.");
            }
        }
    }

    private async handleProviderWIF(command: TerraformAuthorizationCommandInitializer): Promise<void> {
        if (!command.serviceProviderName) {
            // Fail closed rather than requesting an OIDC token for an empty
            // service connection id.
            throw new Error("An OCI service connection is required for Workload Identity Federation. Set environmentServiceNameOCI.");
        }
        const wif = this.readProviderWifInputs();

        // 1. Get OIDC JWT from Azure DevOps
        const oidcToken = await generateIdToken(command.serviceProviderName);
        EnvironmentVariableHelper.registerSecret(oidcToken);

        const session = await this.exchangeWifSession(oidcToken, wif);

        const { home, configPath } = this.writeProfile('oci-provider-home', sessionConfig(session));

        // 6. Set environment variables for the OCI Terraform provider and the oci command line
        neutralizeEnvironmentVariables(OCI_COMPETING_CREDENTIAL_ENV, "OCI Workload Identity Federation");
        neutralizeEnvironmentVariables(OCI_API_KEY_TF_VAR_ENV, "OCI Workload Identity Federation");
        neutralizeEnvironmentVariables(OCI_PROVIDER_INLINE_KEY_ENV, "OCI Workload Identity Federation");
        EnvironmentVariableHelper.setEnvironmentVariable("TF_HOME_OVERRIDE", home, false, true);
        EnvironmentVariableHelper.setEnvironmentVariable("TF_VAR_auth", "SecurityToken");
        EnvironmentVariableHelper.setEnvironmentVariable("TF_VAR_config_file_profile", "DEFAULT");
        EnvironmentVariableHelper.setEnvironmentVariable("OCI_CLI_CONFIG_FILE", configPath, false, true);
        EnvironmentVariableHelper.setEnvironmentVariable("OCI_CLI_PROFILE", "DEFAULT");
        EnvironmentVariableHelper.setEnvironmentVariable("OCI_CLI_AUTH", "security_token");

        // Also set TF_VAR_ env vars for users who reference these in their provider block
        EnvironmentVariableHelper.setEnvironmentVariable("TF_VAR_tenancy_ocid", session.tenancyOcid, false, true);
        EnvironmentVariableHelper.setEnvironmentVariable("TF_VAR_region", session.region);
    }

    /**
     * 0. Reads and validates every provider WIF input BEFORE anything is minted
     * (#1029): a live federated OIDC assertion is a bearer credential the
     * instant it exists, so a misconfigured input must be caught before step 1
     * requests one, not discovered after. No leak occurred either way --
     * exchangeOidcForUpst already validated identityDomainUrl before
     * transmitting anything -- but minting a credential that then goes unused
     * because of a config error it should never have reached is itself worth
     * avoiding.
     */
    private readProviderWifInputs(): OciWifInputs {
        const identityDomainUrl = validateIdentityDomainUrl(readUrlInput("ociWifIdentityDomainUrl", true)).href;
        // Charset-validated like its three siblings: the value is interpolated
        // into the token-exchange request body, and this was the one WIF input
        // read without any grammar check (azure-pipelines-terraform#1107 finding 2).
        const clientId = assertIdentityValue(tasks.getInput("ociWifClientId", true), "Input 'ociWifClientId'");
        const tenancyOcid = validateOciTenancyOcid(tasks.getInput("ociWifTenancyOcid", true)!);
        const region = validateOciRegion(tasks.getInput("ociWifRegion", true)!);
        return { identityDomainUrl, clientId, tenancyOcid, region };
    }

    /**
     * The native state backend's counterpart of {@link readProviderWifInputs}
     * (#1304). The identity domain URL also goes through the shared URL-base
     * guard: a query, fragment or userinfo has no meaning in it, so it is
     * rejected outright rather than left for the token exchange to drop.
     */
    private readBackendWifInputs(): OciWifInputs {
        const identityDomainUrl = validateIdentityDomainUrl(
            assertPlainUrlBase('backendOCIWifIdentityDomainUrl', readUrlInput("backendOCIWifIdentityDomainUrl", true), 'reject')).href;
        const clientId = assertIdentityValue(tasks.getInput("backendOCIWifClientId", true), "Input 'backendOCIWifClientId'");
        const tenancyOcid = validateOciTenancyOcid(tasks.getInput("backendOCIWifTenancyOcid", true)!, "backendOCIWifTenancyOcid");
        const region = validateOciRegion(tasks.getInput("backendOCIWifRegion", true)!, "backendOCIWifRegion");
        return { identityDomainUrl, clientId, tenancyOcid, region };
    }

    /**
     * Steps 2-5 of the OCI WIF exchange, shared by the provider and the native
     * state backend (#1304), which differ only in the inputs they read and in
     * where they put the resulting profile. Writes the ephemeral key and the
     * UPST to tracked temp files; the caller writes the profile naming them.
     */
    private async exchangeWifSession(oidcToken: string, wif: OciWifInputs): Promise<OciWifSession> {
        // 2. Generate ephemeral RSA-2048 key pair
        const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
            modulusLength: 2048,
            publicKeyEncoding: { type: 'spki', format: 'pem' },
            privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
        });
        // Mask the ephemeral private key per-line before it is used: ADO's log
        // masker matches per line (not across embedded newlines), so register each
        // non-boundary PEM line as a secret. Defense-in-depth on top of the 0o600
        // temp file + cleanup, in case a future debug/error path ever echoes it.
        for (const keyLine of privateKey.split('\n')) {
            const trimmed = keyLine.trim();
            if (trimmed && !trimmed.startsWith('-----')) {
                EnvironmentVariableHelper.registerSecret(trimmed);
            }
        }

        // 3. Exchange OIDC JWT for OCI UPST
        const upst = await exchangeOidcForUpst(oidcToken, wif.identityDomainUrl, wif.clientId, publicKey);
        EnvironmentVariableHelper.registerSecret(upst);

        // 4. Compute fingerprint of ephemeral public key
        const keyObject = crypto.createPublicKey(publicKey);
        const der = keyObject.export({ type: 'spki', format: 'der' });
        const md5 = crypto.createHash('md5').update(der).digest('hex');
        const fingerprint = md5.match(/.{2}/g)!.join(':');

        // 5. Write the ephemeral private key and the UPST to temp files
        const tempDir = resolveWifTempDir();
        const sessionId = uuidV4();

        const privateKeyPath = path.join(tempDir, `oci-wif-key-${sessionId}.pem`);
        writeSecretFile(privateKeyPath, privateKey);
        this.trackTempFile(privateKeyPath);

        const upstPath = path.join(tempDir, `oci-wif-upst-${sessionId}`);
        writeSecretFile(upstPath, upst);
        this.trackTempFile(upstPath);

        return { tenancyOcid: wif.tenancyOcid, region: wif.region, privateKeyPath, upstPath, fingerprint };
    }
}
