# AWS Workload Identity Federation Setup

This guide covers the one-time AWS configuration needed to use Workload Identity Federation (OIDC) with the **Pipeline Tasks for Terraform** extension.

WIF eliminates the need to store static AWS access keys in Azure DevOps. Instead, the pipeline requests a short-lived OIDC token from Azure DevOps, which is used to assume an IAM role via AWS STS.

## Prerequisites

- An AWS account with permissions to create IAM Identity Providers and Roles
- Your Azure DevOps organization ID (found in `https://dev.azure.com/{org}/_settings/organizationAad`)

## Important: the Azure DevOps issuer used below is being retired

Everything in this guide trusts the Azure DevOps OIDC issuer, `https://vstoken.dev.azure.com/`. Microsoft has deprecated that issuer in favor of Microsoft Entra-issued tokens and will retire it:

| Milestone  | Date        |
| ---------- | ----------- |
| Deprecated | 1 July 2026 |
| Retired    | 1 July 2027 |

The service connection type this task uses (`PTTAWSServiceEndpoint`) is a placeholder connection with no Entra app registration behind it, so it has no federated credential of its own and keeps minting `vstoken`-format tokens today. Whether the OIDC request API will still mint tokens for a non-WIF-scheme connection after retirement is an open question, along with the eventual fix direction — see [issue #959](https://github.com/sethbacon/azure-pipelines-terraform/issues/959) for the full analysis and to track progress. There is nothing to change in this guide today, but the IAM OIDC provider and trust policy below will need to be revisited before 1 July 2027; do not assume the setup here is permanent.

**Confirmed empirically (2026-08-19):** requesting a token from the same generic OIDC endpoint this task uses, with no service connection referenced, against a live Azure DevOps organization still returned a token issued by `vstoken.dev.azure.com` -- the Entra-issuer cutover described above has not reached this code path yet. This is consistent with the retirement being scoped to the "workload identity federation service connection" feature specifically (a connection with a real Entra app or managed identity attached), which this task's placeholder connection type never had in the first place. Re-test before relying on this long-term -- Microsoft has not published a statement either way for this specific case, and this result reflects one organization on one date, not a guarantee.

## Step 1: Create an IAM OIDC Identity Provider

1. Sign in to the AWS Management Console and navigate to **IAM** → **Identity providers**
2. Click **Add provider**
3. Select **OpenID Connect**
4. Set **Provider URL** to: `https://vstoken.dev.azure.com/<your-azure-devops-organization-id>`
   - Replace `<your-azure-devops-organization-id>` with your org's GUID (not the org name)
   - Example: `https://vstoken.dev.azure.com/a1b2c3d4-e5f6-7890-abcd-ef1234567890`
5. Click **Get thumbprint** to automatically populate the certificate thumbprint
6. Set **Audience** to: `api://AzureADTokenExchange`
7. Click **Add provider**

## Step 2: Create an IAM Role for Terraform

1. Navigate to **IAM** → **Roles** → **Create role**
2. Select **Web identity** as the trusted entity type
3. Select the identity provider you just created
4. Set audience to `api://AzureADTokenExchange`
5. Click **Next** and attach a policy scoped to what your Terraform configuration actually manages. For example, a role that only provisions EC2 instances behind a naming convention:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": [
           "ec2:RunInstances",
           "ec2:CreateTags"
         ],
         "Resource": "*",
         "Condition": {
           "StringLike": { "aws:RequestTag/Name": "terraform-*" }
         }
       },
       {
         "Effect": "Allow",
         "Action": [
           "ec2:DescribeInstances",
           "ec2:DescribeTags",
           "ec2:TerminateInstances"
         ],
         "Resource": "*"
       }
     ]
   }
   ```

   > **Security note:** `aws:RequestTag` only constrains actions that create or apply tags (here, `RunInstances` and `CreateTags`); it has no effect on read-only `Describe*` calls or on `TerminateInstances`, which act on resources that already exist. Use `aws:ResourceTag` or an explicit resource ARN if you need to scope those to specific instances.

   Adjust the actions/resources/conditions to match your configuration; avoid an AWS managed `*FullAccess` policy unless your Terraform configuration genuinely spans the whole service.

6. Name the role (e.g., `TerraformDeployRole`) and create it

> **Security note:** grant the role only the actions and resources your Terraform configuration touches. A broad managed policy like `AmazonEC2FullAccess` gives the WIF-assumed identity far more reach than a CI pipeline needs, so a leaked plan file, a compromised dependency in the pipeline, or a misconfigured `sub`/`aud` condition (see below) has a correspondingly larger blast radius. Prefer a custom, resource- or tag-scoped policy and widen it only as needed.

### Restrict to a specific Azure DevOps service connection (recommended)

Edit the role's trust policy to add a condition that restricts which service connection can assume the role. This prevents other pipelines in your org from using this role.

The OIDC token's `sub` claim contains the service connection ID. To find your service connection ID:

1. Go to **Project Settings** → **Service connections**
2. Click your AWS service connection
3. The ID is the GUID in the browser URL

Update the trust policy condition:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::<ACCOUNT_ID>:oidc-provider/vstoken.dev.azure.com/<ORG_ID>"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "vstoken.dev.azure.com/<ORG_ID>:aud": "api://AzureADTokenExchange",
          "vstoken.dev.azure.com/<ORG_ID>:sub": "sc://<ORG_NAME>/<PROJECT_NAME>/<SERVICE_CONNECTION_NAME>"
        }
      }
    }
  ]
}
```

