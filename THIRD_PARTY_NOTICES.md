# Third-Party Notices

This project ships third-party npm packages inside the published extension, and is additionally
inspired by the projects credited further down. The first table lists only the packages a task depends
on directly. Those bring packages of their own, under the MIT, ISC, BSD-2-Clause, BSD-3-Clause,
Python-2.0 and WTFPL licenses. The CycloneDX SBOMs (`sbom-*.cdx.json`) attached to each
[GitHub release](https://github.com/sethbacon/azure-pipelines-terraform/releases) list every package
with its version and license.

Two different mechanisms
are used: task-level dependencies are installed as ordinary `node_modules` packages copied
into the `.vsix` alongside each task's `tsc`-compiled JavaScript (unmodified, not run through a
bundler); the Terraform results tab's UI dependencies are the exception — they are webpack-
bundled into a single `build/tab/tabContent.js` (see CONTRIBUTING.md's build-flow section).

## Task dependencies (shipped via each task's `node_modules`)

Each package below is distributed under an OSI-approved license. The license files of these packages,
and of those they depend on, ship unmodified in each package's own `node_modules` directory. A few
packages publish no license file and only name their license in `package.json`.

| Package                                  | Bundled into                                                                                           | License           |
| ----------------------------------------- | ------------------------------------------------------------------------------------- | ----------------- |
| markdown-it                              | Markdown2Html                                                                                          | MIT               |
| highlight.js                             | Markdown2Html                                                                                          | BSD-3-Clause      |
| js-yaml                                  | Markdown2Html (front matter)                                                                           | MIT               |
| cheerio                                  | Markdown2Html, PublishKbArticle (HTML sanitize/validate)                                               | MIT               |
| sanitize-html                            | Markdown2Html, PublishKbArticle (allowlist HTML sanitizer)                                             | MIT               |
| openpgp                                  | TerraformInstaller, PolicyAgentInstaller (GPG signature verification)                                  | LGPL-3.0-or-later |
| undici                                   | PolicyAgentInstaller, PublishKbArticle, TerraformDocs, TerraformDocsInstaller, TerraformDriftReport, TerraformInstaller, TerraformModulePublish, TerraformPolicyCheck, TerraformProviderMirror, TerraformTaskV5 (HTTP/proxy client) | MIT               |
| @4cloudguru/terraform-drift-contract     | TerraformDriftReport (drift-summary contract)                                                          | Apache-2.0        |
| @4cloudguru/pipeline-task-core           | PolicyAgentInstaller, PublishKbArticle, TerraformDocs, TerraformDocsInstaller, TerraformDriftReport, TerraformInstaller, TerraformModulePublish, TerraformPolicyCheck, TerraformProviderMirror, TerraformTaskV5 (shared HTTP transport, retry, and secret-handling helpers) | Apache-2.0        |
| @4cloudguru/pipeline-task-ado            | PolicyAgentInstaller, PublishKbArticle, TerraformDocs, TerraformDocsInstaller, TerraformDriftReport, TerraformInstaller, TerraformModulePublish, TerraformPolicyCheck, TerraformProviderMirror, TerraformTaskV5 (shared secure-temp-file, OIDC-token, and environment-variable helpers) | Apache-2.0        |
| azure-pipelines-task-lib                 | All 11 tasks (ADO task SDK — inputs, variables, tool runners)                                          | MIT               |
| azure-pipelines-tool-lib                 | TerraformInstaller, PolicyAgentInstaller, TerraformDocsInstaller (tool download/cache)                 | MIT               |
| azure-devops-node-api                    | TerraformTaskV5 (Azure DevOps REST API client)                                                         | MIT               |
| azure-pipelines-tasks-artifacts-common   | TerraformTaskV5 (shared artifact utilities)                                                            | MIT               |
| azure-pipelines-tasks-securefiles-common | TerraformTaskV5 (secure file download)                                                                 | MIT               |

> **openpgp (LGPL-3.0-or-later) relinking note:** openpgp ships as the unmodified files
> published to npm — copied into `TerraformInstallerV1`'s and `PolicyAgentInstallerV1`'s
> `node_modules/openpgp` as-is, not minified or otherwise transformed into a single bundle.
> (`webpack.config.js` minifies only the tab bundle; it marks the copied `Tasks/` tree as
> already minimized, so Terser leaves every task file as it was compiled or installed.)
> The corresponding source for relinking/modification purposes is therefore simply the
> package's public upstream source, https://github.com/openpgpjs/openpgpjs (also retrievable
> from the npm registry tarball for the exact version pinned in each task's `package.json`).

## Terraform results tab dependencies (webpack-bundled)

`src/tab/tabContent.tsx` and its component tree are webpack-bundled and minified into a single
`build/tab/tabContent.js` inside the `.vsix`, with the bundled packages' license headers
extracted to `build/tab/tabContent.js.LICENSE.txt` beside it (see CONTRIBUTING.md). They come from the
root `devDependencies` (not task-level runtime `dependencies`), and this table lists every package
with code in that bundle:

| Package                    | Bundled into                                       | License |
| --------------------------- | ----------------------------------------------------- | ------- |
| react                      | Terraform results tab (`build/tab/tabContent.js`) | MIT     |
| react-dom                  | Terraform results tab (`build/tab/tabContent.js`) | MIT     |
| azure-devops-extension-sdk | Terraform results tab (`build/tab/tabContent.js`) | MIT     |
| azure-devops-extension-api | Terraform results tab (`build/tab/tabContent.js`) | MIT     |
| scheduler                  | Terraform results tab (`build/tab/tabContent.js`) | MIT     |
| whatwg-fetch               | Terraform results tab (`build/tab/tabContent.js`) | MIT     |
| css-loader                 | Terraform results tab (`build/tab/tabContent.js`) | MIT     |
| style-loader               | Terraform results tab (`build/tab/tabContent.js`) | MIT     |
| tslib                      | Terraform results tab (`build/tab/tabContent.js`) | 0BSD    |

> Maintained manually: when adding or removing a bundled runtime dependency, update this
> file. (A generated SPDX/license report is a tracked future improvement.)

---

This project is also inspired by the following open-source projects:

---

## jason-johnson/azure-pipelines-tasks-terraform

**Repository:** https://github.com/jason-johnson/azure-pipelines-tasks-terraform
**License:** MIT

The `publishPlanResults` input name, `terraform-plan-results` attachment type convention,
and the general architecture of the Terraform Plan tab (pipeline task publishes plan output
as a build attachment; extension tab reads and renders it) were informed by studying this
extension. No code was copied. All implementation is original.

```txt
MIT License

Copyright (c) 2021 Charles Zipp
Copyright (c) 2023 Jason Johnson

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## JaydenMaalouf/azure-pipelines-terraform-output

**Repository:** https://github.com/JaydenMaalouf/azure-pipelines-terraform-output
**License:** MIT

The webpack configuration pattern for bundling Azure DevOps extension tab UI alongside
pipeline tasks, and the `dynamic: true` contribution property were informed by studying
this extension. No code was copied. All implementation is original.

```txt
MIT License

Copyright (c) Microsoft Corporation. All rights reserved.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE
```

---

## Origin: internal Python scripts (same author)

`PublishKbArticleV1` and `Markdown2HtmlV1` are TypeScript ports of pre-existing
Python tooling by this project's author — `publish_kb_article.py` (ServiceNow
knowledge-base publishing) and `md2html_converter.py` (Markdown-to-HTML
rendering) — carried over to preserve their established behavior. These are the
author's own prior work, not third-party dependencies; they are recorded here,
alongside the design inspirations above, so the provenance of those two tasks is
not lost.
