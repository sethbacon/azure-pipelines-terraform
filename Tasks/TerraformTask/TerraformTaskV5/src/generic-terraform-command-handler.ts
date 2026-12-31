import tasks = require('azure-pipelines-task-lib/task');
import fs = require('fs');
import path = require('path');
import { readUrlInput, tightenFilePermissions } from '@4cloudguru/pipeline-task-ado';
import { ToolRunner } from 'azure-pipelines-task-lib/toolrunner';
import { TerraformAuthorizationCommandInitializer } from './terraform-commands';
import { BaseTerraformCommandHandler, splitNonEmptyLines } from './base-terraform-command-handler';

/** A password in a URL, or a setting that a backend signs in with. */
const CREDENTIAL_SETTING = /:\/\/[^/\s@]*:[^/\s@]+@|\b(?:password|token|access_token|access_key|secret_key|secret_id|client_secret|sas_token)\s*=/i;

export class TerraformCommandHandlerGeneric extends BaseTerraformCommandHandler {
    private credentialInArgs = false;

    constructor() {
        super();
        this.providerName = "generic";
    }

    public async handleBackend(terraformToolRunner: ToolRunner): Promise<void> {
        const configFile = tasks.getInput("backendConfigFile", false);
        if (configFile && configFile.trim()) {
            terraformToolRunner.arg(`-backend-config=${configFile.trim()}`);
        }

        const configArgs = readUrlInput("backendConfigArgs", false);
        for (const trimmed of splitNonEmptyLines(configArgs, { skipComments: true })) {
            this.credentialInArgs ||= CREDENTIAL_SETTING.test(trimmed);
            terraformToolRunner.arg(`-backend-config=${trimmed}`);
        }
        if (this.credentialInArgs) {
            tasks.warning(
                "backendConfigArgs holds a password, key or token. Other processes on the agent can read it on Terraform's " +
                "command line, and Terraform saves it in .terraform/terraform.tfstate and in every plan file. Use the " +
                "environment variable of the backend instead, for example PG_CONN_STR, TF_HTTP_PASSWORD or CONSUL_HTTP_TOKEN.");
        }
    }

    /** Terraform has just saved the backend settings, with the default permissions. */
    protected async afterInit(_initFailed: boolean): Promise<void> {
        const cacheFilePath = path.resolve(this.getWorkingDirectory(), '.terraform/terraform.tfstate');
        if (!this.credentialInArgs || !fs.existsSync(cacheFilePath)) return;
        try {
            tightenFilePermissions(cacheFilePath);
        } catch (error) {
            tasks.warning(`Could not restrict ${cacheFilePath}, which holds the backend's credential, to the agent's user: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    public async handleProvider(_command: TerraformAuthorizationCommandInitializer): Promise<void> {
        // @credential-exempt: the generic/local backend type has no cloud provider
        // identity. Generic backends (http, PostgreSQL, Consul, Kubernetes, ...)
        // are authenticated, if at all, by the user's own environment
        // (CONSUL_HTTP_TOKEN, TF_HTTP_*), which this task must not touch: there is
        // no service connection to read a credential from and nothing to
        // neutralize. Verified by inspection -- this method's body is empty and
        // handleBackend only forwards non-secret -backend-config arguments.
    }

    /**
     * Cross-cloud path: called instead of `handleBackend` on state-accessing
     * commands (plan/apply/...) when this generic/local backend is paired
     * with a *different* cloud's `provider` input. No-op: generic backends
     * (http, PostgreSQL, Consul, Kubernetes, ...) and the local backend are
     * authenticated, if at all, via the user's own environment variables or
     * config (e.g. CONSUL_HTTP_TOKEN, TF_HTTP_*) — there is nothing for this
     * task to inject.
     */
    public async configureBackendCredentials(): Promise<void> {
        tasks.debug('Generic/local backend requires no cross-cloud credential injection (user-managed).');
    }
}
