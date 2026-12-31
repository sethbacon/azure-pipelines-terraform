# Troubleshooting Guide

Common issues and their solutions when using Pipeline Tasks for Terraform.

---

## Behaviour changes that can break a pipeline that used to work

Recent hardening changes turn three previously-silent conditions into failures, one changes which
provider versions `terraform init` can select, one stops tool output from running logging
commands, and one keeps a pulled state and saved plan files private. If a pipeline that worked yesterday fails today, check here first.

### A service connection with no authorization scheme now fails instead of running as WIF

**Symptom:** `Service connection '<id>' has no authorization scheme. Expected one of:
WorkloadIdentityFederation, ManagedServiceIdentity, ServicePrincipal.`

**Cause:** An AzureRM service connection whose scheme Azure DevOps did not report. Previously the
task defaulted to Workload Identity Federation with only a warning. That produced a *credential-less*
WIF setup, which the `azurerm` provider then completed from whatever ambient identity the agent
happened to have — an Azure CLI login left over from a previous step, or the agent VM's own managed
identity. The build appeared to succeed while authenticating as something nobody chose. It now fails
closed, on both the backend (`init`) and provider paths, matching the AWS/GCP/OCI handlers.

**Fix:** Recreate or repair the service connection so it declares a scheme. If the build was in fact
relying on the agent's ambient identity, make that explicit by using a `ManagedServiceIdentity`
service connection.

### The AWS role session name is derived per run

**Symptom:** `Not authorized to perform sts:AssumeRoleWithWebIdentity` on a role that worked before,
where the trust policy contains an `sts:RoleSessionName` condition.

**Cause:** The session name was the fixed constant `AzureDevOps-Terraform` (or
`AzureDevOps-Terraform-Backend`) for every federated run of every pipeline in every organization,
which collapses CloudTrail attribution and forecloses per-pipeline conditions. It is now derived per
run as `ado-tf-<TeamProject>-<BuildId>` / `ado-tf-backend-<TeamProject>-<BuildId>`.

