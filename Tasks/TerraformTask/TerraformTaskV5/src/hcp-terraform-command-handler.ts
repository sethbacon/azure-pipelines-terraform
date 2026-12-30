import tasks = require('azure-pipelines-task-lib/task');
import { ToolRunner } from 'azure-pipelines-task-lib/toolrunner';
import { TerraformAuthorizationCommandInitializer } from './terraform-commands';
import { BaseTerraformCommandHandler } from './base-terraform-command-handler';
import { EnvironmentVariableHelper, readSecretInput } from '@4cloudguru/pipeline-task-ado';

const DEFAULT_HOSTNAME = 'app.terraform.io';

const HOSTNAME_LABEL = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
const HOSTNAME_PATTERN = new RegExp(`^(?=.{1,253}$)${HOSTNAME_LABEL}(?:\\.${HOSTNAME_LABEL})*$`);

/**
 * The host the state is kept on: a Terraform Enterprise installation, or
 * `undefined` for HCP Terraform. It becomes part of an environment variable's
 * name, so anything but a plain host name is refused.
 */
function readHostname(): string | undefined {
    const hostname = tasks.getInput("backendHCPHostname", false)?.trim().toLowerCase();
    if (!hostname) { return undefined; }
    if (!HOSTNAME_PATTERN.test(hostname)) {
        throw new Error(tasks.loc("InvalidBackendHCPHostname", hostname));
    }
    return hostname;
}

/** Terraform reads the host from the name of the variable: `__` is a hyphen, `_` a dot. */
function tokenVariableName(hostname: string): string {
    return `TF_TOKEN_${hostname.replace(/-/g, '__').replace(/\./g, '_')}`;
}

export class TerraformCommandHandlerHCP extends BaseTerraformCommandHandler {
    constructor() {
        super();
        this.providerName = "hcp";
    }

    /**
     * Shared by `handleBackend` (init) and `configureBackendCredentials` (cross-cloud).
     *
     * @credential-exempt: the host's TF_TOKEN_ variable is the ONLY credential this
     * backend has, it is always overwritten here from a required input, and it
     * out-ranks a `terraform login` credentials file in Terraform's own token
     * resolution. The one variable that could redirect it, TF_CLI_CONFIG_FILE, is
     * legitimately set by the TerraformProviderMirror task earlier in the same
     * job, so clearing it here would break provider mirroring. There is no
     * competing identity to neutralize.
     */
    private applyBackendEnv(): void {
        const hostname = readHostname();
        const token = readSecretInput("backendHCPToken", true);
        if (token) { EnvironmentVariableHelper.registerSecret(token); }
        EnvironmentVariableHelper.setEnvironmentVariable(tokenVariableName(hostname ?? DEFAULT_HOSTNAME), token, true, true);
        if (hostname) {
            EnvironmentVariableHelper.setEnvironmentVariable("TF_CLOUD_HOSTNAME", hostname);
        }

        const organization = tasks.getInput("backendHCPOrganization", false);
        if (organization && organization.trim()) {
            EnvironmentVariableHelper.setEnvironmentVariable("TF_CLOUD_ORGANIZATION", organization.trim());
        }

        const workspace = tasks.getInput("backendHCPWorkspace", false);
        if (workspace && workspace.trim()) {
            EnvironmentVariableHelper.setEnvironmentVariable("TF_WORKSPACE", workspace.trim());
        }
    }

    public async handleBackend(_terraformToolRunner: ToolRunner): Promise<void> {
        this.applyBackendEnv();
    }

    /**
     * Cross-cloud path: called instead of `handleBackend` on state-accessing
     * commands (plan/apply/...) when this HCP Terraform/Terraform Cloud
     * backend is paired with a *different* cloud's `provider` input. Sets the
     * same environment variables as init.
     */
    public async configureBackendCredentials(): Promise<void> {
        tasks.debug("Configuring cross-cloud HCP backend credentials (environment variables only).");
        this.applyBackendEnv();
    }

    public async handleProvider(_command: TerraformAuthorizationCommandInitializer): Promise<void> {
        // No-op: HCP backend does not provide cloud provider credentials for plan/apply
    }
}
