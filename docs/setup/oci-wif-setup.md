# OCI Workload Identity Federation Setup

This guide covers the one-time OCI configuration needed to use Workload Identity Federation (OIDC) with the **Pipeline Tasks for Terraform** extension.

WIF eliminates the need to store a static OCI API signing key in Azure DevOps. Instead, the pipeline requests a short-lived OIDC token from Azure DevOps, exchanges it with OCI Identity Domains for a temporary User Principal Session Token (UPST) bound to an ephemeral, per-run RSA key pair, and Terraform authenticates with that UPST for the duration of the job.

This flow is more involved to set up than the [AWS](aws-wif-setup.md) and [GCP](gcp-wif-setup.md) equivalents — it configures OCI's federated JWT-to-UPST token exchange (an Identity Domains feature, mostly configured via REST/CLI rather than the Console) rather than a simpler provider/pool object. See Oracle's own [Token Exchange Grant Type: Exchanging a JSON Web Token for a UPST](https://docs.oracle.com/en-us/iaas/Content/Identity/api-getstarted/json_web_token_exchange.htm) guide for the authoritative reference on every field used below.

## Prerequisites

- An OCI tenancy with an Identity Domain (the tenancy's default domain works) and Identity Domain Administrator access
- Ability to call the Identity Domain's admin API (`IdentityPropagationTrusts`) — via `curl`/REST or the `oci iam domains` / `oci identity-domains` CLI commands. Most of this setup is not yet exposed as a stable Console click-path
- IAM permissions to create a group and write a policy in the target compartment
- Your Azure DevOps organization ID (found in `https://dev.azure.com/{org}/_settings/organizationAad`)

## Important: the Azure DevOps issuer used below is being retired

Everything in this guide trusts the Azure DevOps OIDC issuer, `https://vstoken.dev.azure.com/`. Microsoft has deprecated that issuer in favor of Microsoft Entra-issued tokens and will retire it:

| Milestone  | Date        |
| ---------- | ----------- |
| Deprecated | 1 July 2026 |
| Retired    | 1 July 2027 |

The service connection type this task uses (`PTTOCIServiceEndpoint`) is a placeholder connection with no Entra app registration behind it, so it has no federated credential of its own and keeps minting `vstoken`-format tokens today. Whether the OIDC request API will still mint tokens for a non-WIF-scheme connection after retirement is an open question, along with the eventual fix direction — see [issue #959](https://github.com/sethbacon/azure-pipelines-terraform/issues/959) for the full analysis and to track progress. There is nothing to change in this guide today, but the Identity Propagation Trust's `issuer`/`publicKeyEndpoint` below will need to be revisited before 1 July 2027; do not assume the setup here is permanent.

**Confirmed empirically (2026-08-19):** requesting a token from the same generic OIDC endpoint this task uses, with no service connection referenced, against a live Azure DevOps organization still returned a token issued by `vstoken.dev.azure.com` -- the Entra-issuer cutover described above has not reached this code path yet. This is consistent with the retirement being scoped to the "workload identity federation service connection" feature specifically (a connection with a real Entra app or managed identity attached), which this task's placeholder connection type never had in the first place. Re-test before relying on this long-term -- Microsoft has not published a statement either way for this specific case, and this result reflects one organization on one date, not a guarantee.

## Step 1: Create an Identity Domain application for token exchange

1. In the OCI Console, go to **Identity & Security** → **Domains** → select your domain → **Applications** → **Add application**
2. Choose **Confidential Application**, give it a name (e.g. `azure-devops-terraform-token-exchange`), and do **not** grant it any app roles — it is not itself the identity that ends up in the UPST, it only identifies which trust configuration a token-exchange request is allowed to use
3. Activate the application and note its **Client ID** — this is the value you will enter as the task's `ociWifClientId` input

The extension's token-exchange request (`exchangeOidcForUpst()`) sends only this `client_id`, never a client secret — the Azure DevOps-signed OIDC JWT (`subject_token`) is the credential OCI actually verifies against the trust configuration in Step 3, not the application itself.

## Step 2: Create (or choose) the OCI identity the federated token maps to

Create a dedicated, non-interactive **service user** for the pipeline rather than mapping to a real person's account:

```bash
curl -X POST "https://<identity-domain-admin-url>/admin/v1/Users" \
  -H "Authorization: Bearer <IDA-scoped access token>" \
  -H "Content-Type: application/json" \
  -d '{
    "schemas": ["urn:ietf:params:scim:schemas:core:2.0:User"],
    "urn:ietf:params:scim:schemas:oracle:idcs:extension:user:User": {
      "serviceUser": true
    },
    "userName": "svc-azdo-terraform"
  }'
```

A service user cannot sign in interactively or hold API keys/passwords — it exists only to be a policy-attachable principal. Add it to an IAM group (e.g. `TerraformCIDeployers`) that your policy in Step 4 will target.

## Step 3: Configure the Identity Propagation Trust

Create a `JWT`-type Identity Propagation Trust that tells OCI how to validate the Azure DevOps OIDC token and which OCI identity to issue the UPST for:

```bash
curl -X POST "https://<identity-domain-admin-url>/admin/v1/IdentityPropagationTrusts" \
  -H "Authorization: Bearer <IDA-scoped access token>" \
  -H "Content-Type: application/json" \
  -d '{
    "schemas": ["urn:ietf:params:scim:schemas:oracle:idcs:IdentityPropagationTrust"],
    "name": "azure-devops-terraform",
    "active": true,
    "type": "JWT",
    "issuer": "https://vstoken.dev.azure.com/<your-azure-devops-organization-id>",
    "publicKeyEndpoint": "https://vstoken.dev.azure.com/<your-azure-devops-organization-id>/.well-known/openid-configuration",
    "oauthClients": ["<client-id-from-step-1>"],
    "subjectClaimName": "sub",
    "allowImpersonation": true,
    "impersonationServiceUsers": [
      {
        "rule": "sub eq sc://<ORG_NAME>/<PROJECT_NAME>/<SERVICE_CONNECTION_NAME>",
        "value": "<service-user-id-from-step-2>"
      }
    ],
    "clientClaimName": "aud",
    "clientClaimValues": ["api://AzureADTokenExchange"]
  }'
```

Replace `<your-azure-devops-organization-id>` with your org's GUID (not the org name), the placeholder IDs with the values from Steps 1–2, and the three names in the rule with those of your organization, project and service connection, exactly as Azure DevOps shows them.

**The exact `sub` rule is required.** The issuer and the audience are the same for every service connection of the organization, so the rule is the only part of the trust that names yours. With `sub eq *`, every pipeline in the organization that can use any service connection can get a session for this service user. Add one entry per service connection that needs access; do not use a wildcard.

> **If you followed an earlier version of this guide**, your trust has the rule `sub eq *`. Replace it with the exact rule above.

## Step 4: Write an IAM policy for the mapped identity

Grant the group from Step 2 whatever access your Terraform configuration needs, scoped to the narrowest compartment that works — e.g.:

```text
Allow group TerraformCIDeployers to manage all-resources in compartment my-terraform-compartment
```

Prefer resource-type-specific verbs/compartments over `manage all-resources` at the tenancy root wherever your configuration allows it.

## Step 5: Configure the Pipeline Task

```yaml
- task: PipelineTerraformTask@5
  inputs:
    provider: 'oci'
    command: 'plan'
    environmentServiceNameOCI: 'my-oci-service-connection'
    environmentAuthSchemeOCI: 'WorkloadIdentityFederation'
    ociWifTenancyOcid: 'ocid1.tenancy.oc1..aaaaaaaa...'
    ociWifRegion: 'us-ashburn-1'
    ociWifIdentityDomainUrl: 'https://idcs-abc123.identity.oraclecloud.com'
    ociWifClientId: '<client-id-from-step-1>'
    workingDirectory: '$(System.DefaultWorkingDirectory)/terraform'
```

`environmentServiceNameOCI` still points at a `PTTOCIServiceEndpoint` service connection — WIF mode uses it only to request the Azure DevOps OIDC token (via the connection's federated-identity capability), not for any static credential it may also carry. Its API key fields can be left blank.

## How It Works

At runtime (`oci-terraform-command-handler.ts`, calling `exchangeOidcForUpst()` from `@4cloudguru/pipeline-task-ado`), the task:

1. Requests an OIDC token from Azure DevOps for the service connection (signed by `vstoken.dev.azure.com`, default `api://AzureADTokenExchange` audience — the same token-issuance path used for AWS/GCP/AzureRM WIF)
2. Generates an ephemeral RSA-2048 key pair in memory, unique to this task run
3. POSTs the OIDC JWT, the `ociWifClientId`, and the ephemeral public key to `{ociWifIdentityDomainUrl}/oauth2/v1/token` (RFC 8693 token exchange). The destination host is validated against OCI's known Identity Domains realms (`*.identity.oraclecloud.com`, `*.identity.oraclegovcloud.com`, `*.identity.oraclegovcloud.uk`, `*.identity.oraclecloud.eu`) before the JWT is ever sent, and the request refuses to follow any redirect
4. OCI validates the JWT against the Identity Propagation Trust from Step 3, checks the `clientClaimName`/`clientClaimValues` condition, maps it to the service user, and returns a UPST bound (proof-of-possession) to the ephemeral public key
5. The task writes the UPST, the ephemeral private key, and an OCI config file with a security-token profile to per-run temp files. It points the Terraform OCI provider at them with `TF_HOME_OVERRIDE` (the provider reads `.oci/config` below that directory), `TF_VAR_auth=SecurityToken`, `TF_VAR_config_file_profile=DEFAULT`, `TF_VAR_tenancy_ocid` and `TF_VAR_region`, and the `oci` command line, for `local-exec`, with `OCI_CLI_CONFIG_FILE`, `OCI_CLI_PROFILE` and `OCI_CLI_AUTH`. A `provider "oci"` block needs no arguments; if it sets `auth` or `config_file_profile`, they must have these values
6. Runs `terraform plan` (or apply/destroy) — the OCI provider authenticates using the security-token profile
7. All WIF temp files (UPST, ephemeral private key, config) are removed at the end of the task, alongside the other tracked temp files

The UPST and the tenancy's normal session-token lifetime apply — there is no static long-lived credential to rotate or leak. The task exchanges a new Azure DevOps token for a new UPST every 2 minutes and puts it in the same file until the command ends. The provider and the state backend read that file for every request, so an operation can take longer than one session.

> **Audience scoping:** the OIDC token minted for OCI carries the same default `api://AzureADTokenExchange` audience used for every cloud in this extension — the task does not set a per-cloud custom audience or TTL, and cannot: the Azure DevOps OIDC request API does not expose per-exchange audience selection. It is the Identity Propagation Trust's `issuer`, `clientClaimName`/`clientClaimValues`, and `subjectClaimName` conditions (Step 3) that form the actual security boundary. Of these, only the `sub` rule of `impersonationServiceUsers` names your service connection, as the `sub` condition does in the AWS and GCP guides; the others hold for every service connection in the organization. This is an operator responsibility, not something the task enforces on your behalf.

## Using Workload Identity Federation for the state backend

The OCI Object Storage state backend (`backendType: 'oci'` with `backendOCIStateBackend: 'objectStorage'`, Terraform 1.12 or later) can use the same federation. Set `backendAuthSchemeOCI: 'WorkloadIdentityFederation'` and the four `backendOCIWif*` inputs, which mirror the provider's `ociWif*` inputs; see [Init with the OCI Object Storage backend (Workload Identity Federation)](../yaml-examples.md#init-with-the-oci-object-storage-backend-workload-identity-federation). The identity the trust maps to needs a policy on the state bucket, for example:

```text
Allow group TerraformCIDeployers to manage objects in compartment my-state-compartment where target.bucket.name = 'tfstate'
```

The task makes the same exchange as above. Terraform's `oci` backend reads other variables than the provider: the task writes a second security-token profile to `.oci/config` in a per-run directory, points `OCI_HOME_OVERRIDE` at that directory, and sets `OCI_auth=SecurityToken`, `OCI_config_file_profile` and `OCI_region`. On later state commands it makes the exchange again: with the backend inputs when the step names `backendServiceOCI`, and with the provider's otherwise.

## Troubleshooting

### "OCI token exchange failed: HTTP 400"

- Verify the Identity Propagation Trust's `issuer` exactly matches `https://vstoken.dev.azure.com/<org-id>` (the GUID, not the org name)
- Verify `oauthClients` includes the exact Client ID from Step 1

### "OCI identity domain URL host '...' is not an OCI Identity Domains endpoint"

- `ociWifIdentityDomainUrl` must be an `https://` URL under `*.identity.oraclecloud.com` (or the government/EU realm equivalents) — this is validated before any token is sent

### "OCI token exchange endpoint returned a redirect"

- The task refuses to follow redirects on the token-exchange call. Double-check `ociWifIdentityDomainUrl` points directly at the Identity Domain's base URL, not a login/vanity URL that redirects there

### "OCI token exchange failed" after you made the `sub` rule exact

- The rule must have the subject of the token, `sc://<ORG_NAME>/<PROJECT_NAME>/<SERVICE_CONNECTION_NAME>`. Check the three names, also after you rename the project or the service connection

### Token exchange succeeds but Terraform still fails to authenticate

- Versions up to 1.23.1 of the extension did not hand the session to the provider ("did not find a proper configuration for user"); update the extension
- Confirm the group from Step 2/4 has a policy grant covering the resources your configuration touches
- Confirm `ociWifTenancyOcid` and `ociWifRegion` match the tenancy/region the Identity Domain and policy live in