**Fix:** See [Pinning the role session
name](setup/aws-wif-setup.md#optional-pinning-the-role-session-name) — drop the condition, switch it
to a `StringLike` prefix match, or set `awsSessionName`/`backendAWSSessionName` explicitly.

### Outbound WIF calls now honour the agent's proxy configuration

Not a breaking change, but the fix for one: the OIDC token request and the OCI UPST exchange used
Node's global `fetch` with no dispatcher, which ignores `HTTP_PROXY`/`HTTPS_PROXY` and the agent's
own proxy settings. On a self-hosted agent whose only egress is a forward proxy, every WIF path
failed at token acquisition. Both now route through `Agent.ProxyUrl`/`Agent.ProxyUsername`/
`Agent.ProxyPassword`, as the installer tasks already did, while keeping their https-only assertion
and no-redirect policy. If you worked around this by switching a connection back to a static
credential, you can switch it back to WIF.

### The provider mirror task no longer offers direct download beside the mirror

**Symptom:** The "Generated configuration" in the `PipelineTerraformProviderMirror@1` log no longer
shows a `direct { }` block. `terraform init` installs the newest provider version the mirror lists,
which can be older than the newest one on the origin registry, or reports that no available release
matches the constraints where it used to find one.

**Cause:** The task used to write a `direct` block matching every provider beside a
`network_mirror` block matching every provider. Terraform does not treat that as a fallback (see
["provider mirror does not have archive index for previously-reported ..."](#provider-mirror-does-not-have-archive-index-for-previously-reported--version-xyz)):
it broke every build for as long as the origin registry was ahead of the mirror. `direct` is now
confined to the providers the mirror patterns leave out, so the mirror's own version list decides
which versions exist.

**Fix:** Usually none; this is what keeps builds running while the mirror is behind. If a
configuration needs a version the mirror does not list, publish or approve it on the mirror. To
install a provider from the origin registry instead, list it in `mirrorExcludePatterns`. If the
mirror is a pull-through cache that fetches any upstream version on request, set
`allowDirectForMirroredProviders: true` to get the previous configuration back.

### `##vso` lines printed by Terraform no longer run as logging commands

**Symptom:** A pipeline variable that Terraform used to set by printing
`##vso[task.setvariable ...]`, typically from a `local-exec` provisioner, is no longer set. The line
still appears in the log, as `##_vso[task.setvariable ...]` or `# #vso[task.setvariable ...]`. The same happens to any `##vso[` line
printed by `opa` or `sentinel` in `PipelineTerraformPolicyCheck@1`, by `terraform-docs` in
`PipelineTerraformDocs@1`, and by the version check or `cosign` run by
`PipelineTerraformInstaller@1`, `PipelinePolicyAgentInstaller@1` and
`PipelineTerraformDocsInstaller@1`.

**Cause:** The agent treats `##vso[...]` in a task's output as a logging command.
These tools print text the pipeline does not control: Terraform relays provider messages,
provisioner output, and values from configuration or remote state, and a policy engine prints what
policies print. A crafted value could set pipeline variables, raise warnings or errors, or mark the
task Failed simply by being printed. Every task that runs a tool now has azure-pipelines-task-lib
rewrite such a marker to `##_vso[` before it reaches the agent; where `PipelineTerraformTask@5` prints
Terraform's output itself, it shows `# #vso[`. Variables the task sets itself, such
as `changesPresent` and the `output` command's `TF_OUT_<output name>` variables, are unaffected.

**Fix:** Pass the value as a Terraform output instead, and read it in later steps as
`$(<step name>.TF_OUT_<output name>)` after an `output` step (see
[docs/yaml-examples.md](yaml-examples.md)). If a pipeline must keep printing logging commands from
Terraform, set `allowTerraformLoggingCommands: true` on `PipelineTerraformTask@5`: the task then
prints Terraform's output unfiltered and warns on every run. The other tasks have no
such option.

### The secure var file download verifies certificates behind a proxy too

**Symptom:** On a self-hosted agent with a proxy, a step with `secureVarsFile` fails with
`self-signed certificate in certificate chain` or `unable to get local issuer certificate`.

**Cause:** On an agent with a proxy, the download from Azure DevOps used to accept any certificate,
so anybody between the agent and Azure DevOps could have read the job's access token and the file. It
is now verified as on every other agent. A proxy that inspects TLS traffic presents certificates of
its own authority, which the agent has to trust.

**Fix:** Set the environment variable `NODE_EXTRA_CA_CERTS` to the path of the authority's
certificate (PEM) for the agent process, for example in the agent's `.env` file, and restart the
agent. An agent that was configured with `--sslcacert` or `--sslskipcertvalidation` keeps that
setting.

### A login by `runAzLogin` no longer lasts beyond its step

**Symptom:** A later `az` command fails with `Please run 'az login' to setup account`, where it used to
work after a `PipelineTerraformTask@5` step with `runAzLogin: true`.

**Cause:** The Azure CLI stores the client secret or token of a login on disk, by default in the
agent user's `~/.azure`, where every later job on a self-hosted agent could use it. The step now uses a
profile directory of its own and deletes it at the end. The agent user's own settings, cloud
selection and extensions still apply, and an existing login is no longer replaced.

**Fix:** Run the later commands in an `AzureCLI@2` task with the service connection.

### "names a different identity than": one AWS service connection with two roles

**Symptom:** `Refusing to run 'plan': 'backendAWSRoleArn' names a different identity than 'awsRoleArn'`.

**Cause:** The step gives the state backend another role than the provider, on the same service
connection. Terraform can use only one of them, and the task used to read and write the state with the
provider's role without saying so.

**Fix:** To keep that behaviour, leave `backendServiceAWS` out of the step. To give the backend its
own role, see [separate backend and provider service
connections](yaml-examples.md#separate-backend-and-provider-service-connections-same-cloud). For
Google Cloud the step now uses the service account that the backend inputs name.

### `state pull` no longer prints the state, and saved plan files are private

**Symptom:** A `state` step with `stateSubCommand: 'pull'` shows no state in its log. Or a process that
runs as another user than the agent, for example in a container with its own user, gets a permission
error for a plan file saved with `-out=`.

**Cause:** A state and a plan file hold every variable and every sensitive value in clear text, and a
plan file also holds the backend configuration. `pull` used to print the state to the log, where
everyone who can read the pipeline run could read it. It now writes the state to a file. Only the
agent's user can read that file, or a plan file that the task saved.

**Fix:** Read the state from the file named by the `stateFilePath` output variable, for example
`$(<step name>.stateFilePath)`. `statePullToConsole: true` prints it as before. Run the process that
reads the plan file as the agent's user, or give it access in a step of your own (`chmod`), knowing
what the file holds.

---

### Installers verify each cached version again once

Applies to `PipelineTerraformInstaller`, `PipelinePolicyAgentInstaller` and `PipelineTerraformDocsInstaller` on agents that keep their tool cache. The cache now records how a version was verified, and a version cached by 1.23.1 or earlier has no such record. The first job that uses it downloads the release again and compares the two. Later jobs use the cache as before.

If the agent cannot reach the source, the job uses the cached version with a warning, or fails if `requireOnlineReverification` or `forceOnlineReverification` is set. To end the warning, let one job reach the source, for example with `downloadSource: mirror`. If the source does not publish the signature that the job requires, the job fails: set `requireGpgSignature` or `requireCosignVerification` to `false` only if you accept that.

## Authentication Errors

### Azure — "The access token is from the wrong issuer"

**Cause:** The service connection's tenant ID doesn't match the tenant of the target subscription.

**Fix:** Verify the service connection in Azure DevOps Project Settings > Service connections. Ensure the tenant ID matches the target Azure AD tenant.

### Azure — "AADSTS700024: Client assertion is not within its valid time range"

**Cause:** Azure AD got an Azure DevOps token that was not valid any more, or not yet. Such a token is
valid for minutes. Either the clock of the agent is wrong, or the token was requested too early:

- By default this cannot happen in a long operation: the `azurerm` provider and backend request a new
  token from Azure DevOps whenever they sign in.
- With `environmentAzureRmUseIdTokenGeneration` or `backendAzureRmUseIdTokenGeneration` set to `true`,
  the task requests one token before the command, and nothing renews it.
- `runAzLogin: true` signs the Azure CLI in with one token in both cases, so an `az` command late in a
  long operation can fail.

**Fix:**

- Ensure the agent host clock is synchronized (NTP).
- If using self-hosted agents, verify that the system clock drift is less than 5 minutes.
- Leave `environmentAzureRmUseIdTokenGeneration` and `backendAzureRmUseIdTokenGeneration` at `false`.
  [Token modes and exposure](setup/azure-wif-setup.md#token-modes-and-exposure) says when `true` is
  the better choice.
- If a long operation needs one of them, or the Azure CLI, use a `ManagedServiceIdentity` service
  connection: those credentials are renewed for as long as the process runs.

### AWS — "Not authorized to perform sts:AssumeRoleWithWebIdentity"

**Cause:** The IAM role trust policy does not permit the Azure DevOps OIDC issuer.

**Fix:** Review the trust policy on the IAM role. The `Condition` block must name your organization's issuer (`vstoken.dev.azure.com/<ORG_ID>`), the audience `api://AzureADTokenExchange` and the subject `sc://<organization>/<project>/<service connection name>`. See [AWS WIF Setup Guide](setup/aws-wif-setup.md).

### AWS — the state bucket is in another region than `awsRegion`

**Symptom:** `init` succeeds, but `plan` or `apply` cannot open the state because the bucket is in
another region.

**Cause:** Up to version 1.23.2, an `init` with Workload Identity Federation did not save
`backendAWSRegion` in the working directory, so later commands looked for the bucket in the region of
the provider. `init` now saves it. It cannot add it to a working directory that an earlier version set
up, because Terraform then stops with "Backend configuration changed", so it warns there instead.

**Fix:** Run `init` once in a clean workspace (delete the `.terraform` directory).

### GCP — "Error getting access token: identity provider returned an error response"

**Cause:** The Workload Identity Pool/Provider configuration does not match the OIDC token claims.

**Fix:** Verify the `issuer`, `audience`, and `subject` in the Workload Identity Provider match the Azure DevOps pipeline OIDC token. See [GCP WIF Setup Guide](setup/gcp-wif-setup.md).

### "Unrecognized authorization scheme 'xxx'" (Azure)

**Cause:** The Azure service connection's authorization scheme does not map to one of the three supported values after case-insensitive comparison: `WorkloadIdentityFederation`, `ManagedServiceIdentity`, `ServicePrincipal`.

**Fix:**

- The AzureRM handler lowercases the incoming scheme before matching, so `serviceprincipal`, `ServicePrincipal`, and `SERVICEPRINCIPAL` all resolve the same way.
- If you see this error, the service connection was created with a scheme the task does not recognize (for example, a legacy certificate-based principal). Recreate the connection using one of the supported schemes from the Azure DevOps UI. See [Azure WIF Setup Guide](setup/azure-wif-setup.md).
- **AWS / GCP schemes are case-sensitive**, unlike Azure. The `environmentAuthSchemeAWS` and `environmentAuthSchemeGCP` inputs must be exactly `WorkloadIdentityFederation` or `ServiceConnection` — a mis-cased value such as `workloadidentityfederation` throws an `Unrecognized authorization scheme '<value>' for input '<inputName>'` error rather than silently falling through to the static-credentials path.

### AWS / GCP — WIF configured but task uses static credentials

**Cause:** `environmentAuthSchemeAWS` / `environmentAuthSchemeGCP` was left unset or blank, so the task silently defaulted to `ServiceConnection` (static credentials) instead of the intended `WorkloadIdentityFederation`.

**Fix:**

- Check the YAML or classic-editor input for the exact value `WorkloadIdentityFederation`. The string comparison is case-sensitive and no partial matching is performed.
- Enable debug logging (`System.Debug: true`) and look for a `handleProvider` trace to confirm which code path executed.
- If the input is unset, the default is `ServiceConnection` (static credentials). Explicitly set the auth scheme input — it is not inherited from the service connection.
- A typo or case variation is no longer silent: the task throws `Unrecognized authorization scheme '<value>' for input '<inputName>'`, naming the exact input that failed validation, instead of falling back to static credentials.

### OIDC federated-token acquisition — timeouts and retries

**Cause:** The pipeline agent could not reach `SYSTEM_OIDCREQUESTURI` (the Azure DevOps token exchange endpoint) within 30 seconds, or the upstream service returned a non-2xx response.

**Fix:**

- Each token request has a 30-second timeout. The task retries up to **3 times** with decorrelated-jitter backoff (AWS-style "exponential backoff and jitter": each wait is randomized between the 200 ms base delay and 3× the previous wait, capped at 30 seconds), so worst-case total delay is around **90 seconds** before the task fails — dominated by the per-attempt 30-second timeouts, not the sub-timeout backoff waits.
- `Timed out acquiring federated token` indicates the HTTPS call itself did not return — check agent network connectivity to the Azure DevOps API, proxy configuration, and firewall rules.
- `Failed to acquire federated token: HTTP 4xx/5xx` indicates a server-side response — check that the service connection ID is still valid and that the pipeline identity is allowed to use it.
- `SYSTEM_OIDCREQUESTURI is not set` means the pipeline is running on an agent or in a context that does not expose the OIDC request endpoint. Only **yaml pipelines on Microsoft-hosted agents (and properly configured self-hosted agents)** receive this variable.

### OCI — "Error: Failed to parse private key"

**Cause:** The OCI service connection private key is malformed or not in PEM format.

**Fix:** Ensure the private key in your OCI service connection is in PKCS#8 PEM format (begins with `-----BEGIN PRIVATE KEY-----`). RSA and EC keys are supported.

---

## Terraform Errors

### "Error: No configuration files found in directory"

**Cause:** The `Configuration directory` input points to a directory that has no `.tf` files.

**Fix:** Verify the `workingDirectory` input. The default is `$(System.DefaultWorkingDirectory)`, which is the root of the checked-out repository. You may need to specify a subdirectory (e.g., `$(System.DefaultWorkingDirectory)/infra`).

### "Error acquiring the state lock"

**Cause:** Another Terraform process holds the state lock. This often happens when a previous pipeline run was cancelled or failed without releasing the lock.

When a run is cancelled, `PipelineTerraformTask@5` interrupts Terraform, as Ctrl+C does, and waits until it has saved the state and released the lock. The agent allows 7.5 seconds for this by default; after that the task deletes the credential files, and the agent ends all processes. If a run can need longer, for example because a provider has to finish a request first, raise the pipeline variable `PROCESS_SIGINT_TIMEOUT`, and `cancelTimeoutInMinutes` of the job if it is not more than that:

```yaml
variables:
  PROCESS_SIGINT_TIMEOUT: 120000 # milliseconds
```

The task itself waits for four minutes at most.

**Fix:**

1. Identify the lock ID from the error message.
2. Use the `force-unlock` command with the lock ID:

   ```yaml
   - task: PipelineTerraformTask@5
     inputs:
       provider: azurerm
       command: forceunlock
       lockId: "<lock-id-from-error>"
   ```

3. **Caution:** Only use force-unlock when you are certain no other process is actively modifying state.

### "Error: Failed to load state: ... 403 Forbidden"

**Cause:** The service connection does not have permission to access the state backend storage.

**Fix:**

- **Azure:** Ensure the service principal has `Storage Blob Data Contributor` role on the storage account.
- **AWS:** Ensure the IAM role/user has `s3:GetObject`, `s3:PutObject`, `s3:ListBucket` on the S3 bucket.
- **GCP:** Ensure the service account has `roles/storage.objectAdmin` on the GCS bucket.

### "provider mirror does not have archive index for previously-reported ... version X.Y.Z"

**Symptom:** `terraform init` fails with `Error while installing <provider> vX.Y.Z: failed to query
provider mirror <url> for <provider>: provider mirror does not have archive index for
previously-reported <provider> version X.Y.Z`, usually just after a new version of the provider is
released, and recovers by itself once the mirror has that version.

**Cause:** More than one installation method in the CLI configuration matches the provider —
typically a `network_mirror` block and a `direct` block — and the origin registry lists a version the
mirror does not have. Terraform merges the version lists of every matching method, selects the newest
version, and then asks the methods in the order they are written to supply it. The mirror answers
404, which Terraform treats as an error rather than as "try the next method". The wording is
misleading: the version was reported by the origin registry, not by the mirror.

**Fix:**

- With `PipelineTerraformProviderMirror@1`, leave `allowDirectForMirroredProviders` unset. The task
  then never writes a `direct` block that matches a provider the mirror serves, and `init` selects
  the newest version the mirror lists.
- With a hand-written `.terraformrc`, make every provider match exactly one method: give `direct` an
  `exclude` list equal to the mirror's `include` list, or remove `direct`.
- If the mirror is the only method that matches the provider, its `index.json` really did list a
  version whose `X.Y.Z.json` is missing. That is a fault in the mirror.

### "Error: Terraform 1.x.x does not support the -replace flag"

**Cause:** The `-replace` flag requires Terraform 1.0 or later.

**Fix:** Update the installer task to use a newer Terraform version:

```yaml
- task: PipelineTerraformInstaller@1
  inputs:
    terraformVersion: "1.9.0"
```

---

## Installer Errors

### "SHA256 checksum verification failed"

**Cause:** The downloaded Terraform binary does not match the expected checksum. This could indicate a corrupted download or a MITM attack.

**Fix:**

1. Retry the pipeline — transient network issues can corrupt downloads.
2. If using a custom mirror (`downloadSource: mirror`), verify the mirror serves correct SHA256SUMS files.
3. If the issue persists, check network proxy settings on the build agent.

### "Error: Unable to resolve version 'latest'"

**Cause:** The HashiCorp checkpoint API (`checkpoint-api.hashicorp.com`) is unreachable from the build agent.

**Fix:**

- Check agent network connectivity and proxy configuration.
- Pin a specific version instead of using `latest`.
- Use an internal registry (`downloadSource: registry`) or mirror (`downloadSource: mirror`).

---

## Pipeline Configuration

### "Some settings need attention" warning on the task

**Cause:** Required inputs are not filled in. The Azure DevOps UI shows an orange warning badge.

**Fix:** Click on the task in the pipeline editor and fill in all required fields. Common missing fields:

- `provider` — select azurerm, aws, gcp, or oci
- `command` — select the Terraform command to run
- Service connection — required for auth

### Backend/provider decoupling — "Unknown backend/provider type"

**Cause:** The `backendType` input has an unrecognized value.

**Fix:** Valid `backendType` values are: `azurerm`, `s3`, `gcs`, `oci`, `hcp`, `generic`, `local`. If you don't set `backendType`, it defaults to the `provider` value.

### Cross-cloud state backend — "unable to build authorizer" / "Please run 'az login'" / "NoCredentialProviders" on `plan`/`apply`

**Cause:** `init` succeeded (it uses `backendType` to pick the right backend handler), but a later state-accessing command — `plan`, `apply`, `destroy`, `refresh`, `import`, `output`, `state`, `workspace`, or `forceunlock` — is missing the backend's credential inputs. This is the classic symptom when the state backend is on a *different* cloud than `provider` (e.g. an `azurerm` backend with `provider: aws`): the step only had AWS credentials, so the azurerm backend had no way to authenticate.

**Fix:** Add the backend's inputs to **every** state-accessing step, not just `init` — `backendServiceArm`/`backendAzureRm*` for azurerm, `backendServiceAWS`/`backendAWS*` for s3, `backendServiceGCP`/`backendGCP*` for gcs, or `backendHCP*` for HCP Terraform. See [Cross-cloud state backends](yaml-examples.md#cross-cloud-state-backends) for full examples of every combination.

Since this fix, a step missing the required backend inputs fails immediately with an actionable error (naming the detected backend, the provider, and the command) instead of the opaque authorizer/login error above — if you still see the opaque error, you're on an older task version; update to the latest `PipelineTerraformTask@5`.

**Note on `local-exec`/`external` data sources:** when using Workload Identity Federation for the azurerm backend/provider in the **default** ID-token-refresh mode (`environmentAzureRmUseIdTokenGeneration`/`backendAzureRmUseIdTokenGeneration` left `false`), the broad ADO pipeline OIDC access token (`ARM_OIDC_REQUEST_TOKEN`) is present in the Terraform process environment for the **whole run** — regardless of whether `runAzLogin` is enabled; `runAzLogin` only additionally signs the Azure CLI in with it. This token is therefore inherited by any `local-exec` provisioner or `external` data source. For pipelines running untrusted third-party modules/providers on shared agents, set `environmentAzureRmUseIdTokenGeneration`/`backendAzureRmUseIdTokenGeneration` to `true` to switch to the narrower one-shot `ARM_OIDC_TOKEN` instead. See [Azure WIF Setup Guide § Token modes and exposure](setup/azure-wif-setup.md#token-modes-and-exposure).

### Multiple provider blocks warning

**Cause:** The task runs `terraform providers` after `handleProvider` and greps the output for names of _other_ cloud providers the extension supports. When a match is found, it emits a non-fatal warning so the pipeline author is aware that credentials for only the selected provider have been configured.

**When to ignore:**

- You are intentionally composing multiple providers (e.g. deploying to AWS while reading an AzureRM data source for cross-cloud references).
- Only the selected provider's credentials are needed at runtime — Terraform will only authenticate against providers actually instantiated.

**When to investigate:**

- You did not expect to see a second provider — look for transitive module dependencies with stray provider blocks.
- The warning names a provider whose binary has not been resolved — `terraform init` will fail.

**False positives:** detection uses an anchored regex (`provider[.*/<name>]`) against the `terraform providers` output, not a substring match, so a module named like `my-aws-helpers` or `terraform-azurerm-utils` does not trip the warning by name alone (fixed by P3.7, shipped in v0.8.0 — see CHANGELOG.md). A genuine second provider block instantiated anywhere in the configuration (including transitively, via a module) still triggers it as intended.

---

## Agent Compatibility

### "Unable to locate executable file: 'terraform'"

**Cause:** Terraform is not installed on the build agent, or not in PATH.

**Fix:** Add the `PipelineTerraformInstaller@1` task before the `PipelineTerraformTask@5` task:

```yaml
- task: PipelineTerraformInstaller@1
  inputs:
    terraformVersion: "1.9.0"
- task: PipelineTerraformTask@5
  inputs:
    provider: azurerm
    command: init
```

### Self-hosted agent — proxy issues

**Cause:** The agent is behind a proxy and Terraform cannot reach the provider APIs.

**Fix:** Set the `HTTP_PROXY` and `HTTPS_PROXY` environment variables on the agent, or configure them in the pipeline:

```yaml
variables:
  HTTP_PROXY: http://proxy.example.com:8080
  HTTPS_PROXY: http://proxy.example.com:8080
  NO_PROXY: ".local,169.254.169.254"
```

## Policy tasks

### "Policy agent executable not found" / engine not on PATH

Add the `PipelinePolicyAgentInstaller@1` task before `PipelineTerraformPolicyCheck@1`,
or set the check task's `policyAgentPath` to the binary explicitly.

### Sentinel: "no policy was evaluated"

Sentinel could not parse or load one of the policies, and then evaluates none of
them. The task fails at every enforcement level. The message quotes Sentinel's own
error with the file and line. `sentinel fmt -check` and `mode: test` in the
pipeline of the policy repository find such an error earlier.

### Policy repository: "The process '…git' failed with exit code 128"

Git's own error follows the exit code. `Authentication failed` or a 403/404 means that
`policyRepoToken` is missing, expired or cannot read the repository; `Remote branch …
not found` means that `policyRepoRef` is not a branch or tag there.

### Terraform Policy: "mandatory policy check(s) failed"

A `mandatory` or `mandatory_overridable` policy failed. Terraform prints
`Error: Condition not met` for it but completes the command anyway when it runs
on the agent, so the task fails the step instead; the message names each policy
(and, with `-json`, the resource). Fix the configuration or the policy. A
pipeline has no override; `mandatory_overridable` behaves like `mandatory`.

If the failing step was an `apply` without a saved plan, the changes were made
before the policy was evaluated. Make a `plan` step with `policyPaths` the gate
and apply its saved plan; see [Terraform Policy](yaml-examples.md#terraform-policy).

### Terraform Policy: "reported an error but still exited successfully while policies were requested"

The step set `policyPaths` (or `-policies` in `commandOptions`) and Terraform could
not start its policy engine or load the policies. Terraform prints that as an error
and then runs `plan`, `apply` or `destroy` without any policy, exiting successfully;
the task fails the step so the run is not mistaken for a checked one. The quoted
line is Terraform's own error. The usual causes:

- `entitlement check failed`: the HCP Terraform organization is not entitled to
  policy enforcement, or the step has no HCP credentials (`backendHCPToken`).
- `Failed to connect to policy engine`: `tfpolicy-plugin` is missing or not
  executable. Run `PipelinePolicyAgentInstaller@1` with
  `policyAgent: 'tfpolicy-plugin'` earlier in the same job.
- An error in a `.policy.hcl` file, or a Terraform version the policies do not allow.

If the failing step was an `apply` or `destroy`, its changes were made and were not
checked against the policies. See
[Terraform Policy](yaml-examples.md#terraform-policy).

### Terraform Enterprise: "Required token could not be found"

Terraform found no token for the host named in the message. The task gives
`backendHCPToken` to `app.terraform.io`, or to the host in `backendHCPHostname`. Set
that input to the host in the message, on this step too, not only on `init`. If the
message names `app.terraform.io` although you use Terraform Enterprise, your
`backend "remote"` block has no `hostname`; add it there.

### Terraform Policy: "requires an HCP Terraform or Terraform Enterprise backend"

Terraform's policy engine only runs for an HCP Terraform or Terraform Enterprise
backend. With any other backend, evaluate OPA or Sentinel policies against the plan
JSON with `PipelineTerraformPolicyCheck@1`.

### Policy tests: "ran no tests; refusing to treat that as a pass"

`mode: test` found no test case to run. Each engine exits 0 in that case, so
the task fails the step itself. Check where the engine looks:

- Sentinel: `test/<policy>/*.hcl` beside each `.sentinel` file, under the policy
  source.
- OPA: rules named `test_...` in `.rego` files under the policy source.
- Terraform Policy: `.policytest.hcl` files directly in `tfpolicyTestsDir`
  (default `tests`); `tfpolicy` does not search subdirectories.

### Policy tests: tfpolicy "Could not load provider schemas"

`tfpolicy test` downloads the providers declared in each policy's
`required_providers` to check test data against their schemas. Give each
provider a bounded `version` constraint (an unbounded one can select a release
too old to load), and give the agent registry access or a provider mirror
(`PipelineTerraformProviderMirror@1` earlier in the job).

### OPA: no violations reported when you expect some

- Confirm `decisionPath` matches your package/rule (e.g. `terraform/deny` →
  `package terraform` + `deny` rule). The check evaluates `data.<decisionPath>`.
- Confirm your rule reads the plan from `input` (the raw `terraform show -json`
  document), not from a wrapper object.
- For a boolean `allow`-style rule, set `failMode: defined` instead of the
  default `nonEmpty`.

### OPA: "OPA evaluated no input, so no policy was checked"

`opa exec` chooses how to read an input by its file extension: `.json`, `.yaml` or
`.yml`, in lower case. It skips any other file, reports nothing and exits 0. The
task fails the step in that case, because no policy looked at the plan. Save the
plan JSON under a name that ends in `.json`, for example with
`terraform show -json tfplan > plan.json`, and pass that file as `inputFile`.

### Drift report: "is valid JSON but not a Terraform plan, so drift was not checked"

`planJsonFile` holds JSON without the parts of a plan. The usual cause is
`terraform show -json` without a plan file: it prints the current state. Name the
saved plan in the command, as in `terraform show -json tfplan`, or use the `show`
command of `PipelineTerraformTask@5` on the plan file. If drift is reported to a
callback, it has received the report marked `unparseable`.

### OPA: "Failed to parse 'opa exec' output as JSON"

The task expects machine-readable `opa exec` output. Ensure the installed binary
is OPA (not the legacy `conftest`) and that policies compile — a Rego compile
error surfaces here.

### OPA: "has an OPA bundle manifest below its root"

A subdirectory of the policy directory, possibly a hidden one, holds a file named
`.manifest` or `.manifest.pb`. Starting with OPA 1.23.0, OPA loads only the
directory that holds that file. It leaves out the policies and data files
everywhere else, and neither `opa exec` nor `opa test` reports an error, so a
plan could pass with rules missing. Data files that are still loaded can move
too: with the manifest in `sub`, `data.sub.limits` becomes `data.limits`.

The task stops before running OPA, in `mode: evaluate` (with or without
`hcpPolicySet`) and in `mode: test`. Earlier OPA versions load the whole
directory, but the task refuses the layout with them too, so the result does not
change when the agent's OPA version does.

- If the manifest is not needed, delete it.
- If it describes the whole policy directory, move it to the root. Its `roots`
  must then cover every policy and data file; OPA fails to load the bundle
  otherwise.
- If only the manifest's own directory should be used, point `policyPath` (or
  `policyRepoSubdir` for a git source) at that directory.

### Sentinel: policies pass locally but the task reports failure (or vice versa)

The standalone `sentinel` CLI returns exit 0 = pass, 1 = fail, 2 = undefined
(treated as fail), 3 = runtime error. Enforcement levels (`advisory`,
`soft-mandatory`, `hard-mandatory`) are applied by this task, not by the CLI, so
an advisory failure still exits 1 from Sentinel but the task succeeds with a
warning. A result of 2 (undefined) usually means a policy's `main` rule was not
satisfied by the data — check the static import name (`sentinelImportName`)
matches the `import` statement in your policy.

### Sentinel: policies written for HCP Terraform don't work

By default this task wires the **raw** `terraform show -json` document as a static
import, which is not the `tfplan/v2` import HCP Terraform policies use. Set
`hcpPolicySet: true` and point the policy source at the directory holding the
set's `sentinel.hcl`: the task then supplies `tfplan/v2`, `tfconfig/v2` and
`tfstate/v2` and applies each policy's enforcement level. A policy that imports
`tfrun` still cannot run, because a pipeline has no HCP Terraform run to describe.

### hcpPolicySet: "configures the 'tfplan/v2' import itself"

The set's `sentinel.hcl` contains an `import` or `mock` block for `tfplan/v2`,
`tfconfig/v2` or `tfstate/v2`. HCP Terraform supplies those, and so does the task,
from `inputFile`. Such blocks belong in a test configuration (for example under
`test/<policy>/`), not in the set's root `sentinel.hcl`.

### Sentinel: "Could not remove Sentinel's cache ... before running Sentinel"

Sentinel records the paths of the modules and policies it loads in a `.sentinel`
directory where it runs, and a later run there loads from those paths, so a
cache that arrives with the policy source can make Sentinel evaluate files other
than the source's. The task removes the cache before every run and stops when it
cannot. Give the agent's account write access to the directory the error names
(the policy source, or the directory of `sentinelConfigPath`), or delete the
`.sentinel` directory there. Add `.sentinel` to the policy repository's
`.gitignore` so a local run's cache is never committed.

### OPA hcpPolicySet: "requires a query to return an array"

HCP Terraform decides a policy from the array its query returns: empty passes,
anything else fails. Write the rule as a set (`deny contains msg if { ... }`, or
`deny[msg] { ... }` in Rego v0). A boolean rule such as `allow` cannot be used as
a policy query. A query whose rule does not exist is reported as an undefined
decision.

### Private policy repo clone fails (gitUrl source)

- The URL must be HTTPS. Provide `policyRepoToken` (a pipeline secret variable)
  for private repos; it is injected via a per-invocation `GIT_CONFIG` environment
  variable (never on the command line) and masked in logs.
- When pinning a commit, use the full 40-character SHA — short SHAs are treated
  as branch/tag names and shallow-cloned.

## terraform-docs

### "Unable to locate executable file: 'terraform-docs'"

**Cause:** terraform-docs is not installed on the agent, or not on `PATH`.

**Fix:** Add `PipelineTerraformDocsInstaller@1` before `PipelineTerraformDocs@1`:

```yaml
- task: PipelineTerraformDocsInstaller@1
  inputs:
    version: 'latest'
- task: PipelineTerraformDocs@1
  inputs:
    formatter: 'markdown-table'
    modulePath: '$(System.DefaultWorkingDirectory)/modules/vpc'
    outputFile: 'README.md'
```

### The task fails with a non-zero exit code when `outputCheck` is enabled

**Cause:** This is by design — `outputCheck: true` makes terraform-docs fail when
the output file is out of date, i.e. the committed documentation does not match
what terraform-docs would generate.

**Fix:** Regenerate the docs locally and commit the result, then re-run:

```bash
terraform-docs markdown table --output-file README.md --output-mode inject ./modules/vpc
```

Drop `outputCheck` (or set it `false`) if you want the task to write the file
in-pipeline instead of gating on it.

### Injected content does not appear in README.md

**Cause:** `outputMode: inject` (the default) only updates content between the
terraform-docs marker comments; if they are missing, nothing is inserted.

**Fix:** Add the markers where the table should go, or use `outputMode: replace`
to overwrite the whole file:

```markdown
<!-- BEGIN_TF_DOCS -->
<!-- END_TF_DOCS -->
```

### Empty output for a directory

**Cause:** `modulePath` points at a directory with no `.tf` files (terraform-docs
ignores directories without Terraform configuration).

**Fix:** Point `modulePath` at the module directory containing the `.tf` files,
or enable `recursive` to walk submodules under `recursivePath`.

## Documentation publishing (Markdown2Html / PublishKbArticle)

### Markdown2Html: content is stripped from the generated HTML

**Cause:** The converter sanitizes the rendered HTML — inline `<script>`, `on*=`
event-handler attributes, and `javascript:`/`vbscript:`/non-image `data:` URIs are
removed as stored-XSS vectors before the HTML reaches the KB pipeline.

**Fix:** This is by design. Only static formatting HTML (tables, `<br>`, code blocks,
images) survives sanitization; move any dynamic behavior out of the document.

### Markdown2Html: "include path is outside the base directory"

**Cause:** A front-matter `includes:` entry (or an `<img src>`) resolves outside the
primary document's directory / `imageBaseDir`. Path traversal is blocked by design.

**Fix:** Keep includes and images within the document's directory (or the configured
base dir) and use relative paths that stay inside it.

### PublishKbArticle: OAuth token acquisition fails / 401

**Cause:** Wrong `instance`, or invalid OAuth client credentials / Basic auth.

**Fix:** `instance` must match `^[a-z0-9-]+$` — the subdomain only (e.g. `acme` for
`acme.service-now.com`), not a full URL. Supply `clientId`/`clientSecret` for OAuth or
`username`/`password` for Basic; the secret and the resulting token are masked in logs.

### PublishKbArticle: HTML rejected before publish

**Cause:** `html-validate` fail-closes on inline `<script>`, `on*` handlers, and
`javascript:`/`vbscript:`/non-image `data:` URIs.

**Fix:** Clean the source (preferred). `force: true` downgrades the rejection to a
warning — use only for trusted content.

### PublishKbArticle: a duplicate draft article appears on re-run

**Cause:** An earlier run failed during the image-upload phase. (Current versions
persist the article's `sys_id` before uploading images, so this no longer happens.)

**Fix:** Update to the latest `PublishKbArticle@1`, and provide a stable
`sourceKey` (front-matter `wiki-source`) so re-runs update the same article instead of
creating a new one.

### PublishKbArticle: every run creates a new article although `sourceKey` is set

**Cause:** No article carries the key, so the lookup finds nothing and the task creates.
Earlier versions kept the key only in the article's `meta_description` field, which a
ServiceNow instance may regenerate from the article body on every save. On such an
instance nothing written there survived, every lookup missed, and the miss was not
logged; a pipeline went unaffected only while a `KB*.json` file or an explicit
`articleId` identified the article instead.

**Fix:** Update to the latest `PublishKbArticle@1`. It keeps the key as a
`wiki-source: <key>` line in the article's **Meta** field, logs the outcome of the lookup
(`Source key '<key>' matched article <sys_id>.` or `No article carries source key
'<key>'.`), and warns when a write comes back without the key.

An article created before the update is not marked. Give its `sys_id` as `articleId` for
one run, which marks it, or add the `wiki-source: <key>` line to its Meta field by hand.
Without either, the next run creates one more article, marked this time, and later runs
update that one.

If the task warns that ServiceNow did not keep the key, the integration user cannot
write the Meta field, or something on the instance rewrites it: see
[the setup guide](setup/servicenow-setup.md).