Replace `<ACCOUNT_ID>`, `<ORG_ID>`, `<ORG_NAME>`, `<PROJECT_NAME>`, and `<SERVICE_CONNECTION_NAME>` with your values.

### Optional: pinning the role session name

`AWS_ROLE_SESSION_NAME` is the human-readable half of CloudTrail's `userIdentity.arn`
(`arn:aws:sts::<acct>:assumed-role/<Role>/<SessionName>`), so it is the field an incident responder
pivots on to find which pipeline and which run made a change.

Leave `awsSessionName` / `backendAWSSessionName` **blank** (the default) and the task derives a
distinct name per run — `ado-tf-<System.TeamProject>-<Build.BuildId>` for the provider, and
`ado-tf-backend-...` for the state backend, so the two sessions of one job stay distinguishable —
sanitized to AWS's `[A-Za-z0-9_+=,.@-]` charset and truncated to 64 characters from the right so the
build id always survives.

> **Behaviour change.** Earlier versions used the fixed constants `AzureDevOps-Terraform` and
> `AzureDevOps-Terraform-Backend` for every federated run of every pipeline in every organization.
> **If your trust policy pins `sts:RoleSessionName` to either constant, assume-role will now be
> denied.** Drop the condition, widen it to a prefix, or set the input explicitly to the old value.

To keep an `sts:RoleSessionName` condition while still getting per-run attribution, match the prefix:

```json
"Condition": {
  "StringEquals": {
    "vstoken.dev.azure.com/<ORG_ID>:aud": "api://AzureADTokenExchange",
    "vstoken.dev.azure.com/<ORG_ID>:sub": "sc://<ORG_NAME>/<PROJECT_NAME>/<SERVICE_CONNECTION_NAME>"
  },
  "StringLike": {
    "sts:RoleSessionName": "ado-tf-MyProject-*"
  }
}
```

An explicit input still wins, and is validated against AWS's own grammar (2-64 characters from
`[A-Za-z0-9_+=,.@-]`) so an invalid value fails in the task with a clear message rather than as an
opaque STS rejection.

## Step 3: Configure the Pipeline Task

In your Azure Pipeline YAML, add the Terraform task with the WIF auth scheme:

```yaml
- task: PipelineTerraformTask@5
  inputs:
    provider: 'aws'
    command: 'plan'
    environmentServiceNameAWS: 'my-aws-service-connection'
    environmentAuthSchemeAWS: 'WorkloadIdentityFederation'
    awsRoleArn: 'arn:aws:iam::123456789012:role/TerraformDeployRole'
    awsRegion: 'us-east-1'
    # awsSessionName: optional. Leave it out and the task derives a per-run
    # name: ado-tf-<TeamProject>-<BuildId> (ado-tf-backend-... for the backend).
    workingDirectory: '$(System.DefaultWorkingDirectory)/terraform'
```

## How It Works

At runtime, the task:

1. Requests an OIDC token from Azure DevOps (signed by `vstoken.dev.azure.com`)
2. Writes the token to a temporary file on the agent
3. Sets `AWS_ROLE_ARN`, `AWS_WEB_IDENTITY_TOKEN_FILE`, `AWS_REGION`, and `AWS_ROLE_SESSION_NAME` environment variables
4. Runs `terraform plan` (or apply/destroy)
5. The Terraform AWS provider calls `sts:AssumeRoleWithWebIdentity` using the token file
6. AWS validates the token signature against the registered OIDC provider
7. If the conditions in the trust policy match, AWS issues temporary credentials for the role

The temporary credentials last one hour by default. When they end, the AWS provider reads the token file again and assumes the role once more. The Azure DevOps token itself is valid for minutes, so the task writes a new one to the file every 4 minutes until the command ends, and an operation can take longer than an hour.

> **Audience scoping:** the task mints the same Azure DevOps OIDC token (ADO's default `api://AzureADTokenExchange` audience) for every cloud — it does not set a per-cloud custom audience or TTL, and cannot: the Azure DevOps OIDC request API does not expose per-exchange audience selection. The IAM role's trust-policy `:aud` and `:sub` conditions (Step 2) are therefore the security boundary: they **must** pin the audience and the exact service-connection `sub` so that only this org/project/service connection can assume the role. This is an operator responsibility, not something the task enforces on your behalf.

## Troubleshooting

### "WebIdentityErr: failed to retrieve credentials"

- Verify the role ARN is correct
- Verify the trust policy audience matches `api://AzureADTokenExchange`
- Verify the `sub` condition (if set) matches the service connection path exactly

### "InvalidIdentityToken: No OpenIDConnect provider found"

- The OIDC provider URL must exactly match the issuer in the token
- Verify your organization ID is the GUID, not the name

### Token not generated

- The Azure DevOps service connection must have the Workload Identity Federation capability
- Verify `SYSTEM_OIDCREQUESTURI` is available in the pipeline (it is set automatically for pipelines using service connections with WIF)
