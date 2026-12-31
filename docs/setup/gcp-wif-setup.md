# GCP Workload Identity Federation Setup

This guide covers the one-time GCP configuration needed to use Workload Identity Federation (OIDC) with the **Pipeline Tasks for Terraform** extension.

WIF eliminates the need to store GCP service account JSON keys in Azure DevOps. Instead, the pipeline requests a short-lived OIDC token from Azure DevOps, which GCP exchanges for a temporary access token via Workload Identity Federation.

## Prerequisites

- A GCP project with Owner or IAM Admin permissions
- `gcloud` CLI installed, or access to the GCP Console
- Your Azure DevOps organization ID (found in `https://dev.azure.com/{org}/_settings/organizationAad`)

## Important: the Azure DevOps issuer used below is being retired

Everything in this guide trusts the Azure DevOps OIDC issuer, `https://vstoken.dev.azure.com/`. Microsoft has deprecated that issuer in favor of Microsoft Entra-issued tokens and will retire it:

| Milestone  | Date        |
| ---------- | ----------- |
| Deprecated | 1 July 2026 |
| Retired    | 1 July 2027 |

The service connection type this task uses (`PTTGoogleCloudServiceEndpoint`) is a placeholder connection with no Entra app registration behind it, so it has no federated credential of its own and keeps minting `vstoken`-format tokens today. Whether the OIDC request API will still mint tokens for a non-WIF-scheme connection after retirement is an open question, along with the eventual fix direction — see [issue #959](https://github.com/sethbacon/azure-pipelines-terraform/issues/959) for the full analysis and to track progress. There is nothing to change in this guide today, but the workload identity pool provider and attribute condition below will need to be revisited before 1 July 2027; do not assume the setup here is permanent.

**Confirmed empirically (2026-08-19):** requesting a token from the same generic OIDC endpoint this task uses, with no service connection referenced, against a live Azure DevOps organization still returned a token issued by `vstoken.dev.azure.com` -- the Entra-issuer cutover described above has not reached this code path yet. This is consistent with the retirement being scoped to the "workload identity federation service connection" feature specifically (a connection with a real Entra app or managed identity attached), which this task's placeholder connection type never had in the first place. Re-test before relying on this long-term -- Microsoft has not published a statement either way for this specific case, and this result reflects one organization on one date, not a guarantee.

## Step 1: Enable Required APIs

```bash
gcloud services enable iam.googleapis.com
gcloud services enable iamcredentials.googleapis.com
gcloud services enable sts.googleapis.com
```

## Step 2: Create a Workload Identity Pool

```bash
gcloud iam workload-identity-pools create "azure-devops-pool" \
    --project="<YOUR_PROJECT_ID>" \
    --location="global" \
    --display-name="Azure DevOps"
```

Note the full pool resource name — you will need it:

```text
projects/<PROJECT_NUMBER>/locations/global/workloadIdentityPools/azure-devops-pool
```

To get your project number:

```bash
gcloud projects describe <YOUR_PROJECT_ID> --format="value(projectNumber)"
```

## Step 3: Create an OIDC Provider in the Pool

```bash
gcloud iam workload-identity-pools providers create-oidc "azure-devops-provider" \
    --project="<YOUR_PROJECT_ID>" \
    --location="global" \
    --workload-identity-pool="azure-devops-pool" \
    --display-name="Azure DevOps OIDC" \
    --issuer-uri="https://vstoken.dev.azure.com/<YOUR_ORG_ID>" \
    --allowed-audiences="api://AzureADTokenExchange" \
    --attribute-mapping="google.subject=assertion.sub,attribute.service_connection=assertion.sub"
```

Replace `<YOUR_ORG_ID>` with your Azure DevOps organization ID (the GUID, not the name).

### Restrict to a specific service connection (recommended)

Add an attribute condition to restrict which Azure DevOps service connection can use this provider. The OIDC token `sub` claim format is:

```text
sc://<ORG_NAME>/<PROJECT_NAME>/<SERVICE_CONNECTION_NAME>
```

Update the provider with a condition:

```bash
gcloud iam workload-identity-pools providers update-oidc "azure-devops-provider" \
    --project="<YOUR_PROJECT_ID>" \
    --location="global" \
    --workload-identity-pool="azure-devops-pool" \
    --attribute-condition="attribute.service_connection == 'sc://<ORG_NAME>/<PROJECT_NAME>/<SERVICE_CONNECTION_NAME>'"
```

## Step 4: Create a Service Account for Terraform

Create the service account that Terraform will impersonate:

```bash
gcloud iam service-accounts create "terraform-deployer" \
    --project="<YOUR_PROJECT_ID>" \
    --display-name="Terraform Deployer"
```

Attach the permissions your Terraform configuration requires. Prefer narrow, service-specific predefined roles over `roles/editor` — for example, a configuration that only manages Compute Engine instances and needs to act as a service account on them:

```bash
gcloud projects add-iam-policy-binding <YOUR_PROJECT_ID> \
    --member="serviceAccount:terraform-deployer@<YOUR_PROJECT_ID>.iam.gserviceaccount.com" \
    --role="roles/compute.instanceAdmin.v1"

gcloud projects add-iam-policy-binding <YOUR_PROJECT_ID> \
    --member="serviceAccount:terraform-deployer@<YOUR_PROJECT_ID>.iam.gserviceaccount.com" \
    --role="roles/iam.serviceAccountUser"
```

> **Security note:** grant only the predefined (or custom) roles your Terraform configuration actually needs. `roles/editor` is close to project-wide write access — a leaked plan file, a compromised pipeline dependency, or a misconfigured attribute condition (see below) then has a correspondingly larger blast radius. Combine narrow roles like the ones above (or a custom role) to match your configuration, and widen only as needed.

## Step 5: Grant Workload Identity User Role

Allow the Workload Identity Pool to impersonate the service account:

```bash
gcloud iam service-accounts add-iam-policy-binding \
    "terraform-deployer@<YOUR_PROJECT_ID>.iam.gserviceaccount.com" \
    --project="<YOUR_PROJECT_ID>" \
    --role="roles/iam.workloadIdentityUser" \
    --member="principalSet://iam.googleapis.com/projects/<PROJECT_NUMBER>/locations/global/workloadIdentityPools/azure-devops-pool/attribute.service_connection/sc://<ORG_NAME>/<PROJECT_NAME>/<SERVICE_CONNECTION_NAME>"
```

## Step 6: Collect Values for the Pipeline Task

You will need these values for the pipeline task configuration:

| Value                 | Where to find it                                                        |
| --------------------- | ----------------------------------------------------------------------- |
| Project number        | `gcloud projects describe <PROJECT_ID> --format="value(projectNumber)"` |
| Pool ID               | `azure-devops-pool` (as created above)                                  |
| Provider ID           | `azure-devops-provider` (as created above)                              |
| Service account email | `terraform-deployer@<YOUR_PROJECT_ID>.iam.gserviceaccount.com`          |

## Step 7: Configure the Pipeline Task

```yaml
- task: PipelineTerraformTask@5
  inputs:
    provider: 'gcp'
    command: 'plan'
    environmentServiceNameGCP: 'my-gcp-service-connection'
    environmentAuthSchemeGCP: 'WorkloadIdentityFederation'
    gcpProjectNumber: '123456789012'
    gcpProjectId: 'my-project'
    gcpWorkloadIdentityPoolId: 'azure-devops-pool'
    gcpWorkloadIdentityProviderId: 'azure-devops-provider'
    gcpServiceAccountEmail: 'terraform-deployer@my-project.iam.gserviceaccount.com'
    workingDirectory: '$(System.DefaultWorkingDirectory)/terraform'
```

`environmentServiceNameGCP` names a `PTTGoogleCloudServiceEndpoint` service connection. WIF mode uses it only to request the Azure DevOps OIDC token, so leave its key fields (Client email, Token uri, Private key, Project id) blank.

## How It Works

At runtime, the task:

1. Requests an OIDC token from Azure DevOps (signed by `vstoken.dev.azure.com`)
2. Writes the token to a temporary file on the agent
3. Constructs an external account credentials JSON file pointing to the token file and the GCP WIF pool/provider
4. Sets `GOOGLE_CREDENTIALS` to the path of the credentials file, and `GOOGLE_PROJECT` to `gcpProjectId` (the same project ID the service-connection scheme uses; leave it empty and the project NUMBER is used instead, with a warning)
5. Runs `terraform plan` (or apply/destroy)
6. The Terraform Google provider uses `GOOGLE_CREDENTIALS` to call `sts.googleapis.com` for token exchange
7. GCP validates the OIDC token signature and attribute conditions
8. GCP issues a short-lived access token for the service account

The access token is valid for one hour. When it ends, the provider reads the token file again and exchanges it for a new one. The Azure DevOps token itself is valid for minutes, so the task writes a new one to the file every 4 minutes until the command ends, and an operation can take longer than an hour.

> **Audience scoping:** the task mints the same Azure DevOps OIDC token (ADO's default `api://AzureADTokenExchange` audience) for every cloud — it does not set a per-cloud custom audience or TTL, and cannot: the Azure DevOps OIDC request API does not expose per-exchange audience selection. The provider's `--allowed-audiences` and the `sub` attribute condition (Step 3) are therefore the security boundary: they **must** pin the audience and the exact service-connection `sub` so that only this org/project/service connection can impersonate the service account. This is an operator responsibility, not something the task enforces on your behalf.

## Troubleshooting

### "Error creating service account token: googleapi: Error 403: Permission iam.serviceAccounts.getAccessToken denied"

- The Workload Identity Pool principal does not have `roles/iam.workloadIdentityUser` on the service account
- Verify the `--member` value in Step 5 exactly matches the token's `sub` claim path

### "Unable to parse credentials file"

- The external account JSON was not written correctly
- Check the task output for the credentials file path and verify the JSON is valid

### "Invalid JWT: Token must be a short-lived token"

- The OIDC token has expired. It is short-lived — minutes, not hours; Azure DevOps chooses the exact lifetime and has shortened it before, so do not plan against a specific figure.
- The task replaces the token in the file every 4 minutes while the command runs. If it cannot get a new one, the step log has the warning `Could not renew the sign-in token of the service connection`, with the reason.
- Without that warning, check that the clock of the agent is synchronized.

### Pool or provider not found

- Verify the pool ID and provider ID are exactly as specified (case-sensitive)
- Verify the pool is in the `global` location
