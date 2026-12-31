// Smoke-harness fixture (#719): backend "local" + the built-in terraform_data
// resource (Terraform core >= 1.4, no external provider) so `terraform init`
// is fully offline -- no registry.terraform.io dependency in CI. Deliberately
// declares NO cloud provider block, so the ARM_*/AWS_*/GOOGLE_*/etc.
// environment variables the task's handleProvider() writes are simply never
// consumed by terraform -- this is what lets the harness exercise the task's
// real argv-build + real-terraform-exec path with zero cloud calls.
//
// Do NOT use null_resource/random -- both require a provider download.

terraform {
  backend "local" {}
}

variable "env" {
  type    = string
  default = "staging"
}

# A sensitive value inside a larger one: Terraform marks only its own path, and
# SmokeL0.ts looks for this text in everything the task prints or attaches.
variable "login" {
  type = object({ user = string, keys = map(list(string)) })
  default = {
    user = "smoke"
    keys = { primary = ["smoke-canary-5f3a91"] }
  }
  sensitive = true
}

resource "terraform_data" "example" {
  input = var.env

  # Not `input`: the provider copies that to the `output` attribute, which
  # Terraform does not mark as sensitive.
  triggers_replace = {
    region = "smoke-region"
    login  = { user = "smoke", keys = var.login.keys }
  }
}

output "env_output" {
  value = var.env
}

output "login" {
  value     = { region = "smoke-region", login = var.login }
  sensitive = true
}
