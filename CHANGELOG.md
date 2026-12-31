# Changelog

All notable changes to **Pipeline Tasks for Terraform** (`sethbacon.pipeline-tasks-terraform`) are documented here.

This project adheres to [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and uses [semantic versioning](https://semver.org/).

## [1.24.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.23.2...v1.24.0) (2026-12-31)


### Features

* support Terraform Enterprise as the hcp backend ([#1417](https://github.com/sethbacon/azure-pipelines-terraform/issues/1417)) ([8035c99](https://github.com/sethbacon/azure-pipelines-terraform/commit/8035c99a5167d5963b59fb4f9495d2dad574716e))


### Bug Fixes

* check inputs and retries where a wrong guess does harm ([#1411](https://github.com/sethbacon/azure-pipelines-terraform/issues/1411)) ([6d0e51b](https://github.com/sethbacon/azure-pipelines-terraform/commit/6d0e51bf34f0f8f72a03894e03ae1a67b50126a1))
* check signed sums from a registry and run the installed tools ([#1412](https://github.com/sethbacon/azure-pipelines-terraform/issues/1412)) ([59ab495](https://github.com/sethbacon/azure-pipelines-terraform/commit/59ab495e6105cce06cd0f5c56454a6750c7a52a5))
* cloud connections in long, mixed and failing runs ([#1410](https://github.com/sethbacon/azure-pipelines-terraform/issues/1410)) ([8cced3a](https://github.com/sethbacon/azure-pipelines-terraform/commit/8cced3adc08f44b030bb195a6829081a367dd2cd))
* **deps:** update js-yaml, glob and ws for new advisories ([#1414](https://github.com/sethbacon/azure-pipelines-terraform/issues/1414)) ([54527a8](https://github.com/sethbacon/azure-pipelines-terraform/commit/54527a8719799171bd3649e998ae5de58ba963aa))
* fail policy checks that evaluated nothing, and show git's error ([#1413](https://github.com/sethbacon/azure-pipelines-terraform/issues/1413)) ([2b81e87](https://github.com/sethbacon/azure-pipelines-terraform/commit/2b81e877241fa5d8e849ab0452b75290a0d9df17))
* renew the OCI session token while Terraform runs ([#1419](https://github.com/sethbacon/azure-pipelines-terraform/issues/1419)) ([269d5fc](https://github.com/sethbacon/azure-pipelines-terraform/commit/269d5fc38af429dd89da86759b489b0ad0cf0b7f))


### Documentation

* correct the WIF, security and input documentation ([#1415](https://github.com/sethbacon/azure-pipelines-terraform/issues/1415)) ([6bc603f](https://github.com/sethbacon/azure-pipelines-terraform/commit/6bc603f2b5bb404889a5d879e559fcc5aff22333))

## [1.23.2](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.23.1...v1.23.2) (2026-12-30)


### Bug Fixes

* fail policy and drift checks that evaluated nothing ([#1403](https://github.com/sethbacon/azure-pipelines-terraform/issues/1403)) ([a21b1fc](https://github.com/sethbacon/azure-pipelines-terraform/commit/a21b1fc6bcf347257b1c95d5f91973fee125388a))
* find CSS comments as a browser does before checking author styles ([#1405](https://github.com/sethbacon/azure-pipelines-terraform/issues/1405)) ([5f1ecbd](https://github.com/sethbacon/azure-pipelines-terraform/commit/5f1ecbde68868d80fbf88ba4511bed4617f65f03))
* keep secret values out of summaries, the log and readable plan files ([#1409](https://github.com/sethbacon/azure-pipelines-terraform/issues/1409)) ([472670c](https://github.com/sethbacon/azure-pipelines-terraform/commit/472670c05be1f2b5cc37756533fd46b5db2ecc38))
* let Terraform stop cleanly when a run is cancelled ([#1406](https://github.com/sethbacon/azure-pipelines-terraform/issues/1406)) ([2d84a34](https://github.com/sethbacon/azure-pipelines-terraform/commit/2d84a34f343ddf9b57858036913fb71440025a8f))
* run state, workspace and multi-word custom commands ([#1408](https://github.com/sethbacon/azure-pipelines-terraform/issues/1408)) ([fb6b253](https://github.com/sethbacon/azure-pipelines-terraform/commit/fb6b253605168b495315fda7ce02ebfc2e0acaf0))
* **security:** check every part of show JSON output for sensitive values ([#1398](https://github.com/sethbacon/azure-pipelines-terraform/issues/1398)) ([1b38dbd](https://github.com/sethbacon/azure-pipelines-terraform/commit/1b38dbde54814a24b2ff74a8697c67a202f907c0))
* **security:** filter agent commands from all Terraform output the task prints ([#1399](https://github.com/sethbacon/azure-pipelines-terraform/issues/1399)) ([eba412c](https://github.com/sethbacon/azure-pipelines-terraform/commit/eba412cfa2f000da37adb4207b0220bde95eabb1))
* use the cloud identity that the step names ([#1407](https://github.com/sethbacon/azure-pipelines-terraform/issues/1407)) ([09b5ca4](https://github.com/sethbacon/azure-pipelines-terraform/commit/09b5ca42b049383881c6edd289208df69044a069))
* verify a cached tool again when the job requires more than the cache recorded ([#1404](https://github.com/sethbacon/azure-pipelines-terraform/issues/1404)) ([544df58](https://github.com/sethbacon/azure-pipelines-terraform/commit/544df5876c54abf002f686e3318a0037df842599))

## [1.23.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.23.0...v1.23.1) (2026-12-28)


### Bug Fixes

* **security:** cache only the installed tool and its licence terms ([#1373](https://github.com/sethbacon/azure-pipelines-terraform/issues/1373)) ([f45bf53](https://github.com/sethbacon/azure-pipelines-terraform/commit/f45bf536f8321575c3038998b13d5f0e2bbcc81b))
* **security:** clear the older AWS key names before federated sign-in ([#1372](https://github.com/sethbacon/azure-pipelines-terraform/issues/1372)) ([94c57b4](https://github.com/sethbacon/azure-pipelines-terraform/commit/94c57b4a37614965b83814ec33e21ecb1668b33e))

## [1.23.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.22.5...v1.23.0) (2026-12-28)


### Features

* run every task on Node 24 only ([#1363](https://github.com/sethbacon/azure-pipelines-terraform/issues/1363)) ([49c7958](https://github.com/sethbacon/azure-pipelines-terraform/commit/49c79582aeebc57f5b84269b24344bf9b0d70de4))


### Bug Fixes

* **installer:** fail a cache re-check when the source gives an unusable answer ([#1364](https://github.com/sethbacon/azure-pipelines-terraform/issues/1364)) ([e93f1e3](https://github.com/sethbacon/azure-pipelines-terraform/commit/e93f1e32b87bd7cf7b4f83f1ebedb463139aa5f1))
* **security:** mask secure var-file values in the form the CLI prints ([#1362](https://github.com/sethbacon/azure-pipelines-terraform/issues/1362)) ([db39d13](https://github.com/sethbacon/azure-pipelines-terraform/commit/db39d13479886823fa7cecc9bedc19722aa72c21))
* **security:** mask secure variable file values that the scanner misread ([#1360](https://github.com/sethbacon/azure-pipelines-terraform/issues/1360)) ([737bf2c](https://github.com/sethbacon/azure-pipelines-terraform/commit/737bf2c26ca0fcf5c328682c0fb6246b7425e297))
* **security:** refuse dangling symlinks in the containment check ([#1359](https://github.com/sethbacon/azure-pipelines-terraform/issues/1359)) ([3d23278](https://github.com/sethbacon/azure-pipelines-terraform/commit/3d232780e8b2d75599e4282e757a2fc9aabe95d4))

## [1.22.5](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.22.4...v1.22.5) (2026-12-23)


### Bug Fixes

* **deps:** update postcss-selector-parser for GHSA-67xj-gfww-g738 ([#1352](https://github.com/sethbacon/azure-pipelines-terraform/issues/1352)) ([d34e94f](https://github.com/sethbacon/azure-pipelines-terraform/commit/d34e94f20cf962cee89aded39285996eb7a69e44))
* refuse deeply nested HTML and accept the unfixable domutils advisories ([#1354](https://github.com/sethbacon/azure-pipelines-terraform/issues/1354)) ([50d927e](https://github.com/sethbacon/azure-pipelines-terraform/commit/50d927ecc7d7ff3565e7fd9a5d6c495dc47b6063))

## [1.22.4](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.22.3...v1.22.4) (2026-12-22)


### Bug Fixes

* **deps:** override parse5 to 8.1.1 for GHSA-wp8c-jm64-5g84 ([#1348](https://github.com/sethbacon/azure-pipelines-terraform/issues/1348)) ([cc5804e](https://github.com/sethbacon/azure-pipelines-terraform/commit/cc5804e2d3debc7ef1cd4c6fac3ccff77982e34e))
* **installers:** rotate the pinned cosign to v3.1.7 ([#1346](https://github.com/sethbacon/azure-pipelines-terraform/issues/1346)) ([a003e41](https://github.com/sethbacon/azure-pipelines-terraform/commit/a003e416f857312fce6691b9c71d3e01fe2f9d1f))

## [1.22.3](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.22.2...v1.22.3) (2026-12-18)


### Bug Fixes

* **deps:** patch semver for GHSA-rfgr-cjwv-66j6 ([#1337](https://github.com/sethbacon/azure-pipelines-terraform/issues/1337)) ([2377027](https://github.com/sethbacon/azure-pipelines-terraform/commit/2377027cf6f617686f4a49768b6f318fbc824e8d))

## [1.22.2](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.22.1...v1.22.2) (2026-12-14)


### Bug Fixes

* **deps:** override css-what to 8.1.0 in Markdown2Html and PublishKbArticle ([#1334](https://github.com/sethbacon/azure-pipelines-terraform/issues/1334)) ([ad821e0](https://github.com/sethbacon/azure-pipelines-terraform/commit/ad821e0b94c180c966912426b5d8dd4c88f38263))

## [1.22.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.22.0...v1.22.1) (2026-11-30)


### Bug Fixes

* refuse nested OPA bundle manifests ([#1319](https://github.com/sethbacon/azure-pipelines-terraform/issues/1319)) ([22b5806](https://github.com/sethbacon/azure-pipelines-terraform/commit/22b5806c6077837d492f4f20af648c2e5c13a6aa))

## [1.22.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.21.1...v1.22.0) (2026-11-24)


### Features

* native OCI Object Storage state backend ([#1308](https://github.com/sethbacon/azure-pipelines-terraform/issues/1308)) ([8bfdd24](https://github.com/sethbacon/azure-pipelines-terraform/commit/8bfdd24812cabc630339d355a18493d68967acc4)), closes [#1304](https://github.com/sethbacon/azure-pipelines-terraform/issues/1304)


### Bug Fixes

* ignore unset settings in the cached backend ([#1310](https://github.com/sethbacon/azure-pipelines-terraform/issues/1310)) ([19f910b](https://github.com/sethbacon/azure-pipelines-terraform/commit/19f910b53ed7c72510a6d9fe5a085524f4706c31)), closes [#1309](https://github.com/sethbacon/azure-pipelines-terraform/issues/1309)
* make WIF-ignored connection fields optional ([#1303](https://github.com/sethbacon/azure-pipelines-terraform/issues/1303)) ([5cbb1fc](https://github.com/sethbacon/azure-pipelines-terraform/commit/5cbb1fcd5383d1fc98c32c6601e242a05fdb5209))
* save the backend's tenant at init ([#1312](https://github.com/sethbacon/azure-pipelines-terraform/issues/1312)) ([fd11d3a](https://github.com/sethbacon/azure-pipelines-terraform/commit/fd11d3a4408f8b48b0061c305f298ac3db3a1390)), closes [#1311](https://github.com/sethbacon/azure-pipelines-terraform/issues/1311)
* show the backend section backendType picks ([#1306](https://github.com/sethbacon/azure-pipelines-terraform/issues/1306)) ([52a009e](https://github.com/sethbacon/azure-pipelines-terraform/commit/52a009e0fab647c8acc3ed9c97dc27fca183cf0a)), closes [#1305](https://github.com/sethbacon/azure-pipelines-terraform/issues/1305)

## [1.21.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.21.0...v1.21.1) (2026-11-19)


### Bug Fixes

* keep SYSTEM_OIDCREQUESTURI for AzAPI in WIF refresh mode ([#1296](https://github.com/sethbacon/azure-pipelines-terraform/issues/1296)) ([788342b](https://github.com/sethbacon/azure-pipelines-terraform/commit/788342b8873ab87131013bd1cb8ce54be365fdd8))

## [1.21.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.20.6...v1.21.0) (2026-11-17)


### Features

* publish Terraform Policy results to the Tests tab ([#1289](https://github.com/sethbacon/azure-pipelines-terraform/issues/1289)) ([6ea24fd](https://github.com/sethbacon/azure-pipelines-terraform/commit/6ea24fd904114a44ac8c07524ca29c8b986d5d90))
* run HCP Terraform policy sets unchanged ([#1290](https://github.com/sethbacon/azure-pipelines-terraform/issues/1290)) ([c551e9d](https://github.com/sethbacon/azure-pipelines-terraform/commit/c551e9d94938bd47934d645a5a9f7f5c36b6221a))
* run policy repositories' own tests ([#1291](https://github.com/sethbacon/azure-pipelines-terraform/issues/1291)) ([5f00b76](https://github.com/sethbacon/azure-pipelines-terraform/commit/5f00b7673369ebde0895e2f537d12bd95709d9b3))
* Terraform Policy for HCP backends ([#1287](https://github.com/sethbacon/azure-pipelines-terraform/issues/1287)) ([9a8ff95](https://github.com/sethbacon/azure-pipelines-terraform/commit/9a8ff955a17ebe60a2070a11c16d66ed45aee0cb))


### Bug Fixes

* clear Sentinel's cache around every run ([#1294](https://github.com/sethbacon/azure-pipelines-terraform/issues/1294)) ([a76f880](https://github.com/sethbacon/azure-pipelines-terraform/commit/a76f880b198f6855d9ab58be07480f14e9ce431a))
* report failed policies as failures, not as unchecked ([#1293](https://github.com/sethbacon/azure-pipelines-terraform/issues/1293)) ([239b322](https://github.com/sethbacon/azure-pipelines-terraform/commit/239b32230dd7260c2974d9c7ac8715da8369420b))
* version check survives default parameters ([#1292](https://github.com/sethbacon/azure-pipelines-terraform/issues/1292)) ([406f0a3](https://github.com/sethbacon/azure-pipelines-terraform/commit/406f0a3d8bfdcc9d16f4452643464fcb8ec093db))

## [1.20.6](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.20.5...v1.20.6) (2026-11-17)


### Bug Fixes

* block logging commands in tool output ([#1284](https://github.com/sethbacon/azure-pipelines-terraform/issues/1284)) ([730558a](https://github.com/sethbacon/azure-pipelines-terraform/commit/730558a83446947c981d76981f1d414db0200108))

## [1.20.5](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.20.4...v1.20.5) (2026-11-06)


### Bug Fixes

* **deps:** patch follow-redirects and qs, and move glob and minimatch past their advisories ([#1251](https://github.com/sethbacon/azure-pipelines-terraform/issues/1251)) ([539c853](https://github.com/sethbacon/azure-pipelines-terraform/commit/539c853874a2b93c7e228124c05c0a7520c0dce4))

## [1.20.4](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.20.3...v1.20.4) (2026-10-24)


### Bug Fixes

* **deps:** patch undici and three transitive deps ([#1246](https://github.com/sethbacon/azure-pipelines-terraform/issues/1246)) ([2727842](https://github.com/sethbacon/azure-pipelines-terraform/commit/272784290572f185989e8103c131cb523388d5ac))
* **TerraformDriftReport:** per-path attrs, mask only marked values ([#1245](https://github.com/sethbacon/azure-pipelines-terraform/issues/1245)) ([93f3a94](https://github.com/sethbacon/azure-pipelines-terraform/commit/93f3a94a00dfeeed21ac6e3609157e261582e0b1))

## [1.20.3](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.20.2...v1.20.3) (2026-10-22)


### Bug Fixes

* **TerraformDriftReport:** stop reporting a value-free timeouts block ([#1243](https://github.com/sethbacon/azure-pipelines-terraform/issues/1243)) ([fa032e5](https://github.com/sethbacon/azure-pipelines-terraform/commit/fa032e51cfd23141f2e4775dfe8acbe0bf39eb29))

## [1.20.2](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.20.1...v1.20.2) (2026-10-22)


### Bug Fixes

* **deps:** patch follow-redirects, sanitize-html and markdown-it in every task ([#1241](https://github.com/sethbacon/azure-pipelines-terraform/issues/1241)) ([484fbd6](https://github.com/sethbacon/azure-pipelines-terraform/commit/484fbd63862e4319f20018bdf1c41f852a652ed8))

## [1.20.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.20.0...v1.20.1) (2026-10-08)


### Bug Fixes

* **TerraformModulePublish:** checkOnly reads the registry on a 404; ** matches no folder ([#1235](https://github.com/sethbacon/azure-pipelines-terraform/issues/1235)) ([b8db7fb](https://github.com/sethbacon/azure-pipelines-terraform/commit/b8db7fbfff17cc18246dbd805deb794cd5f05b5a))
* **TerraformProviderMirror:** keep direct download off providers the mirror serves ([#1232](https://github.com/sethbacon/azure-pipelines-terraform/issues/1232)) ([dc88d1e](https://github.com/sethbacon/azure-pipelines-terraform/commit/dc88d1e7f15763b9bb689a0292ed13a527bac6bc))


### Dependencies

* move handlebars to 4.7.10 for GHSA-8r5x-fm3f-whwj ([#1233](https://github.com/sethbacon/azure-pipelines-terraform/issues/1233)) ([0c5efca](https://github.com/sethbacon/azure-pipelines-terraform/commit/0c5efca66583a4bdbcfb8c920f33cbe553b40dbe))

## [1.20.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.19.0...v1.20.0) (2026-10-08)


### Features

* **TerraformModulePublish:** add checkOnly, existingVersion and moduleExclude for HCP ([#1229](https://github.com/sethbacon/azure-pipelines-terraform/issues/1229)) ([0e522a3](https://github.com/sethbacon/azure-pipelines-terraform/commit/0e522a3214c59be3944fc55f460251537d16afe8))

## [1.19.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.18.0...v1.19.0) (2026-10-08)


### Features

* **TerraformModulePublish:** publish to HCP via VCS branch, VCS tag, or archive upload ([#1226](https://github.com/sethbacon/azure-pipelines-terraform/issues/1226)) ([ef3d845](https://github.com/sethbacon/azure-pipelines-terraform/commit/ef3d8455bd4683cb746c71f07b1a4105e4735622))


### Documentation

* **TerraformModulePublish:** describe HCP publish behaviour per module kind ([#1228](https://github.com/sethbacon/azure-pipelines-terraform/issues/1228)) ([f8584a8](https://github.com/sethbacon/azure-pipelines-terraform/commit/f8584a80c824b6754dada4d51e79caeba050d893))

## [1.18.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.17.3...v1.18.0) (2026-10-07)


### Features

* **TerraformInstaller:** install OpenTofu from a private registry or mirror ([#1220](https://github.com/sethbacon/azure-pipelines-terraform/issues/1220)) ([a8f4073](https://github.com/sethbacon/azure-pipelines-terraform/commit/a8f4073917f864a53f0b871c380108b4ff69ee50))


### Bug Fixes

* describe what registryAllowedHosts allows in PolicyAgentInstaller and TerraformDocsInstaller ([#1223](https://github.com/sethbacon/azure-pipelines-terraform/issues/1223)) ([7c686af](https://github.com/sethbacon/azure-pipelines-terraform/commit/7c686afc0ead533e24aa2f85acc165f4e38be53c))
* **PublishKbArticle:** honour a service connection's auth scheme ([#1221](https://github.com/sethbacon/azure-pipelines-terraform/issues/1221)) ([d1cc64c](https://github.com/sethbacon/azure-pipelines-terraform/commit/d1cc64c61ddcaf2fa8ca1756ca8bbf70e3b9f7b9))
* **TerraformTaskV5:** correct stateAddress and includeDiagnosticDetail help ([#1225](https://github.com/sethbacon/azure-pipelines-terraform/issues/1225)) ([7f77334](https://github.com/sethbacon/azure-pipelines-terraform/commit/7f77334b8be076588c250e31b3cb9300b552225b))


### Documentation

* rewrite the YAML examples and check them against task.json in CI ([#1222](https://github.com/sethbacon/azure-pipelines-terraform/issues/1222)) ([868ff6b](https://github.com/sethbacon/azure-pipelines-terraform/commit/868ff6bb99e637937bbfc83045098723094111e7))

## [1.17.3](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.17.2...v1.17.3) (2026-10-06)


### Bug Fixes

* **deps:** bump source-map-js to 1.2.2 for GHSA-68fv-2mgg-jv7q ([#1219](https://github.com/sethbacon/azure-pipelines-terraform/issues/1219)) ([94e0b10](https://github.com/sethbacon/azure-pipelines-terraform/commit/94e0b10a0e20a4ca32de1a4b1a1f8268fbf34cbd))
* **deps:** drop unpatched braces via a shelljs 0.8.5 override ([#1206](https://github.com/sethbacon/azure-pipelines-terraform/issues/1206)) ([6d1b757](https://github.com/sethbacon/azure-pipelines-terraform/commit/6d1b75702df5a120707cb232161d2cebb72c174d))
* **deps:** upgrade tool-lib to 2.281.0 and retire the uuid residual ([#1210](https://github.com/sethbacon/azure-pipelines-terraform/issues/1210)) ([f66f71e](https://github.com/sethbacon/azure-pipelines-terraform/commit/f66f71e50fec1661c917b8d93e1fef77ac685876))
* **installers:** verify releases signed before the key was re-certified ([#1211](https://github.com/sethbacon/azure-pipelines-terraform/issues/1211)) ([e17fea6](https://github.com/sethbacon/azure-pipelines-terraform/commit/e17fea6168b9a7f94fb23c7cb26e5c2d750258e7))
* keep PublishKbArticle's source key in Meta ([#1218](https://github.com/sethbacon/azure-pipelines-terraform/issues/1218)) ([e06a28a](https://github.com/sethbacon/azure-pipelines-terraform/commit/e06a28a6875771958ac4211aa40e458cb617c2c8))
* **package:** ship THIRD_PARTY_NOTICES.md in the .vsix ([#1214](https://github.com/sethbacon/azure-pipelines-terraform/issues/1214)) ([5e058fa](https://github.com/sethbacon/azure-pipelines-terraform/commit/5e058fac3364dbdcf2d43087f52c0994fab07be6))

## [1.17.2](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.17.1...v1.17.2) (2026-09-30)


### Bug Fixes

* **module-publish:** retry rate-limited sync ([#1203](https://github.com/sethbacon/azure-pipelines-terraform/issues/1203)) ([5c1b8d3](https://github.com/sethbacon/azure-pipelines-terraform/commit/5c1b8d308e23236188177ad88e818cbe765df8d6))

## [1.17.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.17.0...v1.17.1) (2026-09-27)


### Bug Fixes

* **tab:** load a build announced before mount ([#1197](https://github.com/sethbacon/azure-pipelines-terraform/issues/1197)) ([d1cb0f2](https://github.com/sethbacon/azure-pipelines-terraform/commit/d1cb0f2ec58891d28a1e21d6c763b75c1bcd44c9))

## [1.17.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.16.4...v1.17.0) (2026-09-26)


### Features

* **tab:** compare applies with plans, add a CSP ([#1193](https://github.com/sethbacon/azure-pipelines-terraform/issues/1193)) ([544618d](https://github.com/sethbacon/azure-pipelines-terraform/commit/544618dc236fd8bb5ac505aee14001e1252d5d2e))
* **tab:** inline diffs, hide unchanged resources ([#1189](https://github.com/sethbacon/azure-pipelines-terraform/issues/1189)) ([327698a](https://github.com/sethbacon/azure-pipelines-terraform/commit/327698ac65d296a791e030cd3b96463ecf412efc))
* **tab:** open on what needs review ([#1190](https://github.com/sethbacon/azure-pipelines-terraform/issues/1190)) ([59e5e74](https://github.com/sethbacon/azure-pipelines-terraform/commit/59e5e749af3438a46bb91b7a97ebacff844fe062))
* **tab:** order results by pipeline step ([#1191](https://github.com/sethbacon/azure-pipelines-terraform/issues/1191)) ([3519c1e](https://github.com/sethbacon/azure-pipelines-terraform/commit/3519c1ee6df981cc3287dbde1de1d096adcf8368))
* **tab:** readable attribute diffs ([#1192](https://github.com/sethbacon/azure-pipelines-terraform/issues/1192)) ([b3ff3dc](https://github.com/sethbacon/azure-pipelines-terraform/commit/b3ff3dc0dba7213b6950a00b4f8a4e3d79b1ea79))


### Bug Fixes

* **tab:** blob leak, eager raw view and reloads ([#1187](https://github.com/sethbacon/azure-pipelines-terraform/issues/1187)) ([59db2e3](https://github.com/sethbacon/azure-pipelines-terraform/commit/59db2e36e2c0f8051e056e0502033805aa6eff07))


### Performance

* **tab:** minify the tab bundle ([#1194](https://github.com/sethbacon/azure-pipelines-terraform/issues/1194)) ([3370dc3](https://github.com/sethbacon/azure-pipelines-terraform/commit/3370dc3c671a2b8c294e9f287b43b514f037521b))

## [1.16.4](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.16.3...v1.16.4) (2026-09-24)


### Bug Fixes

* **v5:** stream apply/plan output live instead of replaying it after exit ([#1185](https://github.com/sethbacon/azure-pipelines-terraform/issues/1185)) ([2073975](https://github.com/sethbacon/azure-pipelines-terraform/commit/2073975bfc2d1a22da97a456ba48d510be41d420))

## [1.16.3](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.16.2...v1.16.3) (2026-09-23)


### Bug Fixes

* **deps:** raise the adm-zip override floor to 0.6.1 in every task ([#1181](https://github.com/sethbacon/azure-pipelines-terraform/issues/1181)) ([cfda9aa](https://github.com/sethbacon/azure-pipelines-terraform/commit/cfda9aa1c20f53ff3ec6f4a322ffae846e05b5fc)), closes [#1178](https://github.com/sethbacon/azure-pipelines-terraform/issues/1178) [#1179](https://github.com/sethbacon/azure-pipelines-terraform/issues/1179)
* **v5:** honour backendServiceArm when backend and provider are the same cloud ([#1182](https://github.com/sethbacon/azure-pipelines-terraform/issues/1182)) ([d4b4e9f](https://github.com/sethbacon/azure-pipelines-terraform/commit/d4b4e9fded5ca2d278fd8597bd24f3d87de17088)), closes [#1180](https://github.com/sethbacon/azure-pipelines-terraform/issues/1180)

## [1.16.2](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.16.1...v1.16.2) (2026-09-11)


### Bug Fixes

* **gates:** adopt the union egress gate, the strongest of the three copies ([#1173](https://github.com/sethbacon/azure-pipelines-terraform/issues/1173)) ([d7e97b8](https://github.com/sethbacon/azure-pipelines-terraform/commit/d7e97b8602f10783c7c775e0814f82bc0f7c09f7))


### Documentation

* make CLAUDE.md's composite-action paragraph true ([#1169](https://github.com/sethbacon/azure-pipelines-terraform/issues/1169)) ([2d1c8f4](https://github.com/sethbacon/azure-pipelines-terraform/commit/2d1c8f40b031b3e4828166503d44cfdc74ecb40f))
* **tests:** the resolver header counts five class gates, not four ([#1175](https://github.com/sethbacon/azure-pipelines-terraform/issues/1175)) ([eccff13](https://github.com/sethbacon/azure-pipelines-terraform/commit/eccff13b970f8188f02759d8df3077fb4fdc70b9))

## [1.16.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.16.0...v1.16.1) (2026-09-09)


### Bug Fixes

* honour skipTlsVerify and rejectUnauthorized only against a provably private destination ([#1149](https://github.com/sethbacon/azure-pipelines-terraform/issues/1149)) ([01f33bb](https://github.com/sethbacon/azure-pipelines-terraform/commit/01f33bb8734094cfcf6a659888a7ce75246680b1))
* install and hash cosign rather than trusting whatever the agent's PATH resolves ([#1150](https://github.com/sethbacon/azure-pipelines-terraform/issues/1150)) ([357e4b5](https://github.com/sethbacon/azure-pipelines-terraform/commit/357e4b5be3253a59f5ba79551e50e1297103bc19))


### Dependencies

* bump the js-yaml override to the patched 4.3.2 ([#1156](https://github.com/sethbacon/azure-pipelines-terraform/issues/1156)) ([583282d](https://github.com/sethbacon/azure-pipelines-terraform/commit/583282d5fb9a3ae2ccb5f409f7d17b6a53af52ae))

## [1.16.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.15.4...v1.16.0) (2026-09-08)


### Features

* gcpProjectId sets GOOGLE_PROJECT under GCP WIF the way the service-connection scheme does (WIP, [#1107](https://github.com/sethbacon/azure-pipelines-terraform/issues/1107) finding 4) ([#1146](https://github.com/sethbacon/azure-pipelines-terraform/issues/1146)) ([d249ab4](https://github.com/sethbacon/azure-pipelines-terraform/commit/d249ab4e9a9163953d052889cc43491fa5cae1a1))


### Bug Fixes

* clear azurerm's *_FILE_PATH credential selectors and the API-key TF_VAR_* leftovers on the OCI WIF branch (WIP, [#1107](https://github.com/sethbacon/azure-pipelines-terraform/issues/1107) findings 1 and 3) ([#1144](https://github.com/sethbacon/azure-pipelines-terraform/issues/1144)) ([c2fbfa8](https://github.com/sethbacon/azure-pipelines-terraform/commit/c2fbfa896651d74c742bac1b708c0529fa2bfba2))
* fail the proxy-parity gate when a version floor falls behind the fleet ([#1140](https://github.com/sethbacon/azure-pipelines-terraform/issues/1140)) ([650e34b](https://github.com/sethbacon/azure-pipelines-terraform/commit/650e34bbc000a687ab62044307cd102939d57944))
* pin certificate verification on the ServiceNow transport ([#1143](https://github.com/sethbacon/azure-pipelines-terraform/issues/1143)) ([89bac94](https://github.com/sethbacon/azure-pipelines-terraform/commit/89bac9463b6c042c811bec1bd1f91ab88c1d896d))
* read every credential-capable input through the package silent readers ([#1147](https://github.com/sethbacon/azure-pipelines-terraform/issues/1147)) ([feed5a6](https://github.com/sethbacon/azure-pipelines-terraform/commit/feed5a6cb5f2a69b430e41744a1ec812a22a8870))
* refuse SVG image attachments in PublishKbArticle (WIP, azure-pipelines-terraform[#1106](https://github.com/sethbacon/azure-pipelines-terraform/issues/1106) finding 1) ([#1141](https://github.com/sethbacon/azure-pipelines-terraform/issues/1141)) ([3001803](https://github.com/sethbacon/azure-pipelines-terraform/commit/3001803c6b3cebb9290667946e6b1345cdb525ca))
* reject overlay CSS in a published document's head and namespace author-supplied id/name (WIP, [#1106](https://github.com/sethbacon/azure-pipelines-terraform/issues/1106) findings 2 and 3) ([#1142](https://github.com/sethbacon/azure-pipelines-terraform/issues/1142)) ([71d4f8d](https://github.com/sethbacon/azure-pipelines-terraform/commit/71d4f8daccd6151191c4ea34585c1c2c8aa99563))
* validate ociWifClientId before minting the OIDC assertion (WIP, [#1107](https://github.com/sethbacon/azure-pipelines-terraform/issues/1107) finding 2) ([#1145](https://github.com/sethbacon/azure-pipelines-terraform/issues/1145)) ([ec68a04](https://github.com/sethbacon/azure-pipelines-terraform/commit/ec68a04bbb78a61334ae5f168788066f797da71b))

## [1.15.4](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.15.3...v1.15.4) (2026-09-07)


### Bug Fixes

* add uncaughtException/unhandledRejection guards to 7 tasks missing them ([#1124](https://github.com/sethbacon/azure-pipelines-terraform/issues/1124)) ([2e32aaa](https://github.com/sethbacon/azure-pipelines-terraform/commit/2e32aaa71d9895232e4a8c365f8cb9dc65008be5))
* correct undici's attribution, add a gate that would have caught it ([#1128](https://github.com/sethbacon/azure-pipelines-terraform/issues/1128)) ([1c4e9bb](https://github.com/sethbacon/azure-pipelines-terraform/commit/1c4e9bb3288db9a49267d993a1a821f4a59afbf2))
* delegate isAllowedOidcRequestHost to pipeline-task-ado instead of a local copy ([#1130](https://github.com/sethbacon/azure-pipelines-terraform/issues/1130)) ([67969b6](https://github.com/sethbacon/azure-pipelines-terraform/commit/67969b6cbca045f79b6139cac83908550b4e5d8c))
* fold every OPA result entry's error, not just entry[0] ([#1122](https://github.com/sethbacon/azure-pipelines-terraform/issues/1122)) ([d2ba28a](https://github.com/sethbacon/azure-pipelines-terraform/commit/d2ba28a0d3ddb644241bc5fd95bf5b381dee9af2))
* guard every operator-supplied URL base with the shared assertPlainUrlBase ([#1135](https://github.com/sethbacon/azure-pipelines-terraform/issues/1135)) ([45b2c5d](https://github.com/sethbacon/azure-pipelines-terraform/commit/45b2c5d644aebf74696a8c91c7d4a4e70f8756c6))
* **installers:** make verification controls fail closed across all three installers ([#1117](https://github.com/sethbacon/azure-pipelines-terraform/issues/1117)) ([7eada13](https://github.com/sethbacon/azure-pipelines-terraform/commit/7eada13b7f8b0e499e5bc6af5004948eba2c88e5))
* reject a registryUrl/hcpAddress carrying a query, fragment, or userinfo ([#1123](https://github.com/sethbacon/azure-pipelines-terraform/issues/1123)) ([18b57d0](https://github.com/sethbacon/azure-pipelines-terraform/commit/18b57d01597b2ac2508fe8e727f96a7825d14aac))
* **security:** close secret-reaches-unmasked-surface class ([#1138](https://github.com/sethbacon/azure-pipelines-terraform/issues/1138)) ([dad48d4](https://github.com/sethbacon/azure-pipelines-terraform/commit/dad48d45ff516aa7cfe55fe4222215720e95efdf))
* surface non-ENOENT KB-json scan failures, name the sys_id on a mid-loop abort ([#1126](https://github.com/sethbacon/azure-pipelines-terraform/issues/1126)) ([b162e84](https://github.com/sethbacon/azure-pipelines-terraform/commit/b162e84158e8278c888200624dee53c8c4e206a8))


### Dependencies

* pin @4cloudguru/pipeline-task-ado ^0.9.0 in every consuming task ([#1134](https://github.com/sethbacon/azure-pipelines-terraform/issues/1134)) ([e4fb26b](https://github.com/sethbacon/azure-pipelines-terraform/commit/e4fb26bccedd7284d6a9d8180f9318032f2807cc))
* pin @4cloudguru/pipeline-task-core ^0.9.0 in PublishKbArticleV1 ([#1137](https://github.com/sethbacon/azure-pipelines-terraform/issues/1137)) ([7b530ac](https://github.com/sethbacon/azure-pipelines-terraform/commit/7b530acffd9679616c4edb57bcb839b937a7bffe))


### Documentation

* mark the two deprecated ServiceNow tasks, fix an orphaned overview.md bullet ([#1125](https://github.com/sethbacon/azure-pipelines-terraform/issues/1125)) ([1ed209c](https://github.com/sethbacon/azure-pipelines-terraform/commit/1ed209c5329bf814f5ea4f74e1d4558ba3c9e4b0))
* record why DriftReport's writeSarif operator path is uncontained ([#1131](https://github.com/sethbacon/azure-pipelines-terraform/issues/1131)) ([529e45a](https://github.com/sethbacon/azure-pipelines-terraform/commit/529e45ae90804b3740111d4b9d662a17aaef9247))
* record why writeSarif's operator path is uncontained ([#1121](https://github.com/sethbacon/azure-pipelines-terraform/issues/1121)) ([b10418c](https://github.com/sethbacon/azure-pipelines-terraform/commit/b10418c3790d8451367f60aaa5e754b5d9cfefdb))

## [1.15.3](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.15.2...v1.15.3) (2026-09-04)


### Bug Fixes

* centralize the Marketplace publish and the pre-publish cosign gate ([#1101](https://github.com/sethbacon/azure-pipelines-terraform/issues/1101)) ([2b56bde](https://github.com/sethbacon/azure-pipelines-terraform/commit/2b56bde070a15184d1e6eade7c42cd7bf648a163))
* stop tfx's routine preamble from masking a real publish failure ([#1099](https://github.com/sethbacon/azure-pipelines-terraform/issues/1099)) ([8e3d2ab](https://github.com/sethbacon/azure-pipelines-terraform/commit/8e3d2abc3f6e7d1e3a3cb30d7b59cc0b9fd0bc55))
* stop warnings that fire on every default run, verify registry signatures ([#1097](https://github.com/sethbacon/azure-pipelines-terraform/issues/1097)) ([89ace6e](https://github.com/sethbacon/azure-pipelines-terraform/commit/89ace6e19c9db145374a4ca2ca140917160bc94a))

## [1.15.2](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.15.1...v1.15.2) (2026-09-03)


### Bug Fixes

* **build:** align TerraformTaskV5's tests tsconfig target with its own ([#1095](https://github.com/sethbacon/azure-pipelines-terraform/issues/1095)) ([e3ba466](https://github.com/sethbacon/azure-pipelines-terraform/commit/e3ba4661f348ce93d9aa40422edb346f1923a7a9))
* **oci:** deliver the API-key credential through a config file, not TF_VAR_ alone ([#1090](https://github.com/sethbacon/azure-pipelines-terraform/issues/1090)) ([fee75d1](https://github.com/sethbacon/azure-pipelines-terraform/commit/fee75d1bddd363c7406c18cbf8a23a7e1f48a056))


### Documentation

* surface the ServiceNow task migration where people actually read ([#1093](https://github.com/sethbacon/azure-pipelines-terraform/issues/1093)) ([57c239f](https://github.com/sethbacon/azure-pipelines-terraform/commit/57c239fd1723e8fa6246604df09af4067e96c55a))


### Security

* adopt the superset egress gate and adjudicate the 14 ServiceNow sites ([#1092](https://github.com/sethbacon/azure-pipelines-terraform/issues/1092)) ([ff0eda9](https://github.com/sethbacon/azure-pipelines-terraform/commit/ff0eda9e1b7eae3a97b63fbab84f76729f41e0c5))

## [1.15.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.15.0...v1.15.1) (2026-09-03)


### Documentation

* **oci:** retire the last references to oci-token-exchange.ts ([50e3a79](https://github.com/sethbacon/azure-pipelines-terraform/commit/50e3a794741bd2cc758c2f613498c3c4ef095b4a))
* record that the base handler's remaining size is a decision ([#1084](https://github.com/sethbacon/azure-pipelines-terraform/issues/1084)) ([4dcb767](https://github.com/sethbacon/azure-pipelines-terraform/commit/4dcb767dd30db8eb46c31c6341274540b8d3d521))


### Refactor

* **oci:** consume the UPST exchange from the shared package ([#1076](https://github.com/sethbacon/azure-pipelines-terraform/issues/1076)) ([a53afeb](https://github.com/sethbacon/azure-pipelines-terraform/commit/a53afeb1f36fff0dce6e47ce7ecf38304126e8e1))

## [1.15.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.14.10...v1.15.0) (2026-09-01)


### Features

* **ci:** adopt the shared Dependabot CI-health check ([#1067](https://github.com/sethbacon/azure-pipelines-terraform/issues/1067)) ([239dc93](https://github.com/sethbacon/azure-pipelines-terraform/commit/239dc93e1ad90d19bc5ae6dad84ee1d62e26085a))


### Bug Fixes

* **security:** adopt readSecretEndpointDataParameter from pipeline-task-ado ([#1070](https://github.com/sethbacon/azure-pipelines-terraform/issues/1070)) ([bbefd7e](https://github.com/sethbacon/azure-pipelines-terraform/commit/bbefd7efd296bc7e8c14849335ea713f127508e0))
* **security:** close GCP backend-path credential gaps ([#1025](https://github.com/sethbacon/azure-pipelines-terraform/issues/1025)) ([#1055](https://github.com/sethbacon/azure-pipelines-terraform/issues/1055)) ([5083b18](https://github.com/sethbacon/azure-pipelines-terraform/commit/5083b185ee02e778ad97fc9602f280e0fb86dc30))
* **security:** delete stale package.json minimumAgentVersion, scrub an orphaned secure file on a late download, non-retryable HTTP pre-flight errors ([#1063](https://github.com/sethbacon/azure-pipelines-terraform/issues/1063)) ([89feb61](https://github.com/sethbacon/azure-pipelines-terraform/commit/89feb61ca40f57b4ae82d11f52c91939b4ba948f))
* **security:** don't trust a cache-hit's local integrity marker as an adversarial control ([#1056](https://github.com/sethbacon/azure-pipelines-terraform/issues/1056)) ([a4a109c](https://github.com/sethbacon/azure-pipelines-terraform/commit/a4a109c782e0de097a6368098777efc999e779c2))
* **security:** harden the TLS-skip guards for [#588](https://github.com/sethbacon/azure-pipelines-terraform/issues/588) (public-host denylist fails closed, drift-report gets an equivalent guard) ([#1060](https://github.com/sethbacon/azure-pipelines-terraform/issues/1060)) ([ba4ca26](https://github.com/sethbacon/azure-pipelines-terraform/commit/ba4ca265fc6b0c144ce8fb654a8f9e1c21594f48))
* **security:** make required mandatory on both signature verifiers, warn when requireGpgSignature is set for an agent it cannot apply to ([#1058](https://github.com/sethbacon/azure-pipelines-terraform/issues/1058)) ([aaf5749](https://github.com/sethbacon/azure-pipelines-terraform/commit/aaf5749c8496cfe9d713bc5c14d8eddc3637899b))
* **security:** prefer .ts over stale compiled .js under plain mocha, add Plan/Destroy coverage for HCP/Generic backends ([#1064](https://github.com/sethbacon/azure-pipelines-terraform/issues/1064)) ([4f8e355](https://github.com/sethbacon/azure-pipelines-terraform/commit/4f8e3551001df978e630150ebb3fb78e365ebd2f))
* **security:** scope path containment to content-supplied paths only ([#1053](https://github.com/sethbacon/azure-pipelines-terraform/issues/1053)) ([7e70b23](https://github.com/sethbacon/azure-pipelines-terraform/commit/7e70b23daf0d6bc9b2e411ca581057c8d2b32e4c))
* **security:** shape-validate the workflow_dispatch release tag input ([#1061](https://github.com/sethbacon/azure-pipelines-terraform/issues/1061)) ([bebe015](https://github.com/sethbacon/azure-pipelines-terraform/commit/bebe0151550dfdc1d887af51ede2fa895f64f4e1))
* **security:** tenancy-scope the OCI identity-domain host, disable ARM_USE_CLI explicitly, validate WIF config before minting an OIDC assertion ([#1057](https://github.com/sethbacon/azure-pipelines-terraform/issues/1057)) ([7a7416c](https://github.com/sethbacon/azure-pipelines-terraform/commit/7a7416c63a2046c5a30a96ada697930f47fc9375))
* **security:** warn when requireCosignVerification is on but cosignSha256 is unset ([#1027](https://github.com/sethbacon/azure-pipelines-terraform/issues/1027)) ([#1062](https://github.com/sethbacon/azure-pipelines-terraform/issues/1062)) ([87cabbf](https://github.com/sethbacon/azure-pipelines-terraform/commit/87cabbf15c5d484b1aff1cc41173f4feadb40edf))
* **security:** whole argv tokens for structured inputs, two-argument path.resolve, strip illegal XML control chars, validate module_locks shape ([#1059](https://github.com/sethbacon/azure-pipelines-terraform/issues/1059)) ([3e1a6cc](https://github.com/sethbacon/azure-pipelines-terraform/commit/3e1a6ccc69692fc8009a04199d4b19b1cf07f88a))


### Documentation

* **security:** third-party notices for shared packages, remove dead jsonPlanFilePath, migration-out notices on overview.md/servicenow-setup.md, fix stale CI job names ([#1065](https://github.com/sethbacon/azure-pipelines-terraform/issues/1065)) ([b6b635f](https://github.com/sethbacon/azure-pipelines-terraform/commit/b6b635f776d6e2607c15b0754211e66d101af242))


### Security

* block egress in guard, sbom-and-sign, and publish-marketplace ([#1028](https://github.com/sethbacon/azure-pipelines-terraform/issues/1028)) ([#1072](https://github.com/sethbacon/azure-pipelines-terraform/issues/1072)) ([11ab27b](https://github.com/sethbacon/azure-pipelines-terraform/commit/11ab27b81a9745168ed169f78f7b804e98423eca))
* verify main branch protection against CLAUDE.md in CI ([#1032](https://github.com/sethbacon/azure-pipelines-terraform/issues/1032)) ([#1071](https://github.com/sethbacon/azure-pipelines-terraform/issues/1071)) ([5d6e936](https://github.com/sethbacon/azure-pipelines-terraform/commit/5d6e936cb960e281ac22227ed3434b6b3c79f891))

## [1.14.10](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.14.9...v1.14.10) (2026-08-29)


### Bug Fixes

* **security:** close the residual symlink-containment sites, and clarify the installer egress message ([#1051](https://github.com/sethbacon/azure-pipelines-terraform/issues/1051)) ([1b3fd74](https://github.com/sethbacon/azure-pipelines-terraform/commit/1b3fd749a3ea67144372587650e9147799611e6d))

## [1.14.9](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.14.8...v1.14.9) (2026-08-28)


### Bug Fixes

* **gates:** bound the proxy-parity walk by ROOT, not by the script's own location ([#1048](https://github.com/sethbacon/azure-pipelines-terraform/issues/1048)) ([8d62bdb](https://github.com/sethbacon/azure-pipelines-terraform/commit/8d62bdb58830fe96534222d6a93fefbf8fc03229))
* **security:** restore the OIDC request endpoint [#1026](https://github.com/sethbacon/azure-pipelines-terraform/issues/1026) cleared out from under azurerm ([#1050](https://github.com/sethbacon/azure-pipelines-terraform/issues/1050)) ([b836767](https://github.com/sethbacon/azure-pipelines-terraform/commit/b836767c8aa71117344ed0a0f13fd166a1b9c3e6))
* symlink-aware path containment for moduleManifest ([#1047](https://github.com/sethbacon/azure-pipelines-terraform/issues/1047)) ([cbcf301](https://github.com/sethbacon/azure-pipelines-terraform/commit/cbcf301aa5cc742b4389f016465fcf50d68e7276))

## [1.14.8](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.14.7...v1.14.8) (2026-08-27)


### Bug Fixes

* **ci:** retire the operator-declared egress exemption and fix two scanner blind spots ([#1039](https://github.com/sethbacon/azure-pipelines-terraform/issues/1039)) ([d0b70ce](https://github.com/sethbacon/azure-pipelines-terraform/commit/d0b70cedecfbc28d31a7b86b5c08efc9df6df70f))
* **ci:** tell a broken OSV scanner from a clean one ([#1043](https://github.com/sethbacon/azure-pipelines-terraform/issues/1043)) ([1097617](https://github.com/sethbacon/azure-pipelines-terraform/commit/1097617f36ae2728fab27901e65406f276615c7b))
* **security:** deliver the OCI private key as a vaulted auth parameter ([#1040](https://github.com/sethbacon/azure-pipelines-terraform/issues/1040)) ([7f4c6f8](https://github.com/sethbacon/azure-pipelines-terraform/commit/7f4c6f8a1d8c7f0581cc942d967c84f44ce01698))
* **security:** disclose that Sentinel's registry download source has no signature anchor ([#1044](https://github.com/sethbacon/azure-pipelines-terraform/issues/1044)) ([09186be](https://github.com/sethbacon/azure-pipelines-terraform/commit/09186be816ed4a270f35a6b8c1fa0606e4f24c55))
* **security:** disclose that the registry download source has no signature anchor ([#1041](https://github.com/sethbacon/azure-pipelines-terraform/issues/1041)) ([ec281a4](https://github.com/sethbacon/azure-pipelines-terraform/commit/ec281a419f1a85ef15cb6dc6486973d4e405c201))
* **security:** egress-authorize operator-supplied registry and mirror URLs ([#1037](https://github.com/sethbacon/azure-pipelines-terraform/issues/1037)) ([f1ff034](https://github.com/sethbacon/azure-pipelines-terraform/commit/f1ff034a9ad1a492e9831a6bef8c200fa2473df1))
* **security:** neutralize ARM_USE_AKS_WORKLOAD_IDENTITY and ambient OIDC env ([#1026](https://github.com/sethbacon/azure-pipelines-terraform/issues/1026)) ([#1045](https://github.com/sethbacon/azure-pipelines-terraform/issues/1045)) ([f129b5e](https://github.com/sethbacon/azure-pipelines-terraform/commit/f129b5e016cabb8b1f99ab55e7d0f855565d2b37))

## [1.14.7](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.14.6...v1.14.7) (2026-08-25)


### Refactor

* take secure-temp from the shared package ([#1022](https://github.com/sethbacon/azure-pipelines-terraform/issues/1022)) ([db02fed](https://github.com/sethbacon/azure-pipelines-terraform/commit/db02fedb316435d75761f9ccf8887cdd2ba99fa2))
* **v5:** take environment-variables from the shared package ([#1017](https://github.com/sethbacon/azure-pipelines-terraform/issues/1017)) ([fdb1d4d](https://github.com/sethbacon/azure-pipelines-terraform/commit/fdb1d4dfbe752724309ef574a76b1f5ba26bd4d2))
* **v5:** take id-token-generator from the shared package ([#1019](https://github.com/sethbacon/azure-pipelines-terraform/issues/1019)) ([8b1edb2](https://github.com/sethbacon/azure-pipelines-terraform/commit/8b1edb233606ab790d6815f3a4f1a33ce66cdf6d))
* **v5:** take the proxy fetch options from the shared package ([#1023](https://github.com/sethbacon/azure-pipelines-terraform/issues/1023)) ([2cad3ce](https://github.com/sethbacon/azure-pipelines-terraform/commit/2cad3ce80b529e52404c4c11673a24916ca66318))

## [1.14.6](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.14.5...v1.14.6) (2026-08-25)


### Bug Fixes

* **ci:** adopt packer's check-minor-bumps, which detects runtime dependency changes ([#1012](https://github.com/sethbacon/azure-pipelines-terraform/issues/1012)) ([89e2baf](https://github.com/sethbacon/azure-pipelines-terraform/commit/89e2baf892530057cedc32fda539de50c8ed770c))
* **ci:** record zizmor findings as well as blocking on them ([#1010](https://github.com/sethbacon/azure-pipelines-terraform/issues/1010)) ([4c2c070](https://github.com/sethbacon/azure-pipelines-terraform/commit/4c2c070e93741eec51a73e3e36d8718055364f57))
* **ci:** resolve a delegated sink's origin before attributing it to a package ([#1013](https://github.com/sethbacon/azure-pipelines-terraform/issues/1013)) ([2766c35](https://github.com/sethbacon/azure-pipelines-terraform/commit/2766c357ac66d88dfa296dd51a6f7fcb77838c5d))


### Refactor

* **v5:** take pem-normalizer from the shared package ([#1016](https://github.com/sethbacon/azure-pipelines-terraform/issues/1016)) ([d2e53f9](https://github.com/sethbacon/azure-pipelines-terraform/commit/d2e53f9834c8772ac60db5aecc4e91d3545cac08))

## [1.14.5](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.14.4...v1.14.5) (2026-08-24)


### ⚠ BREAKING CHANGES

* ` spelling

### chore

* direct the next release to 1.14.5 ([#977](https://github.com/sethbacon/azure-pipelines-terraform/issues/977)) ([b8ef23d](https://github.com/sethbacon/azure-pipelines-terraform/commit/b8ef23dbe06538509748ba50253abb486eeedcef))


### ci

* count breaking-change declarations across the commits being squashed ([#974](https://github.com/sethbacon/azure-pipelines-terraform/issues/974)) ([abacdb5](https://github.com/sethbacon/azure-pipelines-terraform/commit/abacdb5b2193e93bb3a285f29b56bc81e96ab00d)), closes [#966](https://github.com/sethbacon/azure-pipelines-terraform/issues/966)


### Features

* **ci:** one documented-claims gate, with each section conditional on its inputs ([#993](https://github.com/sethbacon/azure-pipelines-terraform/issues/993)) ([8eb10ac](https://github.com/sethbacon/azure-pipelines-terraform/commit/8eb10ac8120e05a9315943528c438e2f234a5c8e))
* **ci:** one version gate for all three extensions, with the checks each was missing ([#986](https://github.com/sethbacon/azure-pipelines-terraform/issues/986)) ([0a86546](https://github.com/sethbacon/azure-pipelines-terraform/commit/0a865462b500ef042e8984f9151e0b269593bb4f))
* **ci:** take release-docs' task runner, the one that cannot pass over nothing ([#985](https://github.com/sethbacon/azure-pipelines-terraform/issues/985)) ([9359b46](https://github.com/sethbacon/azure-pipelines-terraform/commit/9359b4637c39623dfe58d2983c8c5a0b18bc5c9f))
* **ci:** take the shared workflow-security definition, and scan the whole repository ([#990](https://github.com/sethbacon/azure-pipelines-terraform/issues/990)) ([793d66f](https://github.com/sethbacon/azure-pipelines-terraform/commit/793d66faf81eb73235995ec50a419ceff0e1406e))
* **tasks:** warn on every run that Markdown2Html and PublishKbArticle are moving ([#995](https://github.com/sethbacon/azure-pipelines-terraform/issues/995)) ([47ebd13](https://github.com/sethbacon/azure-pipelines-terraform/commit/47ebd13a08c367b89299bb36602e2aaedf1cc387))


### Bug Fixes

* **ci:** refuse to run signature-replay when Dependabot edited the workflow ([#967](https://github.com/sethbacon/azure-pipelines-terraform/issues/967)) ([c8e5b70](https://github.com/sethbacon/azure-pipelines-terraform/commit/c8e5b700c1e1d0f303cd75f681474ce5c26c666e))
* **ci:** reject a provenance marker declared twice ([#989](https://github.com/sethbacon/azure-pipelines-terraform/issues/989)) ([0d3bad8](https://github.com/sethbacon/azure-pipelines-terraform/commit/0d3bad82d356add15fbbc03ab4c83b379bffeef0))
* **ci:** stop a self-test filename counting as an unguarded publish ([#983](https://github.com/sethbacon/azure-pipelines-terraform/issues/983)) ([8829c42](https://github.com/sethbacon/azure-pipelines-terraform/commit/8829c42715302670ccedc8bdc36d9a7a9624bfd8))
* **gates:** report how many source files were read, not just what was found ([#1005](https://github.com/sethbacon/azure-pipelines-terraform/issues/1005)) ([e1735ee](https://github.com/sethbacon/azure-pipelines-terraform/commit/e1735ee3a602d278b89d4253ea1e7563c0184173))
* **installers:** share the artifact-hashing primitives the three installers copied ([#997](https://github.com/sethbacon/azure-pipelines-terraform/issues/997)) ([e8cf826](https://github.com/sethbacon/azure-pipelines-terraform/commit/e8cf826142006b6e14add80518f821283c35e4d6))
* **release:** a slow validation is not a failed publish ([#968](https://github.com/sethbacon/azure-pipelines-terraform/issues/968)) ([aaa36bd](https://github.com/sethbacon/azure-pipelines-terraform/commit/aaa36bdcbc48b84cb446db3e5e39b80ddf2e53b4))
* teach check-artifact-trust.js to resolve names across a same-directory import ([#1003](https://github.com/sethbacon/azure-pipelines-terraform/issues/1003)) ([68d2f57](https://github.com/sethbacon/azure-pipelines-terraform/commit/68d2f574e94be5f809734adbaa722bafcc627b31))


### Documentation

* give the migrating tasks a cutover rule instead of "not set" ([#999](https://github.com/sethbacon/azure-pipelines-terraform/issues/999)) ([8e9ca05](https://github.com/sethbacon/azure-pipelines-terraform/commit/8e9ca05d0fc885cc393cd0d8532fa02e63c019be))
* mark the federated-credential subject as this repo's, not a template ([#1004](https://github.com/sethbacon/azure-pipelines-terraform/issues/1004)) ([a4eb3f9](https://github.com/sethbacon/azure-pipelines-terraform/commit/a4eb3f9423cdb24a551aec2f7d9313f0eafdc079))
* **security:** record the shared-workflow trust relationship, and fix what it invalidated ([#980](https://github.com/sethbacon/azure-pipelines-terraform/issues/980)) ([7aa261f](https://github.com/sethbacon/azure-pipelines-terraform/commit/7aa261f6c183694fec0e99aebbbe7adc24d6fe1e))
* **wif:** correct the audience the AWS/GCP/OCI guides tell operators to trust ([#970](https://github.com/sethbacon/azure-pipelines-terraform/issues/970)) ([3863e4b](https://github.com/sethbacon/azure-pipelines-terraform/commit/3863e4b4152ef2a4d2c3f2ad19e66a093dd4977e)), closes [#965](https://github.com/sethbacon/azure-pipelines-terraform/issues/965)


### Refactor

* **ci:** make the publish script one file again, not three headers ([#988](https://github.com/sethbacon/azure-pipelines-terraform/issues/988)) ([4870858](https://github.com/sethbacon/azure-pipelines-terraform/commit/48708581482090557dc4676555e0ee19dcf75920))
* **ci:** share the shared-module gate's logic, keep its lists local ([#987](https://github.com/sethbacon/azure-pipelines-terraform/issues/987)) ([a92fffa](https://github.com/sethbacon/azure-pipelines-terraform/commit/a92fffa7a362755f8c9a83293c0388913564384b))
* **ci:** take release-docs' task-dirs, the one every other gate sits on ([#984](https://github.com/sethbacon/azure-pipelines-terraform/issues/984)) ([1a97bd1](https://github.com/sethbacon/azure-pipelines-terraform/commit/1a97bd1b79eb4162ec54d2d67e53b5fd44201dd0))

## [1.14.4](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.14.3...v1.14.4) (2026-08-19)


### Bug Fixes

* let TerraformProviderMirror actually exclude a provider from the network mirror ([#962](https://github.com/sethbacon/azure-pipelines-terraform/issues/962)) ([f13f6c8](https://github.com/sethbacon/azure-pipelines-terraform/commit/f13f6c8f0ca5a98d186194694afe1edce74c0c93)), closes [#960](https://github.com/sethbacon/azure-pipelines-terraform/issues/960)


### Documentation

* flag the retiring Azure DevOps WIF issuer in the AWS/GCP/OCI setup guides ([#963](https://github.com/sethbacon/azure-pipelines-terraform/issues/963)) ([6bf077e](https://github.com/sethbacon/azure-pipelines-terraform/commit/6bf077e8ddc4c4cb3ac457d30907a6f3218d9dfd))


### Refactor

* consume the second HTTPS family from pipeline-task-core ([#957](https://github.com/sethbacon/azure-pipelines-terraform/issues/957)) ([0048c69](https://github.com/sethbacon/azure-pipelines-terraform/commit/0048c69c1ceeb6dff6a9088b3a138a9c8a89c52d))

## [1.14.3](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.14.2...v1.14.3) (2026-08-16)


### Bug Fixes

* forward the drift contract's completeness markers ([#953](https://github.com/sethbacon/azure-pipelines-terraform/issues/953)) ([f136b91](https://github.com/sethbacon/azure-pipelines-terraform/commit/f136b91be69e21e137c264d7c08b1be22c22459f)), closes [#950](https://github.com/sethbacon/azure-pipelines-terraform/issues/950)
* pin pipeline-task-ado 0.3.0 and gate the transitive core version ([#956](https://github.com/sethbacon/azure-pipelines-terraform/issues/956)) ([1e91b2f](https://github.com/sethbacon/azure-pipelines-terraform/commit/1e91b2f7d9a8d298f02e11bac480fabd8cd7ff73))


### Refactor

* consume the ADO HTTP client from pipeline-task-ado ([#955](https://github.com/sethbacon/azure-pipelines-terraform/issues/955)) ([a9661a4](https://github.com/sethbacon/azure-pipelines-terraform/commit/a9661a416907fe76c50a4ab91b416320d0a4530d))
* consume the GPG verification from pipeline-task-core ([#951](https://github.com/sethbacon/azure-pipelines-terraform/issues/951)) ([66a2955](https://github.com/sethbacon/azure-pipelines-terraform/commit/66a2955b12bfabebbec329266a28b093f2ba9025))

## [1.14.2](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.14.1...v1.14.2) (2026-08-14)


### Bug Fixes

* **ci:** spend the replay credential on the one private checkout only ([#932](https://github.com/sethbacon/azure-pipelines-terraform/issues/932)) ([170097f](https://github.com/sethbacon/azure-pipelines-terraform/commit/170097fe0b033ae9034e731e91ad6c1068040a72))
* explain a withheld registry sha256 instead of failing opaquely ([#941](https://github.com/sethbacon/azure-pipelines-terraform/issues/941)) ([d3e11e4](https://github.com/sethbacon/azure-pipelines-terraform/commit/d3e11e4b0cbe88f058f8caf301c470d9ba3c7b75))


### Dependencies

* bump pipeline-task-core to ^0.5.0 ([#948](https://github.com/sethbacon/azure-pipelines-terraform/issues/948)) ([d3e2cb1](https://github.com/sethbacon/azure-pipelines-terraform/commit/d3e2cb15c952d12ce73163fd5a0a3e10964c7390))


### Refactor

* consume retryAsync from pipeline-task-core, deleting 8 copies ([#940](https://github.com/sethbacon/azure-pipelines-terraform/issues/940)) ([a133204](https://github.com/sethbacon/azure-pipelines-terraform/commit/a13320425d6fbb3da6b7ded62a8b8817970f1aae))
* consume the egress and path-segment guards from pipeline-task-core ([#942](https://github.com/sethbacon/azure-pipelines-terraform/issues/942)) ([2a26ec1](https://github.com/sethbacon/azure-pipelines-terraform/commit/2a26ec19f420e381fd160078b1f11a98ac7bac69))
* consume the HTTP client from pipeline-task-core ([#949](https://github.com/sethbacon/azure-pipelines-terraform/issues/949)) ([1b31707](https://github.com/sethbacon/azure-pipelines-terraform/commit/1b317074cde47975eeacb9cce7a429903a390134))
* consume the URL redaction guards from pipeline-task-core ([#944](https://github.com/sethbacon/azure-pipelines-terraform/issues/944)) ([0272505](https://github.com/sethbacon/azure-pipelines-terraform/commit/02725051c2f64498c54204f8e8a64967e302fe5d))
* consume the verification guards from pipeline-task-core ([#943](https://github.com/sethbacon/azure-pipelines-terraform/issues/943)) ([8910f92](https://github.com/sethbacon/azure-pipelines-terraform/commit/8910f92a2e42a5d766b098536caf42e29e7fb632))
* dedupe the truncateBody helper and single-source shared modules ([#934](https://github.com/sethbacon/azure-pipelines-terraform/issues/934)) ([f22eca5](https://github.com/sethbacon/azure-pipelines-terraform/commit/f22eca588d5407fc63b5cc5abf8565e6902721ad)), closes [#300](https://github.com/sethbacon/azure-pipelines-terraform/issues/300)


### Security

* consume the published drift contract and its masking fix ([#936](https://github.com/sethbacon/azure-pipelines-terraform/issues/936)) ([655c381](https://github.com/sethbacon/azure-pipelines-terraform/commit/655c3816f0d054152f10cf5ae1810ee523f5a005))

## [1.14.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.14.0...v1.14.1) (2026-08-10)


### Security

* **v5:** dispatch commands through a Map, not a prototype-reachable literal ([#930](https://github.com/sethbacon/azure-pipelines-terraform/issues/930)) ([53aff81](https://github.com/sethbacon/azure-pipelines-terraform/commit/53aff8120554517ca03b97434452e0a36efc3e0d))

## [1.14.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.13.0...v1.14.0) (2026-08-10)


### Features

* follow HashiCorp's automation guidance for every terraform invocation ([#921](https://github.com/sethbacon/azure-pipelines-terraform/issues/921)) ([caf3592](https://github.com/sethbacon/azure-pipelines-terraform/commit/caf359299bc3b33de226b732628ee2d59021bfb1)), closes [#896](https://github.com/sethbacon/azure-pipelines-terraform/issues/896)


### Bug Fixes

* clear the high advisories blocking every PR's npm audit gate ([#902](https://github.com/sethbacon/azure-pipelines-terraform/issues/902)) ([0a37eac](https://github.com/sethbacon/azure-pipelines-terraform/commit/0a37eac36920180ca1d17a280794370d8f5702d7))
* honour directExcludePatterns when directIncludePatterns is also set ([#918](https://github.com/sethbacon/azure-pipelines-terraform/issues/918)) ([ca0fba0](https://github.com/sethbacon/azure-pipelines-terraform/commit/ca0fba074d58f93512d9ea4c94f3774bf85e9698)), closes [#872](https://github.com/sethbacon/azure-pipelines-terraform/issues/872)
* make the per-run AWS session name actually execute, and align docs ([#907](https://github.com/sethbacon/azure-pipelines-terraform/issues/907)) ([098d0c1](https://github.com/sethbacon/azure-pipelines-terraform/commit/098d0c152c3b27f8dc2486be951b4b028db5fa10))
* parse commandOptions the way ToolRunner actually parses it ([#919](https://github.com/sethbacon/azure-pipelines-terraform/issues/919)) ([fa630f7](https://github.com/sethbacon/azure-pipelines-terraform/commit/fa630f74c4e8eff62bde0470c2e535286607d601)), closes [#875](https://github.com/sethbacon/azure-pipelines-terraform/issues/875)
* publish outputs before failing, and validate response-derived values ([#908](https://github.com/sethbacon/azure-pipelines-terraform/issues/908)) ([cf44558](https://github.com/sethbacon/azure-pipelines-terraform/commit/cf44558c86da554a7f90026f49231659477791bc))


### Documentation

* correct five statements the code contradicts ([#913](https://github.com/sethbacon/azure-pipelines-terraform/issues/913)) ([bfc8ba4](https://github.com/sethbacon/azure-pipelines-terraform/commit/bfc8ba4087bf17a3be30df1d8f719790f91bdbbd)), closes [#899](https://github.com/sethbacon/azure-pipelines-terraform/issues/899) [#895](https://github.com/sethbacon/azure-pipelines-terraform/issues/895) [#894](https://github.com/sethbacon/azure-pipelines-terraform/issues/894) [#893](https://github.com/sethbacon/azure-pipelines-terraform/issues/893) [#885](https://github.com/sethbacon/azure-pipelines-terraform/issues/885)


### Refactor

* extract TempFileManager from BaseTerraformCommandHandler ([#878](https://github.com/sethbacon/azure-pipelines-terraform/issues/878) PR 1) ([#922](https://github.com/sethbacon/azure-pipelines-terraform/issues/922)) ([108481e](https://github.com/sethbacon/azure-pipelines-terraform/commit/108481e67723565a5adde0c740a0aa22df304f92))
* **v5:** move argv construction out of the god class ([#878](https://github.com/sethbacon/azure-pipelines-terraform/issues/878), 2/4) ([#925](https://github.com/sethbacon/azure-pipelines-terraform/issues/925)) ([1a8aad8](https://github.com/sethbacon/azure-pipelines-terraform/commit/1a8aad852ba32ad2daf3e77f4a25f765a51b5bf9))
* **v5:** move command execution out of the god class ([#878](https://github.com/sethbacon/azure-pipelines-terraform/issues/878), 3/4) ([#926](https://github.com/sethbacon/azure-pipelines-terraform/issues/926)) ([19480f3](https://github.com/sethbacon/azure-pipelines-terraform/commit/19480f3645b1cae18787a75203ecbbba8443f18a))
* **v5:** move results publishing out of the god class ([#878](https://github.com/sethbacon/azure-pipelines-terraform/issues/878), 4/4) ([#927](https://github.com/sethbacon/azure-pipelines-terraform/issues/927)) ([444e908](https://github.com/sethbacon/azure-pipelines-terraform/commit/444e908ba02ed414c93a7338c0df1b570d7aeb32))


### Security

* authorize egress by resolved address, on every hop ([#901](https://github.com/sethbacon/azure-pipelines-terraform/issues/901)) ([31683a3](https://github.com/sethbacon/azure-pipelines-terraform/commit/31683a3304c2b3948a87ebba8a30e33a58019386))
* bound wildcard host pins to one label and gate the controls that decide ([#905](https://github.com/sethbacon/azure-pipelines-terraform/issues/905)) ([8f09c09](https://github.com/sethbacon/azure-pipelines-terraform/commit/8f09c09b48ae8115c8da0950d7ec891951933062)), closes [#888](https://github.com/sethbacon/azure-pipelines-terraform/issues/888) [#880](https://github.com/sethbacon/azure-pipelines-terraform/issues/880)
* declare every credential input a secret, and register every masked value ([#920](https://github.com/sethbacon/azure-pipelines-terraform/issues/920)) ([f67c849](https://github.com/sethbacon/azure-pipelines-terraform/commit/f67c8494948d17420dadcb3f7bf9bae65619a252))
* discard unverified artifacts and validate cache records ([#909](https://github.com/sethbacon/azure-pipelines-terraform/issues/909)) ([491e520](https://github.com/sethbacon/azure-pipelines-terraform/commit/491e5203caf334876e9199a69f0f54812376046e))
* fail closed on absent or malformed provider credentials ([#903](https://github.com/sethbacon/azure-pipelines-terraform/issues/903)) ([de94720](https://github.com/sethbacon/azure-pipelines-terraform/commit/de94720ec51915492ff8f214460ed7baa82f460f))
* look up attacker-influenceable keys without inheriting from Object ([#914](https://github.com/sethbacon/azure-pipelines-terraform/issues/914)) ([7f24c78](https://github.com/sethbacon/azure-pipelines-terraform/commit/7f24c78f21997b24bb8fc090f74d1518ad0fe2dc)), closes [#884](https://github.com/sethbacon/azure-pipelines-terraform/issues/884) [#897](https://github.com/sethbacon/azure-pipelines-terraform/issues/897)
* neutralize and account for every captured-output sink ([#911](https://github.com/sethbacon/azure-pipelines-terraform/issues/911)) ([9ce5289](https://github.com/sethbacon/azure-pipelines-terraform/commit/9ce5289aa0e1fd1ace8d788d993a7f92f45f1066)), closes [#869](https://github.com/sethbacon/azure-pipelines-terraform/issues/869) [#868](https://github.com/sethbacon/azure-pipelines-terraform/issues/868)
* register credentials with setSecret before they can be logged ([#900](https://github.com/sethbacon/azure-pipelines-terraform/issues/900)) ([11a3e60](https://github.com/sethbacon/azure-pipelines-terraform/commit/11a3e600140c7b5de7fac96cfb43e343111ebc0d))
* retry the requests that actually fail, safely ([#910](https://github.com/sethbacon/azure-pipelines-terraform/issues/910)) ([639dc4e](https://github.com/sethbacon/azure-pipelines-terraform/commit/639dc4e63aaf68b3a116624151fb012b7cb62b72)), closes [#879](https://github.com/sethbacon/azure-pipelines-terraform/issues/879) [#891](https://github.com/sethbacon/azure-pipelines-terraform/issues/891)
* stop a meta-refresh from navigating a published article off-site ([#912](https://github.com/sethbacon/azure-pipelines-terraform/issues/912)) ([b8290ce](https://github.com/sethbacon/azure-pipelines-terraform/commit/b8290ce960a1a1ae55018b4b5a6f3c15bd0ebbc7)), closes [#889](https://github.com/sethbacon/azure-pipelines-terraform/issues/889)
* write and clean up every plan-derived temp file the hardened way ([#916](https://github.com/sethbacon/azure-pipelines-terraform/issues/916)) ([7e866da](https://github.com/sethbacon/azure-pipelines-terraform/commit/7e866da90c930ccdc3a2e92106f2e5fa0495085b))

## [1.13.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.12.2...v1.13.0) (2026-08-06)


### Features

* **tab:** use Terraform's vocabulary and surface plan imports ([#866](https://github.com/sethbacon/azure-pipelines-terraform/issues/866)) ([d35293d](https://github.com/sethbacon/azure-pipelines-terraform/commit/d35293d7a93d6202eac3e1f49a484498ec53dabf))


### Security

* bump postcss to 8.5.23 in Markdown2Html ([#863](https://github.com/sethbacon/azure-pipelines-terraform/issues/863)) ([2891513](https://github.com/sethbacon/azure-pipelines-terraform/commit/2891513abc1c0d0b9a546dc3125a6e4d7c68f985))
* patch brace-expansion, undici, fast-uri, ip-address (38 alerts) ([#860](https://github.com/sethbacon/azure-pipelines-terraform/issues/860)) ([d8f7b00](https://github.com/sethbacon/azure-pipelines-terraform/commit/d8f7b008a72b283963fdcb4e2ab08a447b5bd652))

## [1.12.2](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.12.1...v1.12.2) (2026-07-28)


### Bug Fixes

* **release:** bump rimraf to ^6 so build:release works with brace-expansion 5.x ([#850](https://github.com/sethbacon/azure-pipelines-terraform/issues/850)) ([b322e19](https://github.com/sethbacon/azure-pipelines-terraform/commit/b322e1944860bc1894e281225534d4b77759c7f2))

## [1.12.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.12.0...v1.12.1) (2026-07-27)


### Bug Fixes

* allowlist-sanitize KB HTML (raw htmlFile re-serialization + rel=noopener) ([#846](https://github.com/sethbacon/azure-pipelines-terraform/issues/846)) ([b3f0766](https://github.com/sethbacon/azure-pipelines-terraform/commit/b3f0766c5916a799ea0b8b42b500e4a10390f2b1)), closes [#820](https://github.com/sethbacon/azure-pipelines-terraform/issues/820) [#835](https://github.com/sethbacon/azure-pipelines-terraform/issues/835)
* cancellation cleanup, SIGKILL timeouts, and OPA failMode allowlist ([#845](https://github.com/sethbacon/azure-pipelines-terraform/issues/845)) ([e71b212](https://github.com/sethbacon/azure-pipelines-terraform/commit/e71b2124e8ada58b16d14c32ba6d8369e2699d01)), closes [#775](https://github.com/sethbacon/azure-pipelines-terraform/issues/775) [#825](https://github.com/sethbacon/azure-pipelines-terraform/issues/825) [#827](https://github.com/sethbacon/azure-pipelines-terraform/issues/827)
* force diff ^8.0.3 override to clear jsdiff DoS advisory; document OSV residuals ([#849](https://github.com/sethbacon/azure-pipelines-terraform/issues/849)) ([b2770ba](https://github.com/sethbacon/azure-pipelines-terraform/commit/b2770ba2169710ae18a147d0f6c54eeda382232f)), closes [#842](https://github.com/sethbacon/azure-pipelines-terraform/issues/842)
* installer per-redirect-hop DNS SSRF guard + checksum anchoring ([#769](https://github.com/sethbacon/azure-pipelines-terraform/issues/769), [#834](https://github.com/sethbacon/azure-pipelines-terraform/issues/834)) ([#837](https://github.com/sethbacon/azure-pipelines-terraform/issues/837)) ([4a8d563](https://github.com/sethbacon/azure-pipelines-terraform/commit/4a8d5636149aa6804bfd042d98b4097f15a39aec))
* recommend Workload Identity Federation in AWS/GCP auth help text; document task.json convention ([#848](https://github.com/sethbacon/azure-pipelines-terraform/issues/848)) ([92780f8](https://github.com/sethbacon/azure-pipelines-terraform/commit/92780f8216769340c96b9baa9254361e94247255)), closes [#833](https://github.com/sethbacon/azure-pipelines-terraform/issues/833) [#836](https://github.com/sethbacon/azure-pipelines-terraform/issues/836)
* **TaskV5:** wall-clock timeouts, base-handler de-duplication, fmt/test error clarity ([#841](https://github.com/sethbacon/azure-pipelines-terraform/issues/841)) ([a1a1d3f](https://github.com/sethbacon/azure-pipelines-terraform/commit/a1a1d3fe8857384fba530cf9bb77059d8cce4702)), closes [#821](https://github.com/sethbacon/azure-pipelines-terraform/issues/821) [#822](https://github.com/sethbacon/azure-pipelines-terraform/issues/822) [#826](https://github.com/sethbacon/azure-pipelines-terraform/issues/826)


### Documentation

* correct DevLabs table, CLAUDE.md file map, static-cred least-privilege, ARM_OIDC residual ([#847](https://github.com/sethbacon/azure-pipelines-terraform/issues/847)) ([1609a6f](https://github.com/sethbacon/azure-pipelines-terraform/commit/1609a6fca1374c8c904c681046b97a82ac20c557)), closes [#829](https://github.com/sethbacon/azure-pipelines-terraform/issues/829) [#830](https://github.com/sethbacon/azure-pipelines-terraform/issues/830) [#831](https://github.com/sethbacon/azure-pipelines-terraform/issues/831) [#832](https://github.com/sethbacon/azure-pipelines-terraform/issues/832)

## [1.12.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.11.1...v1.12.0) (2026-07-23)


### Features

* **TaskV5:** dynamic AzureRM resource pickers + AWS/OCI region pickLists ([#818](https://github.com/sethbacon/azure-pipelines-terraform/issues/818)) ([aae33c8](https://github.com/sethbacon/azure-pipelines-terraform/commit/aae33c87ffb8e0581f241c860def10f9a9d4f329)), closes [#796](https://github.com/sethbacon/azure-pipelines-terraform/issues/796)


### Bug Fixes

* audit-2026-07-22 remediation - installer resolve/verify hardening: registry response shape guard + opt-in fail-closed re-verification ([#790](https://github.com/sethbacon/azure-pipelines-terraform/issues/790), [#778](https://github.com/sethbacon/azure-pipelines-terraform/issues/778)) ([#807](https://github.com/sethbacon/azure-pipelines-terraform/issues/807)) ([57d63f1](https://github.com/sethbacon/azure-pipelines-terraform/commit/57d63f1fe033cb64bc722d760223ebf26affb117))
* audit-2026-07-22 remediation - mirror download SSRF/redirect-to-private-address protection ([#799](https://github.com/sethbacon/azure-pipelines-terraform/issues/799)) ([#806](https://github.com/sethbacon/azure-pipelines-terraform/issues/806)) ([0eb1742](https://github.com/sethbacon/azure-pipelines-terraform/commit/0eb17420e7411d10c62c53be1745b59cca39ada6))
* audit-2026-07-22 remediation - output-file auto-cleanup + WIF token help ([#650](https://github.com/sethbacon/azure-pipelines-terraform/issues/650), [#761](https://github.com/sethbacon/azure-pipelines-terraform/issues/761)) ([#803](https://github.com/sethbacon/azure-pipelines-terraform/issues/803)) ([323a546](https://github.com/sethbacon/azure-pipelines-terraform/commit/323a5463c0b554d0548f8df102fffec2e29f34a0))
* audit-2026-07-22 remediation - policy-repo clone redirect scoping + wall-clock timeout on local policy/docs subprocesses ([#779](https://github.com/sethbacon/azure-pipelines-terraform/issues/779), [#782](https://github.com/sethbacon/azure-pipelines-terraform/issues/782)) ([#808](https://github.com/sethbacon/azure-pipelines-terraform/issues/808)) ([b33b8be](https://github.com/sethbacon/azure-pipelines-terraform/commit/b33b8bed306631df770371878b28d1840153c9b4))
* audit-2026-07-22 remediation - reject skipTlsVerify against public registry + WIF audience-scoping docs ([#588](https://github.com/sethbacon/azure-pipelines-terraform/issues/588), [#609](https://github.com/sethbacon/azure-pipelines-terraform/issues/609)) ([#804](https://github.com/sethbacon/azure-pipelines-terraform/issues/804)) ([16f1678](https://github.com/sethbacon/azure-pipelines-terraform/commit/16f167855dd6319c9ab6ba7cfaa34ad60922f903))
* audit-2026-07-22 remediation - shared tsconfig base + real Node20 test for TerraformTaskV5 ([#409](https://github.com/sethbacon/azure-pipelines-terraform/issues/409), [#720](https://github.com/sethbacon/azure-pipelines-terraform/issues/720)) ([#805](https://github.com/sethbacon/azure-pipelines-terraform/issues/805)) ([914fc5f](https://github.com/sethbacon/azure-pipelines-terraform/commit/914fc5fb3912fceff4069dd52f288fca1c65af4c))
* audit-2026-07-22 remediation - SIGTERM/SIGINT emergency cleanup for the drift-report and policy-check tasks ([#775](https://github.com/sethbacon/azure-pipelines-terraform/issues/775)) ([#810](https://github.com/sethbacon/azure-pipelines-terraform/issues/810)) ([467bd3c](https://github.com/sethbacon/azure-pipelines-terraform/commit/467bd3ccd826d8cc337250a889af1a681ff6f1db))
* audit-2026-07-22 remediation - SSRF redirect revalidation + cosign SHA256 pin ([#729](https://github.com/sethbacon/azure-pipelines-terraform/issues/729), [#550](https://github.com/sethbacon/azure-pipelines-terraform/issues/550)) ([#800](https://github.com/sethbacon/azure-pipelines-terraform/issues/800)) ([1ba41bd](https://github.com/sethbacon/azure-pipelines-terraform/commit/1ba41bdebb7b0682c3718ab6b1506e3a678884b5))
* audit-2026-07-22 remediation - TerraformTaskV5 handler hardening: shared NDJSON parser, warn-escalation, sensitive show-file auto-cleanup ([#781](https://github.com/sethbacon/azure-pipelines-terraform/issues/781), [#783](https://github.com/sethbacon/azure-pipelines-terraform/issues/783), [#802](https://github.com/sethbacon/azure-pipelines-terraform/issues/802)) ([#809](https://github.com/sethbacon/azure-pipelines-terraform/issues/809)) ([8badc4d](https://github.com/sethbacon/azure-pipelines-terraform/commit/8badc4daeb64048612c5e2f9b9d19b25b667e678))


### Documentation

* clarify the release is a public Marketplace listing ([#817](https://github.com/sethbacon/azure-pipelines-terraform/issues/817)) ([ad0990e](https://github.com/sethbacon/azure-pipelines-terraform/commit/ad0990e3e3a9cf998920106f7081320c6e649eb2)), closes [#795](https://github.com/sethbacon/azure-pipelines-terraform/issues/795)
* correct OIDC backoff, output-var list, plan-summary reuse, audit gate, port heritage ([#814](https://github.com/sethbacon/azure-pipelines-terraform/issues/814)) ([4cb6364](https://github.com/sethbacon/azure-pipelines-terraform/commit/4cb63644cc61ec2c07dda367f3146a985461eec3)), closes [#787](https://github.com/sethbacon/azure-pipelines-terraform/issues/787) [#791](https://github.com/sethbacon/azure-pipelines-terraform/issues/791) [#792](https://github.com/sethbacon/azure-pipelines-terraform/issues/792) [#793](https://github.com/sethbacon/azure-pipelines-terraform/issues/793) [#794](https://github.com/sethbacon/azure-pipelines-terraform/issues/794)


### Refactor

* **digest:** extract shared digest-builder types/helper to a neutral module ([#815](https://github.com/sethbacon/azure-pipelines-terraform/issues/815)) ([2eadc2a](https://github.com/sethbacon/azure-pipelines-terraform/commit/2eadc2a843928082ee50797e01f14222accec853)), closes [#789](https://github.com/sethbacon/azure-pipelines-terraform/issues/789)

## [1.11.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.11.0...v1.11.1) (2026-07-22)


### Bug Fixes

* audit-2026-07-21 remediation - low/info findings (batches F-I) ([#774](https://github.com/sethbacon/azure-pipelines-terraform/issues/774)) ([e18ea95](https://github.com/sethbacon/azure-pipelines-terraform/commit/e18ea9538bcd9958955fca1af0cb667ccb39c660))
* audit-2026-07-21 remediation - regressions + medium findings (batches A-E) ([#772](https://github.com/sethbacon/azure-pipelines-terraform/issues/772)) ([b0b776b](https://github.com/sethbacon/azure-pipelines-terraform/commit/b0b776b0b1577c7c26b27d5fccab7f2e03cc9fca))

## [1.11.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.10.6...v1.11.0) (2026-07-21)


### Features

* **v5:** real-terraform smoke harness -- Workstream 1 of [#719](https://github.com/sethbacon/azure-pipelines-terraform/issues/719) ([#751](https://github.com/sethbacon/azure-pipelines-terraform/issues/751)) ([812684b](https://github.com/sethbacon/azure-pipelines-terraform/commit/812684b7ddf80188a9370cd715a794de36d36daf))


### Bug Fixes

* accept OpenTofu's release-branch signing identity for 1.12.x patch releases ([#738](https://github.com/sethbacon/azure-pipelines-terraform/issues/738)) ([d6a0c31](https://github.com/sethbacon/azure-pipelines-terraform/commit/d6a0c31d0f63a123dab37250c60407f5499575c4)), closes [#714](https://github.com/sethbacon/azure-pipelines-terraform/issues/714)
* **ci:** dedup scheduled-scan issues instead of filing a new one every week ([#747](https://github.com/sethbacon/azure-pipelines-terraform/issues/747)) ([81813e5](https://github.com/sethbacon/azure-pipelines-terraform/commit/81813e5ba0f66f7ec6f2524eb1ba81460da4c190)), closes [#724](https://github.com/sethbacon/azure-pipelines-terraform/issues/724)
* **deps:** update tar to patch critical PAX path-confusion/DoS CVEs ([#744](https://github.com/sethbacon/azure-pipelines-terraform/issues/744)) ([24630bd](https://github.com/sethbacon/azure-pipelines-terraform/commit/24630bd19c1b66d726a8b8d72c4144fe17f92ed5))
* destroy+publishPlanSummary against real terraform, and surface apply's -json diagnostic on failure ([#749](https://github.com/sethbacon/azure-pipelines-terraform/issues/749), [#750](https://github.com/sethbacon/azure-pipelines-terraform/issues/750)) ([#752](https://github.com/sethbacon/azure-pipelines-terraform/issues/752)) ([a2d4a27](https://github.com/sethbacon/azure-pipelines-terraform/commit/a2d4a27ab448e0fa6cf36af49d36e40487216311))
* distinguish stale-docs failure from crash, and warn on real getArticle errors in dry-run ([#743](https://github.com/sethbacon/azure-pipelines-terraform/issues/743)) ([8877d1c](https://github.com/sethbacon/azure-pipelines-terraform/commit/8877d1c263f60bcbc24365f5a053628f147c99c6)), closes [#726](https://github.com/sethbacon/azure-pipelines-terraform/issues/726) [#727](https://github.com/sethbacon/azure-pipelines-terraform/issues/727)
* **installer:** stream SHA256 hashing + reject private/link-local hosts by default ([#745](https://github.com/sethbacon/azure-pipelines-terraform/issues/745)) ([8350860](https://github.com/sethbacon/azure-pipelines-terraform/commit/8350860a512ad0c358bfab70604389f7e89ade01))


### Documentation

* clarify Node 24 is the sole behavioral test gate, Node 20 is load-only ([#720](https://github.com/sethbacon/azure-pipelines-terraform/issues/720)) ([#748](https://github.com/sethbacon/azure-pipelines-terraform/issues/748)) ([17a668e](https://github.com/sethbacon/azure-pipelines-terraform/commit/17a668e99fb2b736a9086ca8c73e00544c3d8311))
* correct stale retry-family task count and Key Dependencies HTML sanitizer entries ([#739](https://github.com/sethbacon/azure-pipelines-terraform/issues/739)) ([124f5b3](https://github.com/sethbacon/azure-pipelines-terraform/commit/124f5b30686aea7e6600fc87f1fcc57a609f8d83)), closes [#725](https://github.com/sethbacon/azure-pipelines-terraform/issues/725) [#733](https://github.com/sethbacon/azure-pipelines-terraform/issues/733)
* move smoke-fuzz plan to docs/initiatives, link from README ([#734](https://github.com/sethbacon/azure-pipelines-terraform/issues/734)) ([0c1480c](https://github.com/sethbacon/azure-pipelines-terraform/commit/0c1480c7394cdfdec0040e65306df06eea19ca61))


### Refactor

* resolve DigestMeta name collision, gate HTTP hardening constants, dedupe az login exec ([#740](https://github.com/sethbacon/azure-pipelines-terraform/issues/740)) ([95ded79](https://github.com/sethbacon/azure-pipelines-terraform/commit/95ded7940ac9f3b109eb66ab0286405b5b325b22)), closes [#721](https://github.com/sethbacon/azure-pipelines-terraform/issues/721) [#722](https://github.com/sethbacon/azure-pipelines-terraform/issues/722) [#732](https://github.com/sethbacon/azure-pipelines-terraform/issues/732)


### Security

* refresh brace-expansion to clear a new HIGH-severity DoS advisory ([#742](https://github.com/sethbacon/azure-pipelines-terraform/issues/742)) ([e2df7e1](https://github.com/sethbacon/azure-pipelines-terraform/commit/e2df7e1796ddc67f68656debc767c3b84f3ccc61))
* remediate 5 mediums from the 2026-07-20 blind audit ([#735](https://github.com/sethbacon/azure-pipelines-terraform/issues/735)) ([e5651b0](https://github.com/sethbacon/azure-pipelines-terraform/commit/e5651b0c040e1a47b756f7ef40176a0e5785e1e6))

## [1.10.6](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.10.5...v1.10.6) (2026-07-20)


### Bug Fixes

* add decorrelated jitter and an optional wall-clock budget to the shared retry backoff ([#692](https://github.com/sethbacon/azure-pipelines-terraform/issues/692)) ([#711](https://github.com/sethbacon/azure-pipelines-terraform/issues/711)) ([dce7b11](https://github.com/sethbacon/azure-pipelines-terraform/commit/dce7b117b9c3d35bff546656dac08ffbcf78b05e))
* broaden Minor-bump gate to cover task.json-only changes ([#676](https://github.com/sethbacon/azure-pipelines-terraform/issues/676)) ([#705](https://github.com/sethbacon/azure-pipelines-terraform/issues/705)) ([babbaa2](https://github.com/sethbacon/azure-pipelines-terraform/commit/babbaa26e778d18e231da8369565d6ea7bb36af8))
* cap local image/HTML file reads in PublishKbArticle ([#700](https://github.com/sethbacon/azure-pipelines-terraform/issues/700)) ([270faf3](https://github.com/sethbacon/azure-pipelines-terraform/commit/270faf32935ffdc9d3ea1349fee0fbeb4923696f))
* close CodeQL-flagged TOCTOU races and command injection ([#703](https://github.com/sethbacon/azure-pipelines-terraform/issues/703)) ([7a1cc82](https://github.com/sethbacon/azure-pipelines-terraform/commit/7a1cc82819f29c2a4d8a19e92526a26f37a1c206))
* enforce registryAllowedHosts across the whole redirect chain ([#701](https://github.com/sethbacon/azure-pipelines-terraform/issues/701)) ([559b1d6](https://github.com/sethbacon/azure-pipelines-terraform/commit/559b1d640c91199ac54faf5f084e2515afac66de))
* mask percent-encoded proxy password and thread known secrets into apply summary scrub ([#684](https://github.com/sethbacon/azure-pipelines-terraform/issues/684), [#694](https://github.com/sethbacon/azure-pipelines-terraform/issues/694)) ([#710](https://github.com/sethbacon/azure-pipelines-terraform/issues/710)) ([6c28e3b](https://github.com/sethbacon/azure-pipelines-terraform/commit/6c28e3b068c631297f793d6b34702e45c2923775))
* neutralize ##vso injection in echoed apply [@message](https://github.com/message) ([#698](https://github.com/sethbacon/azure-pipelines-terraform/issues/698)) ([8fabfd4](https://github.com/sethbacon/azure-pipelines-terraform/commit/8fabfd4417dcb4d263ece48d8070e29e386ec3fd)), closes [#678](https://github.com/sethbacon/azure-pipelines-terraform/issues/678)
* never echo captured terraform stdout to the log ([#702](https://github.com/sethbacon/azure-pipelines-terraform/issues/702)) ([2fc9579](https://github.com/sethbacon/azure-pipelines-terraform/commit/2fc95793fe70e175093f77895ce008d1debabb02)), closes [#492](https://github.com/sethbacon/azure-pipelines-terraform/issues/492)
* opt-in scrub of cached OCI PAR backend credential ([#699](https://github.com/sethbacon/azure-pipelines-terraform/issues/699)) ([ee0c36e](https://github.com/sethbacon/azure-pipelines-terraform/commit/ee0c36e44771b7e57525a7257900c36ca41ca162)), closes [#675](https://github.com/sethbacon/azure-pipelines-terraform/issues/675)
* remove unreachable duplicate auth validation, neutralize echoed ServiceNow fields ([#683](https://github.com/sethbacon/azure-pipelines-terraform/issues/683), [#693](https://github.com/sethbacon/azure-pipelines-terraform/issues/693)) ([#709](https://github.com/sethbacon/azure-pipelines-terraform/issues/709)) ([8b8740e](https://github.com/sethbacon/azure-pipelines-terraform/commit/8b8740e7d181644377114936de2ebfe5ac7e604f))


### Refactor

* centralize duplicated auth-scheme resolution and registry version resolution ([#681](https://github.com/sethbacon/azure-pipelines-terraform/issues/681), [#682](https://github.com/sethbacon/azure-pipelines-terraform/issues/682)) ([#708](https://github.com/sethbacon/azure-pipelines-terraform/issues/708)) ([da2a6a6](https://github.com/sethbacon/azure-pipelines-terraform/commit/da2a6a6224cd9594e94ef97fdfcd454509497f48))

## [1.10.5](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.10.4...v1.10.5) (2026-07-19)


### Bug Fixes

* deepen installer verification and complete retry unification ([#669](https://github.com/sethbacon/azure-pipelines-terraform/issues/669)) ([7e9e542](https://github.com/sethbacon/azure-pipelines-terraform/commit/7e9e54239e0eb4c308387684e35d17083f0c4fd4)), closes [#656](https://github.com/sethbacon/azure-pipelines-terraform/issues/656)
* escape Sentinel HCL newlines and terraform-docs arg parsing ([#666](https://github.com/sethbacon/azure-pipelines-terraform/issues/666)) ([731c4e9](https://github.com/sethbacon/azure-pipelines-terraform/commit/731c4e924ebd07da00ca06be5ea2342b2411731b)), closes [#648](https://github.com/sethbacon/azure-pipelines-terraform/issues/648) [#644](https://github.com/sethbacon/azure-pipelines-terraform/issues/644) [#661](https://github.com/sethbacon/azure-pipelines-terraform/issues/661)
* fail closed on cross-tenant OIDC hosts and harden auth error paths ([#673](https://github.com/sethbacon/azure-pipelines-terraform/issues/673)) ([2866778](https://github.com/sethbacon/azure-pipelines-terraform/commit/28667784b67547fbe3862a33c8d7bd625fd1970b)), closes [#647](https://github.com/sethbacon/azure-pipelines-terraform/issues/647)
* harden secret-file lifecycle, bound subprocess capture, secure mirror config ([#670](https://github.com/sethbacon/azure-pipelines-terraform/issues/670)) ([c89c19a](https://github.com/sethbacon/azure-pipelines-terraform/commit/c89c19aa5856a061d684601c1b764ddadabf125e))
* honor 429 Retry-After, bootstrap loc(), fix drift output-var casing ([#665](https://github.com/sethbacon/azure-pipelines-terraform/issues/665)) ([a1ee57c](https://github.com/sethbacon/azure-pipelines-terraform/commit/a1ee57cce80c19ad923786c08b65bc186c7c0b3e)), closes [#633](https://github.com/sethbacon/azure-pipelines-terraform/issues/633) [#637](https://github.com/sethbacon/azure-pipelines-terraform/issues/637) [#643](https://github.com/sethbacon/azure-pipelines-terraform/issues/643)
* invert KB HTML sanitization to a vetted allowlist sanitizer ([#672](https://github.com/sethbacon/azure-pipelines-terraform/issues/672)) ([64f0ace](https://github.com/sethbacon/azure-pipelines-terraform/commit/64f0acedaac0bced55fac26e930fe5d1be2b5e0e)), closes [#552](https://github.com/sethbacon/azure-pipelines-terraform/issues/552)


### Documentation

* fix OCI PAR secret handling, release-process drift, and stale audit docs ([#667](https://github.com/sethbacon/azure-pipelines-terraform/issues/667)) ([ce64257](https://github.com/sethbacon/azure-pipelines-terraform/commit/ce64257a6c5e9455a8837c94fb9f99fc88f8e182)), closes [#631](https://github.com/sethbacon/azure-pipelines-terraform/issues/631) [#640](https://github.com/sethbacon/azure-pipelines-terraform/issues/640) [#641](https://github.com/sethbacon/azure-pipelines-terraform/issues/641) [#642](https://github.com/sethbacon/azure-pipelines-terraform/issues/642) [#657](https://github.com/sethbacon/azure-pipelines-terraform/issues/657) [#658](https://github.com/sethbacon/azure-pipelines-terraform/issues/658) [#660](https://github.com/sethbacon/azure-pipelines-terraform/issues/660) [#663](https://github.com/sethbacon/azure-pipelines-terraform/issues/663)

## [1.10.4](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.10.3...v1.10.4) (2026-07-18)


### Bug Fixes

* honor user -out= in publishPlanSummary and order apply -json ([#626](https://github.com/sethbacon/azure-pipelines-terraform/issues/626)) ([97e4ef0](https://github.com/sethbacon/azure-pipelines-terraform/commit/97e4ef088b55027597487d29537f184ae8025651)), closes [#612](https://github.com/sethbacon/azure-pipelines-terraform/issues/612) [#613](https://github.com/sethbacon/azure-pipelines-terraform/issues/613)

## [1.10.3](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.10.2...v1.10.3) (2026-07-18)


### Bug Fixes

* apply Windows DACLs to sensitive temp files and clarify TLS-skip risk ([#621](https://github.com/sethbacon/azure-pipelines-terraform/issues/621)) ([d43efb9](https://github.com/sethbacon/azure-pipelines-terraform/commit/d43efb955addf6a069fb871e8032178e75670860))
* clear npm audit gate via task-lib refresh and adm-zip override ([#614](https://github.com/sethbacon/azure-pipelines-terraform/issues/614)) ([0189918](https://github.com/sethbacon/azure-pipelines-terraform/commit/0189918cb876e2dd9100138f027044c349699712))
* fail closed on withheld verification material and mask URL secrets ([#618](https://github.com/sethbacon/azure-pipelines-terraform/issues/618)) ([5b62229](https://github.com/sethbacon/azure-pipelines-terraform/commit/5b62229c3007b4a1e886e634cf2bbb73bc5ff488)), closes [#497](https://github.com/sethbacon/azure-pipelines-terraform/issues/497)
* harden ServiceNow KB pipeline against CSS-escape and sys_id injection ([#620](https://github.com/sethbacon/azure-pipelines-terraform/issues/620)) ([0f5371e](https://github.com/sethbacon/azure-pipelines-terraform/commit/0f5371ecee477d3f313188f135d8954c70e9d5b4))
* harden V5 auth-scheme validation and OCI PAR config handling ([#617](https://github.com/sethbacon/azure-pipelines-terraform/issues/617)) ([0c771bd](https://github.com/sethbacon/azure-pipelines-terraform/commit/0c771bd1b12c569df899462d7cbe3c5dfe68c3de))
* override adm-zip at the repo root to clear the full-tree audit ([#624](https://github.com/sethbacon/azure-pipelines-terraform/issues/624)) ([3b12420](https://github.com/sethbacon/azure-pipelines-terraform/commit/3b12420f08b64aee01975cd8059ff883633936c0))
* unify retry backoff and treat HTTP 429 as retryable ([#619](https://github.com/sethbacon/azure-pipelines-terraform/issues/619)) ([ca0873a](https://github.com/sethbacon/azure-pipelines-terraform/commit/ca0873ab4bbcbda1534bf53f877ea2262d262bc7))


### Documentation

* reconcile README, CLAUDE.md, notices, and marketplace listing ([#616](https://github.com/sethbacon/azure-pipelines-terraform/issues/616)) ([89b1c24](https://github.com/sethbacon/azure-pipelines-terraform/commit/89b1c24468940c18ce70853b0c176e4a6d792d7f)), closes [#601](https://github.com/sethbacon/azure-pipelines-terraform/issues/601) [#602](https://github.com/sethbacon/azure-pipelines-terraform/issues/602) [#603](https://github.com/sethbacon/azure-pipelines-terraform/issues/603) [#608](https://github.com/sethbacon/azure-pipelines-terraform/issues/608)

## [1.10.2](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.10.1...v1.10.2) (2026-07-17)


### Bug Fixes

* bump Minor for the 10 tasks changed in v1.10.1 ([#577](https://github.com/sethbacon/azure-pipelines-terraform/issues/577)) ([#579](https://github.com/sethbacon/azure-pipelines-terraform/issues/579)) ([449388d](https://github.com/sethbacon/azure-pipelines-terraform/commit/449388de8a4cf93ac15c9ebba7557fe3d010de9b))

## [1.10.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.10.0...v1.10.1) (2026-07-17)


### Bug Fixes

* remediate 2026-07-16 security-audit findings across tasks, CI, and docs ([#577](https://github.com/sethbacon/azure-pipelines-terraform/issues/577)) ([21685ed](https://github.com/sethbacon/azure-pipelines-terraform/commit/21685edec2b657adb285f495491b13dd94a21beb))

## [1.10.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.9.5...v1.10.0) (2026-07-16)


### Features

* structured destroy + state-inventory tab (Phase 5) ([#544](https://github.com/sethbacon/azure-pipelines-terraform/issues/544)) ([6c250e0](https://github.com/sethbacon/azure-pipelines-terraform/commit/6c250e0f209862e8de9ea5fb50d2892f58e56d7d))
* structured Terraform Plan & Apply build-results tabs ([#537](https://github.com/sethbacon/azure-pipelines-terraform/issues/537)) ([bdc129d](https://github.com/sethbacon/azure-pipelines-terraform/commit/bdc129daac346cb32544efe8ea52809470a09064))

## [1.9.5](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.9.4...v1.9.5) (2026-07-16)


### Bug Fixes

* proxy support, live-TLS regression tests, and callback failure gating for credential-bearing HTTP clients ([#530](https://github.com/sethbacon/azure-pipelines-terraform/issues/530)) ([2f45527](https://github.com/sethbacon/azure-pipelines-terraform/commit/2f45527f9ffea16153c54225ab52ded92e73147a))


### Documentation

* OCI WIF setup guide, V5 inputs/outputs reference, release-checklist and CONTRIBUTING corrections ([#531](https://github.com/sethbacon/azure-pipelines-terraform/issues/531)) ([32f42bf](https://github.com/sethbacon/azure-pipelines-terraform/commit/32f42bfa2f66849169c6ec1d11e151381d5b0637))


### Security

* fix Markdown2Html/PublishKbArticle XSS gaps and ServiceNow response validation (audit [#12](https://github.com/sethbacon/azure-pipelines-terraform/issues/12), [#13](https://github.com/sethbacon/azure-pipelines-terraform/issues/13)/[#446](https://github.com/sethbacon/azure-pipelines-terraform/issues/446), [#29](https://github.com/sethbacon/azure-pipelines-terraform/issues/29)/[#372](https://github.com/sethbacon/azure-pipelines-terraform/issues/372), [#19](https://github.com/sethbacon/azure-pipelines-terraform/issues/19)/[#396](https://github.com/sethbacon/azure-pipelines-terraform/issues/396)) ([#483](https://github.com/sethbacon/azure-pipelines-terraform/issues/483)) ([b3af23c](https://github.com/sethbacon/azure-pipelines-terraform/commit/b3af23c84aecdfbf5029232f24fd9ae033e501d6))
* harden PolicyCheck temp file handling ([#526](https://github.com/sethbacon/azure-pipelines-terraform/issues/526)) ([bdc3f1e](https://github.com/sethbacon/azure-pipelines-terraform/commit/bdc3f1ea4f22152c68541db204716fbf7eb84a22)), closes [#487](https://github.com/sethbacon/azure-pipelines-terraform/issues/487) [#503](https://github.com/sethbacon/azure-pipelines-terraform/issues/503) [#505](https://github.com/sethbacon/azure-pipelines-terraform/issues/505) [#510](https://github.com/sethbacon/azure-pipelines-terraform/issues/510)
* harden TerraformTaskV5 credential/output file handling and WIF endpoint validation ([#532](https://github.com/sethbacon/azure-pipelines-terraform/issues/532)) ([0351ef6](https://github.com/sethbacon/azure-pipelines-terraform/commit/0351ef6978a14b02489387b7142a47e02a12a1d8))
* KB/Markdown2Html sanitizer and ServiceNow client follow-ups from the [#483](https://github.com/sethbacon/azure-pipelines-terraform/issues/483) adversarial review ([#528](https://github.com/sethbacon/azure-pipelines-terraform/issues/528)) ([64e1e91](https://github.com/sethbacon/azure-pipelines-terraform/commit/64e1e914c50ba8ed0ffb98bedfdc53937d1f60cd))
* re-verify cached tools, add trust-root canary fixtures, and fail closed on missing agent temp dir ([#529](https://github.com/sethbacon/azure-pipelines-terraform/issues/529)) ([b24de2b](https://github.com/sethbacon/azure-pipelines-terraform/commit/b24de2b93203630166243d27fbae43ce7faf624a)), closes [#496](https://github.com/sethbacon/azure-pipelines-terraform/issues/496)

## [1.9.4](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.9.3...v1.9.4) (2026-07-14)


### Refactor

* add tasks.loc() to 4 remaining tasks ([#481](https://github.com/sethbacon/azure-pipelines-terraform/issues/481)) ([ab5acec](https://github.com/sethbacon/azure-pipelines-terraform/commit/ab5acec454ad7dc4fdc8756583051a64a16b7ac7))

## [1.9.3](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.9.2...v1.9.3) (2026-07-14)


### Bug Fixes

* add bounded retry to DriftReport callback and PublishKbArticle ServiceNow calls ([#465](https://github.com/sethbacon/azure-pipelines-terraform/issues/465)) ([50bbc02](https://github.com/sethbacon/azure-pipelines-terraform/commit/50bbc021021594ed636c02eb600e635a6de9bc6b))


### Documentation

* fix nonexistent task id TerraformTaskV5@5 in WIF/private-testing setup guides ([#474](https://github.com/sethbacon/azure-pipelines-terraform/issues/474)) ([0b05f1e](https://github.com/sethbacon/azure-pipelines-terraform/commit/0b05f1e59caa79e768ad54a05f27a0c43511289f))
* refresh CLAUDE.md, CONTRIBUTING.md, THIRD_PARTY_NOTICES.md, and bound the tfx-cli Dependabot ignore rule ([#477](https://github.com/sethbacon/azure-pipelines-terraform/issues/477)) ([4d77720](https://github.com/sethbacon/azure-pipelines-terraform/commit/4d777203ce7d432fcae74daba354ea93ce3460a0))


### Refactor

* dedup multiline-input parsing in TerraformTaskV5 ([#480](https://github.com/sethbacon/azure-pipelines-terraform/issues/480)) ([f612b5f](https://github.com/sethbacon/azure-pipelines-terraform/commit/f612b5f050cb05247f9e3947c62d52ff8c42fcbe))


### Security

* cap installer http-client.ts response body size at 10MB ([#472](https://github.com/sethbacon/azure-pipelines-terraform/issues/472)) ([2cb8012](https://github.com/sethbacon/azure-pipelines-terraform/commit/2cb8012769d95dcd167b10203e016cdbe06fc378))
* contain unredacted terraform output -json file ([#464](https://github.com/sethbacon/azure-pipelines-terraform/issues/464)) ([a2af457](https://github.com/sethbacon/azure-pipelines-terraform/commit/a2af4573e3c7e70f90acea931471982b9058922e))
* dedupe HTML/URI sanitizer into a shared, parity-checked module ([#470](https://github.com/sethbacon/azure-pipelines-terraform/issues/470)) ([4a8197a](https://github.com/sethbacon/azure-pipelines-terraform/commit/4a8197a978dfaea63b23c9a33528ac5a7569a87a))
* error-handling cleanup and TerraformTaskV5 proxy configuration parity ([#478](https://github.com/sethbacon/azure-pipelines-terraform/issues/478)) ([a70ccc9](https://github.com/sethbacon/azure-pipelines-terraform/commit/a70ccc91c81294c5c26d5811fa2c00b8fb2a98b3))
* escape mirrorUrl in generated HCL and guard listArticleAttachments query ([#476](https://github.com/sethbacon/azure-pipelines-terraform/issues/476)) ([4101e43](https://github.com/sethbacon/azure-pipelines-terraform/commit/4101e43cd1b18e9c0b8febf68a9f9d5e381ce5a7))
* mask derived secrets (OAuth clientSecret, Basic base64 header) and add isSecret to 4 token inputs ([#475](https://github.com/sethbacon/azure-pipelines-terraform/issues/475)) ([000680d](https://github.com/sethbacon/azure-pipelines-terraform/commit/000680d289c1133213a506604e0aad810bed3ee3))
* reject terragrunt binaryName and escape Sentinel policy names in generated HCL ([#473](https://github.com/sethbacon/azure-pipelines-terraform/issues/473)) ([be4f75c](https://github.com/sethbacon/azure-pipelines-terraform/commit/be4f75c83a189f725a479ca846633130658edfda))
* scope PublishKbArticle force input to only the content-loss heuristic ([#467](https://github.com/sethbacon/azure-pipelines-terraform/issues/467)) ([bf6dd5a](https://github.com/sethbacon/azure-pipelines-terraform/commit/bf6dd5aeeecfd5a33a943baff318bc547e0ec71e))

## [1.9.2](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.9.1...v1.9.2) (2026-07-12)


### Documentation

* **security:** clarify npm audit gate threshold + OSV weekly triage (c1/c2) ([#461](https://github.com/sethbacon/azure-pipelines-terraform/issues/461)) ([01c2d9d](https://github.com/sethbacon/azure-pipelines-terraform/commit/01c2d9d98061afccfc9f370dbaed4dfe46cbd2f1))


### Refactor

* decompose PublishKbArticle run() and track servicenow-http.ts ([#459](https://github.com/sethbacon/azure-pipelines-terraform/issues/459)) ([3f74356](https://github.com/sethbacon/azure-pipelines-terraform/commit/3f74356d7050b4e9ad3d3e41827bb84a56c58ee0)), closes [#397](https://github.com/sethbacon/azure-pipelines-terraform/issues/397)

## [1.9.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.9.0...v1.9.1) (2026-07-09)


### Bug Fixes

* publish KB via PATCH; drop dead /publish action ([#457](https://github.com/sethbacon/azure-pipelines-terraform/issues/457)) ([a52e600](https://github.com/sethbacon/azure-pipelines-terraform/commit/a52e6006e133b3dde265aa7bce743e39a61b95ea))

## [1.9.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.8.6...v1.9.0) (2026-07-08)


### Features

* auto-create new modules on private publish ([#455](https://github.com/sethbacon/azure-pipelines-terraform/issues/455)) ([1921252](https://github.com/sethbacon/azure-pipelines-terraform/commit/1921252969ab3d566a310eb425d1106c254b6629))

## [1.8.6](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.8.5...v1.8.6) (2026-07-07)


### Bug Fixes

* **PublishKbArticle:** resolve article id via sourceKey then KB*.json before create ([#454](https://github.com/sethbacon/azure-pipelines-terraform/issues/454)) ([3943032](https://github.com/sethbacon/azure-pipelines-terraform/commit/3943032b47c459e6d835226a8cb4d17f324649a4))
* remediate P0-P3 findings from the 5th re-audit (KB XSS, registry-URL leak, Sentinel fail-open, KB identity, CI coverage, hygiene) ([#452](https://github.com/sethbacon/azure-pipelines-terraform/issues/452)) ([3999dae](https://github.com/sethbacon/azure-pipelines-terraform/commit/3999daee7a3b0f6bc29fe534237edf07dc31bd4a))

## [1.8.5](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.8.4...v1.8.5) (2026-07-07)


### Bug Fixes

* guard terraform-docs configFile against empty-filePath-to-cwd ([#441](https://github.com/sethbacon/azure-pipelines-terraform/issues/441)) ([15537a2](https://github.com/sethbacon/azure-pipelines-terraform/commit/15537a283125985ea6e79a78d6d65ac5f3c873bb))
* remediate P0/P1 re-audit findings (mirror GPG, fail-closed latest, injection-guard tests) ([0307b4d](https://github.com/sethbacon/azure-pipelines-terraform/commit/0307b4dddd487f3ff5795e057714d1a90ebbe43a))
* remediate P2 re-audit findings (bool-input parity, resilience residuals, mirror tests, release-safety) ([#444](https://github.com/sethbacon/azure-pipelines-terraform/issues/444)) ([5164eac](https://github.com/sethbacon/azure-pipelines-terraform/commit/5164eacb4610406c9a6f7b3484bf67de8d3b049f))
* remediate P3 re-audit findings (LOW/MED hardening, CI, manifests, docs) ([#445](https://github.com/sethbacon/azure-pipelines-terraform/issues/445)) ([f01ae99](https://github.com/sethbacon/azure-pipelines-terraform/commit/f01ae9969ba1dea86d07fcf594c213d2c3ce4c66))

## [1.8.4](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.8.3...v1.8.4) (2026-07-06)


### Bug Fixes

* remediate P0/P1 security audit findings ([#384](https://github.com/sethbacon/azure-pipelines-terraform/issues/384)-[#389](https://github.com/sethbacon/azure-pipelines-terraform/issues/389)) ([ca658e1](https://github.com/sethbacon/azure-pipelines-terraform/commit/ca658e1ad8eab12a0526391623d5605d1ace6989))
* remediate P2 security audit findings ([#390](https://github.com/sethbacon/azure-pipelines-terraform/issues/390)-[#393](https://github.com/sethbacon/azure-pipelines-terraform/issues/393)) ([855e953](https://github.com/sethbacon/azure-pipelines-terraform/commit/855e9531939da93df872fd7b4bb031517a2c0dfc))
* remediate P3 security audit residuals ([#394](https://github.com/sethbacon/azure-pipelines-terraform/issues/394)/[#395](https://github.com/sethbacon/azure-pipelines-terraform/issues/395)/[#398](https://github.com/sethbacon/azure-pipelines-terraform/issues/398)/[#399](https://github.com/sethbacon/azure-pipelines-terraform/issues/399)) ([0025455](https://github.com/sethbacon/azure-pipelines-terraform/commit/00254552f17c4deef6bcd1cca9d9d79a0f5b77df))

## [1.8.3](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.8.2...v1.8.3) (2026-07-06)


### Documentation

* document the Entra token argv-exposure risk and its 10-minute lifetime mitigation ([#346](https://github.com/sethbacon/azure-pipelines-terraform/issues/346)) ([96b68b3](https://github.com/sethbacon/azure-pipelines-terraform/commit/96b68b393ed74020eb9b58ea90a6ab87c27c261c))
* fix stale claim that npm ci --ignore-scripts wasn't ported here ([#349](https://github.com/sethbacon/azure-pipelines-terraform/issues/349)) ([f4fd517](https://github.com/sethbacon/azure-pipelines-terraform/commit/f4fd517616d80e2dafa8f250c4e8a2e2ca14587d))


### Security

* backport azure-pipelines-packer's http-client.ts hardening ([#350](https://github.com/sethbacon/azure-pipelines-terraform/issues/350)) ([0e93cc2](https://github.com/sethbacon/azure-pipelines-terraform/commit/0e93cc29457244cdc43ca67096929f3403470835))
* OIDC token lifecycle and process termination hardening ([#362](https://github.com/sethbacon/azure-pipelines-terraform/issues/362)) ([80fcb64](https://github.com/sethbacon/azure-pipelines-terraform/commit/80fcb643b2944fc3874cc7f58dc7d2affac598ac))
* port release-pipeline hardening from azure-pipelines-packer's second security audit ([#348](https://github.com/sethbacon/azure-pipelines-terraform/issues/348)) ([1e3c5df](https://github.com/sethbacon/azure-pipelines-terraform/commit/1e3c5df83bead8dd2849db653623221e86708175))
* remediate 2026-07-04 security audit findings ([#383](https://github.com/sethbacon/azure-pipelines-terraform/issues/383)) ([b74d866](https://github.com/sethbacon/azure-pipelines-terraform/commit/b74d866ca5a2fc2e3795e330e59d3f89cdb07020))
* TerraformInstallerV1 supply-chain hardening ([#361](https://github.com/sethbacon/azure-pipelines-terraform/issues/361)) ([16f2f34](https://github.com/sethbacon/azure-pipelines-terraform/commit/16f2f34d296bf0a96e0787d5268efeb8a04ca9c3))
* TerraformTaskV5 secret-hygiene hardening ([#360](https://github.com/sethbacon/azure-pipelines-terraform/issues/360)) ([20b8f90](https://github.com/sethbacon/azure-pipelines-terraform/commit/20b8f901adaa02c6bae995555f0123d09b0b299c))

## [1.8.2](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.8.1...v1.8.2) (2026-07-03)


### Bug Fixes

* remove unused os import from GCP init test fixtures ([#344](https://github.com/sethbacon/azure-pipelines-terraform/issues/344)) ([9a3d80f](https://github.com/sethbacon/azure-pipelines-terraform/commit/9a3d80f5c3660e5b96f3de2b0a2c2f5e8dd4a855))

## [1.8.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.8.0...v1.8.1) (2026-07-03)


### Bug Fixes

* support cross-cloud Terraform state backend credentials on plan/apply/etc. ([#342](https://github.com/sethbacon/azure-pipelines-terraform/issues/342)) ([c73dec0](https://github.com/sethbacon/azure-pipelines-terraform/commit/c73dec0291b72f1c6ea3cab1fbfe4601e43fad36))

## [1.8.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.7.1...v1.8.0) (2026-07-01)


### Features

* add Markdown2Html task ([#337](https://github.com/sethbacon/azure-pipelines-terraform/issues/337)) ([1d6a4b8](https://github.com/sethbacon/azure-pipelines-terraform/commit/1d6a4b8ae45d1dfb28b552f372a79c1e6c51866c))
* add PublishKbArticle task ([#339](https://github.com/sethbacon/azure-pipelines-terraform/issues/339)) ([51d0863](https://github.com/sethbacon/azure-pipelines-terraform/commit/51d08633cf7f8dd441992e5568b2159c7dd1c926))


### Documentation

* document Markdown2Html and PublishKbArticle ([#340](https://github.com/sethbacon/azure-pipelines-terraform/issues/340)) ([3a6d764](https://github.com/sethbacon/azure-pipelines-terraform/commit/3a6d7645fcd8d451f65377ed16358054aa6cdd94))

## [1.7.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.7.0...v1.7.1) (2026-07-01)


### Bug Fixes

* **deps:** patch js-yaml ReDoS + bump nyc to 18 ([#335](https://github.com/sethbacon/azure-pipelines-terraform/issues/335)) ([ce4ee92](https://github.com/sethbacon/azure-pipelines-terraform/commit/ce4ee928a2d14b4ff9bfde7cd3d09ae904b49db9))

## [1.7.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.6.4...v1.7.0) (2026-07-01)


### Features

* add terraform-docs installer and docs tasks ([#332](https://github.com/sethbacon/azure-pipelines-terraform/issues/332)) ([4cddcec](https://github.com/sethbacon/azure-pipelines-terraform/commit/4cddcec02bca2bac620edc99cedcec16707face5))

## [1.6.4](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.6.3...v1.6.4) (2026-06-30)


### Bug Fixes

* allow PATH in installer restricted allowlists ([#330](https://github.com/sethbacon/azure-pipelines-terraform/issues/330)) ([672a086](https://github.com/sethbacon/azure-pipelines-terraform/commit/672a086a2aee56627fe0181f4c84f749288ef79a)), closes [#329](https://github.com/sethbacon/azure-pipelines-terraform/issues/329)

## [1.6.3](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.6.2...v1.6.3) (2026-06-30)


### Bug Fixes

* prefer installer terraformLocation over PATH lookup ([#321](https://github.com/sethbacon/azure-pipelines-terraform/issues/321)) ([90c2e3d](https://github.com/sethbacon/azure-pipelines-terraform/commit/90c2e3d1eccf1c23cdefb74624cc47ff30447031))
* prepend installed Terraform/OpenTofu dir to PATH ([#320](https://github.com/sethbacon/azure-pipelines-terraform/issues/320)) ([b6e2650](https://github.com/sethbacon/azure-pipelines-terraform/commit/b6e2650dc3dfe1ad6670b8e0280dac806a0c871d)), closes [#319](https://github.com/sethbacon/azure-pipelines-terraform/issues/319)


### Documentation

* document accepted az login argv credential exposure ([#327](https://github.com/sethbacon/azure-pipelines-terraform/issues/327)) ([2a62b7e](https://github.com/sethbacon/azure-pipelines-terraform/commit/2a62b7efb8a33ae6e23af08a88bfb5d27a983dc6)), closes [#288](https://github.com/sethbacon/azure-pipelines-terraform/issues/288)
* document why the two HTTP client families stay separate ([#324](https://github.com/sethbacon/azure-pipelines-terraform/issues/324)) ([c6bd90d](https://github.com/sethbacon/azure-pipelines-terraform/commit/c6bd90d5046f4ad7998d9fd9f94d2e82b4d7c5b8)), closes [#301](https://github.com/sethbacon/azure-pipelines-terraform/issues/301)


### Refactor

* single chokepoint for commandOptions input ([#328](https://github.com/sethbacon/azure-pipelines-terraform/issues/328)) ([98b56eb](https://github.com/sethbacon/azure-pipelines-terraform/commit/98b56eb0d3e87bb85038b4182cec4a3c76ac07ff)), closes [#302](https://github.com/sethbacon/azure-pipelines-terraform/issues/302)


### Security

* opt-in host allowlist for registry download_url ([#322](https://github.com/sethbacon/azure-pipelines-terraform/issues/322)) ([22cd89b](https://github.com/sethbacon/azure-pipelines-terraform/commit/22cd89bcb8b02f33f190cafe8eee89ae8342881a))
* support user-assigned MSI client ID ([#326](https://github.com/sethbacon/azure-pipelines-terraform/issues/326)) ([855a8c3](https://github.com/sethbacon/azure-pipelines-terraform/commit/855a8c3ad7d95d26b0bb8fe7edc76ae2c93a6e6b)), closes [#289](https://github.com/sethbacon/azure-pipelines-terraform/issues/289)
* validate OCI WIF tenancy OCID and region ([#325](https://github.com/sethbacon/azure-pipelines-terraform/issues/325)) ([3164521](https://github.com/sethbacon/azure-pipelines-terraform/commit/316452172d5576810296fd54608afe5779a8c758)), closes [#296](https://github.com/sethbacon/azure-pipelines-terraform/issues/296)

## [1.6.2](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.6.1...v1.6.2) (2026-06-29)


### Bug Fixes

* crop marketplace screenshots ([ef568ad](https://github.com/sethbacon/azure-pipelines-terraform/commit/ef568ad9676e5d0797be3c4dfdd6dc58b7cb5e5c))
* **deps:** pin js-yaml &gt;=4.2.0 to resolve DoS advisory (4 tasks) ([57f1b4a](https://github.com/sethbacon/azure-pipelines-terraform/commit/57f1b4a3657ef23fdd94b69f3e2eb7bef2a2110a))


### Documentation

* document accepted security residuals ([#315](https://github.com/sethbacon/azure-pipelines-terraform/issues/315)) ([58d2409](https://github.com/sethbacon/azure-pipelines-terraform/commit/58d240979ca0258b26ad3756b3607790b55b4838)), closes [#286](https://github.com/sethbacon/azure-pipelines-terraform/issues/286) [#290](https://github.com/sethbacon/azure-pipelines-terraform/issues/290) [#292](https://github.com/sethbacon/azure-pipelines-terraform/issues/292) [#293](https://github.com/sethbacon/azure-pipelines-terraform/issues/293) [#294](https://github.com/sethbacon/azure-pipelines-terraform/issues/294) [#300](https://github.com/sethbacon/azure-pipelines-terraform/issues/300) [#304](https://github.com/sethbacon/azure-pipelines-terraform/issues/304) [#311](https://github.com/sethbacon/azure-pipelines-terraform/issues/311) [#312](https://github.com/sethbacon/azure-pipelines-terraform/issues/312) [#313](https://github.com/sethbacon/azure-pipelines-terraform/issues/313) [#314](https://github.com/sethbacon/azure-pipelines-terraform/issues/314)


### Security

* fail-secure drift callback TLS verify ([#318](https://github.com/sethbacon/azure-pipelines-terraform/issues/318)) ([76351d0](https://github.com/sethbacon/azure-pipelines-terraform/commit/76351d00d9b0b94e8b60a2e2bfb8e78c27b88024)), closes [#307](https://github.com/sethbacon/azure-pipelines-terraform/issues/307)
* harden OCI WIF temp-dir and cleanup ([#316](https://github.com/sethbacon/azure-pipelines-terraform/issues/316)) ([2c08708](https://github.com/sethbacon/azure-pipelines-terraform/commit/2c0870897503eb10a4a589f757a629848a273148))
* pin per-task deps with npm ci in build ([#284](https://github.com/sethbacon/azure-pipelines-terraform/issues/284)) ([1b5e6ff](https://github.com/sethbacon/azure-pipelines-terraform/commit/1b5e6ffab633915a62506d47f99380e59fe39ed5)), closes [#239](https://github.com/sethbacon/azure-pipelines-terraform/issues/239)
* validate sentinel import name ([#317](https://github.com/sethbacon/azure-pipelines-terraform/issues/317)) ([42e8ae9](https://github.com/sethbacon/azure-pipelines-terraform/commit/42e8ae9549f0566df86edc235cd68f60bc56f7e9))

## [1.6.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.6.0...v1.6.1) (2026-06-28)


### Bug Fixes

* refresh marketplace screenshots for all task forms ([15e0275](https://github.com/sethbacon/azure-pipelines-terraform/commit/15e02757088c9b3ee715625096066fff076199c2))

## [1.6.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.5.1...v1.6.0) (2026-06-28)


### Features

* SARIF 2.1.0 output for PolicyCheck and DriftReport ([#246](https://github.com/sethbacon/azure-pipelines-terraform/issues/246)) ([b5c5c83](https://github.com/sethbacon/azure-pipelines-terraform/commit/b5c5c8366eaa3ee7b567255d68c9a32abeaac0bc)), closes [#244](https://github.com/sethbacon/azure-pipelines-terraform/issues/244)


### Bug Fixes

* add network timeouts and bounded poll loops ([#256](https://github.com/sethbacon/azure-pipelines-terraform/issues/256)) ([a3b407e](https://github.com/sethbacon/azure-pipelines-terraform/commit/a3b407e0e67130e9ce9795253cade711ee83c439)), closes [#236](https://github.com/sethbacon/azure-pipelines-terraform/issues/236)
* bound V5 secure-file download with a timeout ([f889517](https://github.com/sethbacon/azure-pipelines-terraform/commit/f8895175d4d6748cc6b7255fec40d04af571d6ca)), closes [#273](https://github.com/sethbacon/azure-pipelines-terraform/issues/273)
* drop release-please issues:write request ([#262](https://github.com/sethbacon/azure-pipelines-terraform/issues/262)) ([e2c2b45](https://github.com/sethbacon/azure-pipelines-terraform/commit/e2c2b450d34157f18bad31cfb96476f15b92c145))
* grant release-please issues:write for labels ([#261](https://github.com/sethbacon/azure-pipelines-terraform/issues/261)) ([3279945](https://github.com/sethbacon/azure-pipelines-terraform/commit/32799459ee57396f04060d73dd1fd7cd3851a66f))
* show requireChecksum for the registry source ([1a11b08](https://github.com/sethbacon/azure-pipelines-terraform/commit/1a11b0831b907ad4f1624447fe67b87566db0752)), closes [#274](https://github.com/sethbacon/azure-pipelines-terraform/issues/274)


### Dependencies

* patch serialize-javascript and js-yaml ([#260](https://github.com/sethbacon/azure-pipelines-terraform/issues/260)) ([8d76bb7](https://github.com/sethbacon/azure-pipelines-terraform/commit/8d76bb7e194443de90b9fcfaf04eb92246aab583))


### Documentation

* fix documentation drift ([#254](https://github.com/sethbacon/azure-pipelines-terraform/issues/254)) ([52a4549](https://github.com/sethbacon/azure-pipelines-terraform/commit/52a4549fd2bd3e7649fde7f49c79e3d0c028f25c)), closes [#240](https://github.com/sethbacon/azure-pipelines-terraform/issues/240)


### Refactor

* enforce installer shared-module parity ([be0e333](https://github.com/sethbacon/azure-pipelines-terraform/commit/be0e3333fb0f9eec185fb0f25af5acd8bfbad550)), closes [#238](https://github.com/sethbacon/azure-pipelines-terraform/issues/238)
* unify credential-bearing HTTPS client ([9fcef2b](https://github.com/sethbacon/azure-pipelines-terraform/commit/9fcef2baeebbb10450b027140b8da65553bd8bb6)), closes [#271](https://github.com/sethbacon/azure-pipelines-terraform/issues/271) [#272](https://github.com/sethbacon/azure-pipelines-terraform/issues/272)


### Security

* add task.json restrictions to all tasks ([#245](https://github.com/sethbacon/azure-pipelines-terraform/issues/245)) ([f228362](https://github.com/sethbacon/azure-pipelines-terraform/commit/f22836224b798545c3c3cb8a1bb3320b8f416919)), closes [#235](https://github.com/sethbacon/azure-pipelines-terraform/issues/235)
* anchor OpenTofu cosign cert identity ([#251](https://github.com/sethbacon/azure-pipelines-terraform/issues/251)) ([199337e](https://github.com/sethbacon/azure-pipelines-terraform/commit/199337e001832ec7effc18c935282038e62e15cf)), closes [#233](https://github.com/sethbacon/azure-pipelines-terraform/issues/233)
* harden PolicyCheck git policy source ([#275](https://github.com/sethbacon/azure-pipelines-terraform/issues/275)) ([611dbed](https://github.com/sethbacon/azure-pipelines-terraform/commit/611dbed7e8c78300854f6c6f6af771f95f33496b)), closes [#263](https://github.com/sethbacon/azure-pipelines-terraform/issues/263) [#264](https://github.com/sethbacon/azure-pipelines-terraform/issues/264) [#265](https://github.com/sethbacon/azure-pipelines-terraform/issues/265) [#266](https://github.com/sethbacon/azure-pipelines-terraform/issues/266)
* harden registry download path ([d37478d](https://github.com/sethbacon/azure-pipelines-terraform/commit/d37478dead92037e94ec5c458e80598e7e1bef3b)), closes [#234](https://github.com/sethbacon/azure-pipelines-terraform/issues/234)
* mask secrets + harden transport in publish/drift ([#250](https://github.com/sethbacon/azure-pipelines-terraform/issues/250)) ([221c669](https://github.com/sethbacon/azure-pipelines-terraform/commit/221c669edcf03630eac1f97d0b1c2e279ce80a8f)), closes [#232](https://github.com/sethbacon/azure-pipelines-terraform/issues/232)
* validate OCI WIF identity domain URL ([#249](https://github.com/sethbacon/azure-pipelines-terraform/issues/249)) ([a2f2b9e](https://github.com/sethbacon/azure-pipelines-terraform/commit/a2f2b9e68a71b50951d57996a1515e41274fe2ff)), closes [#231](https://github.com/sethbacon/azure-pipelines-terraform/issues/231)

## [1.5.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.5.0...v1.5.1) (2026-06-24)


### Bug Fixes

* prevent publishPlanResults attachment race ([#229](https://github.com/sethbacon/azure-pipelines-terraform/issues/229)) ([4f54662](https://github.com/sethbacon/azure-pipelines-terraform/commit/4f5466271554f4fd1b26135028e81c664cb52f2c))

## [1.5.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.4.3...v1.5.0) (2026-06-22)


### Features

* require Node 24 agent runtime, bump deps ([#225](https://github.com/sethbacon/azure-pipelines-terraform/issues/225)) ([5bc2bf7](https://github.com/sethbacon/azure-pipelines-terraform/commit/5bc2bf743751419eadf910f3f18f8deb15624817))


### Documentation

* reflect Node24-only execution floor ([#227](https://github.com/sethbacon/azure-pipelines-terraform/issues/227)) ([a64eb40](https://github.com/sethbacon/azure-pipelines-terraform/commit/a64eb4004fc6fc1125377f379465d54cfa6dd848))


### Security

* pin tfx-cli 0.23.2, overrides + drop glob-exec ([#228](https://github.com/sethbacon/azure-pipelines-terraform/issues/228)) ([7fa1f31](https://github.com/sethbacon/azure-pipelines-terraform/commit/7fa1f316f9a6f8e7132a3dd20eb0072501ca71e0))

## [1.4.3](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.4.2...v1.4.3) (2026-06-22)


### Bug Fixes

* track ProviderMirror in version check and bump it ([#223](https://github.com/sethbacon/azure-pipelines-terraform/issues/223)) ([6a1bd51](https://github.com/sethbacon/azure-pipelines-terraform/commit/6a1bd510d77b34154b63e9cb0042aa80755d8430))

## [1.4.2](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.4.1...v1.4.2) (2026-06-22)


### Bug Fixes

* bump task versions to refresh ADO task cache ([#221](https://github.com/sethbacon/azure-pipelines-terraform/issues/221)) ([919f5a1](https://github.com/sethbacon/azure-pipelines-terraform/commit/919f5a19fb13ac99debcef25151ae7a8d8882ce5))

## [1.4.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.4.0...v1.4.1) (2026-06-21)


### Bug Fixes

* **deps:** bump @babel/core and js-yaml, scope dev uuid override ([#219](https://github.com/sethbacon/azure-pipelines-terraform/issues/219)) ([65cdd44](https://github.com/sethbacon/azure-pipelines-terraform/commit/65cdd446cd57c7a5b40ce1afda593211b3613087))

## [1.4.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.3.0...v1.4.0) (2026-06-20)


### Features

* add TerraformDriftReport task sharing the drift contract ([#217](https://github.com/sethbacon/azure-pipelines-terraform/issues/217)) ([c00e59a](https://github.com/sethbacon/azure-pipelines-terraform/commit/c00e59a66d1fb41402776d3d8fbae5992e1a49c6))


### Documentation

* resolve initiative-6 drifted rule; point to the GitHub twin ([#213](https://github.com/sethbacon/azure-pipelines-terraform/issues/213)) ([e719011](https://github.com/sethbacon/azure-pipelines-terraform/commit/e71901181c83cb435e31f3878f2957391d4e0cd0))


### Security

* bump undici to ^6.27.0 in TerraformInstallerV1 (GHSA-p88m-4jfj-68fv) ([#215](https://github.com/sethbacon/azure-pipelines-terraform/issues/215)) ([616d488](https://github.com/sethbacon/azure-pipelines-terraform/commit/616d488bbc60b9be74808144fa023d7c78b7ca13))

## [1.3.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.2.0...v1.3.0) (2026-06-12)


### Features

* add policy agent installer and policy check tasks ([#208](https://github.com/sethbacon/azure-pipelines-terraform/issues/208)) ([cca3774](https://github.com/sethbacon/azure-pipelines-terraform/commit/cca3774eb8a6aeac45e1faba08df8eba36908c76))

## [1.2.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.1.2...v1.2.0) (2026-05-31)


### Features

* add module publish task (HCP + private) ([#205](https://github.com/sethbacon/azure-pipelines-terraform/issues/205)) ([a2df988](https://github.com/sethbacon/azure-pipelines-terraform/commit/a2df988bbc381b71d6380632600399fb6fb2104e))

## [1.1.2](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.1.1...v1.1.2) (2026-05-29)


### Documentation

* add YAML examples reference page ([#203](https://github.com/sethbacon/azure-pipelines-terraform/issues/203)) ([f2a4e9d](https://github.com/sethbacon/azure-pipelines-terraform/commit/f2a4e9da8acfcb33c104975e0e518ef231a9bce5))

## [1.1.1](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.1.0...v1.1.1) (2026-05-28)


### Bug Fixes

* unique provider mirror task id and command arg quoting ([#201](https://github.com/sethbacon/azure-pipelines-terraform/issues/201)) ([b214bd2](https://github.com/sethbacon/azure-pipelines-terraform/commit/b214bd2c1232f4b28152ee754c494c48f38b7938))

## [1.1.0](https://github.com/sethbacon/azure-pipelines-terraform/compare/v1.0.12...v1.1.0) (2026-05-28)


### Features

* add provider mirror configuration task ([#199](https://github.com/sethbacon/azure-pipelines-terraform/issues/199)) ([dacfc9c](https://github.com/sethbacon/azure-pipelines-terraform/commit/dacfc9c288f7e0f4fd786226699e6d8fa8a9f959))

## [1.0.12] — 2026-05-22

### Fixed

- **Guard null credentials and empty GPG signatures across all provider handlers** (closes #189–#195):
  - Azure handler (#189): throw on null `SystemVssConnection` AccessToken in OIDC token refresh path instead of silently passing `null` downstream
  - OCI handler (#190): validate `privateKey` before passing to `normalizePem`; throw a clear error when it is missing from the service connection
  - GCP handler (#191): validate all three credential fields (`Issuer`, `Audience`, `PrivateKey`) before writing the JSON credentials file; error message names which fields are missing
  - `id-token-generator` (#192): validate `AccessToken` before building the `Bearer` header; surfacing an actionable error when `SystemVssConnection` is unavailable prevents opaque HTTP 401 failures across all WIF providers
  - `gpg-verifier` (#193): guard `result.signatures.length > 0` before destructuring to avoid a `TypeError` on malformed or empty `.sig` files
  - AWS handler (#194): replace misleading `!` non-null assertions with `?? ''` on `required=false` credential parameters
  - Azure handler (#195): `tenantId` in `runAzLogin` changed to `required=true`; `ARM_TENANT_ID` env var set with `?? ''` to remove false type assertion

- **Upgrade to Node 24 LTS**: Node 20 reached EOL April 2026. All CI workflows, `package.json` engine constraints, and ADO `task.json` execution targets updated to Node 24 (`Node24` added alongside `Node20_1` for backward-compatible agent fallback).

- **GitHub Actions upgrades**: `actions/setup-node` v5→v6.4.0, `sigstore/cosign-installer` v3→v4.1.2, `softprops/action-gh-release` v2→v3.0.0 (native Node 24), `actions/github-script` v7→v9.0.0, `github/codeql-action` v3→v4.36.0, `actions/upload-artifact` v7.0.0→v7.0.1.

- **Bump task Minor versions for ADO cache invalidation**: TerraformTaskV5 `5.261→5.262`, TerraformInstallerV1 `1.220→1.221`.

- **Fix cosign v4 bundle format**: `sigstore/cosign-installer` v4 dropped `--output-signature`/`--output-certificate` in favour of `--bundle`. Release workflow updated to produce a single `.vsix.bundle` artifact instead of separate `.sig` and `.pem` files.

## [1.0.11] — 2026-05-16

### Fixed

- **Bump TerraformInstallerV1 Minor to 220 for ADO cache invalidation**: the v1.0.10 fix to the registry binary download was not picked up by ADO agents because the task Minor version was not incremented. TerraformInstaller is now at `1.220.0`.

## [1.0.10] — 2026-05-16

### Fixed

- **TerraformInstallerV1 registry download no longer fails when registry returns empty sha256**: when `downloadSource: registry` is used, the installer calls the per-platform endpoint which may return an empty `sha256` field if the registry already verified the binary server-side (`sha256_verified: true`). An empty string is falsy in JavaScript, causing a spurious "missing sha256" error. The guard now only requires `download_url`; local SHA256 verification is performed when the field is non-empty and skipped (with a debug log) when it is empty.

## [1.0.9] — 2026-05-15

### Fixed

- **Bump task Minor versions to invalidate ADO distributed task cache**: Azure DevOps caches tasks by Major.Minor and only refreshes when Minor increments. The v1.0.8 fix was not served to agents because only Patch was bumped. TerraformTask now at `5.261.0`, TerraformInstaller at `1.219.0`.

## [1.0.8] — 2026-05-15

### Fixed

- **`test` command no longer requires a service connection**: previously, running `terraform test` with any provider would fail with `Input required: environmentServiceNameAWS` (or the equivalent for other providers) even when the tests didn't need cloud credentials. The service connection is now optional for the `test` command — unit/validation tests work without one, while integration tests that provision real resources can still provide a service connection and the task will configure provider auth automatically.

## [1.0.7] — 2026-05-12

### Fixed

- Remove `task.loc.json` from `TerraformInstallerV1`: the file had `"Minor": "217"` while `task.json` had `"Minor": "218"`, causing ADO to register the installer task as version `1.217.0` instead of `1.218.0`. This was the root cause of the "No task definition found" error in pipelines referencing the installer task. The file is unused (this extension does not use the ADO localization pipeline).

## [1.0.6] — 2026-05-12

### Fixed

- Reverted task ID changes from v1.0.5: the Visual Studio Marketplace `PackageValidationStep` enforces that task GUIDs cannot change across extension versions. Task IDs restored to originals (`310afe61-...` and `981E87CD-...`).
- No functional changes from v1.0.4.

## [1.0.5] — 2026-05-12 _(failed publish — do not use)_

- Attempted to change task GUIDs (`PipelineTerraformInstaller`, `PipelineTerraformTask`) to bypass an Azure DevOps org-level task catalog cache issue. Blocked by Marketplace `PackageValidationStep` validation; never successfully published.

## [1.0.4] — 2026-05-11

### Fixed

- Bump `postcss` to 8.5.14 (CVE-2026-41305, medium, dev dep — XSS in CSS stringify output)
- Bump `fast-uri` to 3.1.2 (CVE-2026-6322, high, dev dep — host confusion via percent-encoded authority)
- Bump `uuid` to 13.0.2 via `overrides` (CVE-2026-41907, medium, nested in tfx-cli — missing buffer bounds check)
- Resolve CodeQL `incomplete-url-substring-sanitization` warning in installer test by using exact hostname comparison

## [1.0.3] — 2026-05-11

### Fixed

- Extension contribution `name` paths were missing versioned subdirectory (`TerraformInstallerV1`, `TerraformTaskV5`); ADO could not locate `task.json` to register task packages, causing `No task definition found` errors in pipelines
- Replace `uuid` dependency with Node.js built-in `crypto.randomUUID()`; uuid v14 (ESM-only) broke CJS task runner; eliminates the dependency entirely from both tasks
- Update `fast-uri` to 3.1.2 in TerraformTaskV5 (dev dep, GHSA-q3j6-qgpj-74h6, GHSA-v39h-62p7-jpjc)

## [1.0.2] — 2026-05-11

### Fixed

- Task packages (`PipelineTerraformInstaller@1`, `PipelineTerraformTask@5`) failed to register in ADO distributed task service after v1.0.1 install; re-publishing forces task re-registration

## [1.0.1] — 2026-04-17

### Fixed

- Installer `requireGpgSignature` visibleRule mixed `&&` and `||` operators, which VS Marketplace validation rejects; replaced with `binary = terraform && downloadSource != registry`

## [1.0.0] — 2026-04-17

### Added

- **P6.1 · OpenTofu installer support**: new `binary` input on TerraformInstaller (`terraform` | `tofu`); resolves latest version from GitHub releases API; downloads from `github.com/opentofu/opentofu/releases`; cosign signature verification of SHA256SUMS (optional, controlled by `requireCosignVerification` input); tool cache separated by binary name
- **P6.2 · OCI Workload Identity Federation**: OIDC-based authentication for OCI provider using RFC 8693 token exchange with OCI Identity Domains; generates ephemeral RSA-2048 key pair, exchanges Azure DevOps OIDC JWT for OCI User Principal Session Token (UPST), writes synthetic OCI config for SecurityToken auth mode; new task inputs: `environmentAuthSchemeOCI`, `ociWifTenancyOcid`, `ociWifRegion`, `ociWifIdentityDomainUrl`, `ociWifClientId`

### Changed

- **P6.0 · Codebase cleanup**: freshened Terraform fallback version to 1.14.8 and OpenTofu to 1.11.6; shared `RESOURCE_ADDRESS_RE` regex across plan/apply/destroy; removed dynamic `require()` in favor of static imports; upgraded React 16 → 18 with `createRoot` API; replaced OCI PEM string-replace chain with proper `normalizePem()` function; DRY'd `commandOptions` handling with shared `buildCommandArgs` pipeline

**193 tests passing** (158 TerraformTaskV5 + 15 TerraformInstallerV1 + 20 Tab/Jest)

## [0.9.0] — 2026-04-17

### Added

- **P5.3 · Actionlint**: GitHub Actions workflow files are now linted by `actionlint` on every CI run
- **P5.4 · CodeQL**: new TypeScript static analysis workflow runs on PRs and weekly schedule
- **P5.5 · Changelog guard**: release pipeline verifies `CHANGELOG.md` has an entry matching the tag version
- **P5.6 · Draft-first release**: release pipeline creates a draft GitHub release with `.vsix` before Marketplace publish; Marketplace publish requires manual approval via `marketplace` environment; release is undrafted on success
- **P5.7 · SBOM + cosign signing**: CycloneDX SBOMs generated for V5 and Installer V1 production deps; `.vsix` signed with cosign keyless (OIDC-backed); SBOM, signature, and certificate attached to GitHub releases

### Changed

- **P5.2 · Audit level lowered**: `npm audit` threshold lowered from `high` to `moderate` for earlier advisory detection
- **P5.1 · Cross-platform CI**: V5 and Installer V1 tests now run on both `ubuntu-latest` and `windows-latest`

### Test coverage

- **P4.1 · Tab unit tests**: 20 Jest tests for `ansiToHtml` (edge cases, performance, realistic terraform output)
- **P4.2 · Environment variable tests**: tracking, re-registration, clear-all cycle
- **P4.5 · Emergency cleanup test**: verifies `clearTrackedVariables()` removes env vars
- **P4.6 · Unknown provider test**: `ParentCommandHandler` rejects invalid provider
- **P4.7 · Coverage reporting**: nyc integration with 75/70/75 thresholds (stmts/branches/functions)
- **P4.8 · Lint extends to Tests/**: ESLint now covers `Tests/` directory with relaxed rules

**186 tests passing** (154 TerraformTaskV5 + 12 TerraformInstallerV1 + 20 Tab/Jest)

## [0.8.0] — 2026-04-17

### Security

- **P3.1 · Strict GPG verification**: new `requireGpgSignature` boolean input on TerraformInstaller (default `true` for HashiCorp source). When enabled, missing `.sig` files are a hard failure instead of a warning
- **P3.3 · Fail-closed auth scheme validation**: AWS and GCP handlers now validate `environmentAuthSchemeAWS`/`environmentAuthSchemeGCP` against `["ServiceConnection", "WorkloadIdentityFederation"]` and throw on unknown values — matches the existing AzureRM strict pattern
- **P3.4 · Secure temp file writes**: new shared `writeSecretFile()` helper (`secure-temp.ts`) writes credential files with `mode: 0o600` and verifies permissions; Windows ACL fallback. Used by AWS, GCP, and OCI OIDC token/key file writes
- **P3.7 · Stricter provider detection**: `warnIfMultipleProviders()` now uses anchored regex patterns (`provider[.*/aws]`) instead of substring `.includes()`, eliminating false positives from modules named like `my-aws-helper`

### Added

- **P3.2 · Plan tab hardening**: `ansiToHtml()` rewritten as a state machine that tracks open `<span>` tags to guarantee balanced HTML. Multi-code SGR sequences fully processed. 2 MB render cap — oversized attachments show a "Download raw output" blob-URL link instead of freezing the browser
- **P3.5 · Emergency cleanup hooks**: `uncaughtException` and `unhandledRejection` process handlers call credential cleanup and `tasks.setResult(Failed)` before exiting

### Changed

- **P3.6 · Set-based env var tracking**: `EnvironmentVariableHelper.trackedVariables` switched from `string[]` to `Set<string>` for idempotent re-registration and cleaner cleanup

**162 tests passing** (150 TerraformTaskV5 + 12 TerraformInstallerV1)

## [0.7.2] — 2026-04-17

### Fixed

- **Installer**: detect 32-bit x86 agents via `os.arch() === "ia32"` (Node's actual value) in addition to the previously-matched `x32`; `ia32` path was unreachable before
- **task.json**: rename the `fileName` input on the `show` and `custom` commands to `filename` to match `tasks.getInput("filename")` in the handler. `show`/`custom` → file had silently produced no output file because the input name mismatched; matching Strings entries also renamed (#101)
- **task.json**: correct the `backendAzureRmUseCliFlagsForAuthentication` help text — schema default is `false`, not `true`; help now matches the default

### Documentation

- New `docs/migration-from-ms-devlabs.md`: task rename table, service-connection type renames, side-by-side install, input-rename notes
- README: command table now lists all **16** supported commands (added `import`, `forceunlock`, `refresh`); OCI providers row notes WIF is not yet supported; Differences-from-DevLabs table updated from 13 to 16 commands; link added to migration guide
- CONTRIBUTING: new **Terraform Plan Tab** section covering `src/tab/` layout, the `build:release` flow, webpack bundling, and the `package:self` private-publish loop
- `docs/troubleshooting.md`: document Azure auth-scheme case-insensitivity plus the AWS/GCP exact-match gotcha; clarify OIDC federated-token 30s-per-attempt timeout and 3-attempt retry; expand the multi-provider warning section (including the known substring false-positive)
- New `docs/roadmap.md`: 7-phase plan for April 2026 codebase review — correctness, docs drift, security hardening, test backfill, CI/CD hardening, architecture improvements, observability

### Chore

- Add `tsconfig.tsbuildinfo` to `.gitignore` and untrack the two previously-committed `tsconfig.tsbuildinfo` files
- Delete stale `IMPLEMENTATION_PLAN.md`

### Security

- Override `serialize-javascript` → `^7.0.0` (was 6.0.2 via mocha) — fixes RCE via `RegExp.flags` (high) and CPU exhaustion DoS (moderate) in both V5 and InstallerV1
- Override `diff` → `^8.0.3` (was 7.x via mocha) — fixes low-severity ReDoS advisory
- Bump `follow-redirects` via `npm audit fix` — fixes auth header leak on cross-domain redirects (moderate)
- Regenerate Tests lockfile to purge ghost `nock` → `lodash.set@4.3.2` dependency (prototype pollution, high)

## [0.7.1] — 2026-04-13

### Security

- **Secret masking**: `AWS_SECRET_ACCESS_KEY`, `ARM_OIDC_TOKEN`, `ARM_OIDC_REQUEST_TOKEN`, `ARM_CLIENT_SECRET`, and `TF_TOKEN_app_terraform_io` are now explicitly registered via `tasks.setSecret()` when set as environment variables — the `isSecret: true` flag was missing from all provider handler calls, risking accidental log exposure
- **`binaryName` input validation**: restrict accepted values to `terraform`, `tofu`, `terragrunt` — prevents arbitrary binary execution from pipeline task input

### Added

- `.github/CODEOWNERS` — `@sethbacon` owns all files; `.github/`, `configs/`, and `azure-devops-extension.json` require explicit owner review
- `.github/dependabot.yml` — weekly automated dependency updates for GitHub Actions and npm (TerraformTaskV5, TerraformInstallerV1, root)

### Changed

- `THIRD_PARTY_NOTICES.md`: add language tag to fenced code blocks

## [0.7.0] — 2026-04-09

### Added

- **Terraform Plan tab** in pipeline build results — displays plan output with ANSI color rendering, accessible from the build results view when the task is used
- **`publishPlanResults` input** on the `plan` command — set a plan name (e.g. `production`) to publish plan output as a pipeline attachment visible in the Terraform Plan tab
- Multi-plan selector dropdown when multiple plan steps publish results in the same pipeline run
- `THIRD_PARTY_NOTICES.md` — attribution for jason-johnson/azure-pipelines-tasks-terraform and JaydenMaalouf/azure-pipelines-terraform-output reference implementations
- New devDependencies: `azure-devops-extension-sdk`, `azure-devops-extension-api`, `react`, `react-dom`, `ts-loader`, `style-loader`, `css-loader`
- Tab webpack entry point with TypeScript and CSS loader support
- 1 new test: plan with `publishPlanResults` attachment publishing — **148 tests passing**

### Changed

- `azure-devops-extension.json`: added `terraform-plan-tab` build-results-tab contribution with `supportsTasks` filtering to V5 task GUID
- `webpack.config.js`: added tab entry point and `index.html` copy rule
- `plan()` method captures stdout via `execWithStdoutCapture` when `publishPlanResults` is set, writes to temp file, and publishes as `terraform-plan-results` attachment

## [0.6.1] — 2026-04-09

### Security

- **GPG signature verification**: HashiCorp downloads now verify `SHA256SUMS.sig` against embedded GPG public key (key ID `34365D9472D7468F`) before trusting SHA256 checksums — closes the #1 HIGH security finding across all code reviews
- Hard fail if `.sig` file is present but signature verification fails; graceful degradation if `.sig` unavailable (custom mirrors)
- InstallerV1 ESLint parity: enforce `no-floating-promises` and `return-await` as errors (matches V5)
- Fix floating promise in InstallerV1 entry point (`run()` → `void run()`)

### Added

- **`refresh` command** — dedicated drift detection with full provider auth, var-file, target, parallelism, secure var file, and terraform variables support
- **`varFile` multiline input** — first-class `-var-file` support (one path per line), visible for plan/apply/destroy/import/refresh
- **`targetResources` multiline input** — first-class `-target` support (one address per line), visible for plan/apply/destroy/refresh
- `openpgp@^6.0.1` dependency for OpenPGP detached signature verification
- `gpg-verifier.ts` module with `verifyGpgSignature()` function
- `hashicorp-gpg-key.ts` with embedded HashiCorp GPG public key
- `fetchBuffer()` in `http-client.ts` for binary content downloads
- `parseSha256()` extracted as pure function for testability
- Input validation: target resource addresses validated against Terraform address regex; parallelism validated as positive integer; replace address validated
- 8 new tests: refresh (2), var-file (1), target (1), GPG verification (3), total **158 tests** (147 V5 + 11 InstallerV1)

### Changed

- V5 TypeScript target upgraded from ES6 to ES2020 (Node 20 supports ES2022+)
- Both tasks now declare `engines.node >= 20` in `package.json`
- Refactor `appendTerraformVariables()` from string interpolation to `ToolRunner.arg()` for proper shell escaping
- `warnIfMultipleProviders()` now catches errors internally (non-fatal)
- `downloadZipFromHashiCorp()` fetches full SHA256SUMS content, verifies GPG signature, then parses hash
- GPG verifier mocked in all 8 existing installer tests to prevent openpgp module interference

### Fixed

- Fix double-space in JSON plan command options string
- Update 4 existing terraform variables test mocks for new `-var` arg ordering

## [0.5.2] — 2026-04-08

### Security

- Add output redaction warnings for sensitive Terraform plan data (`warnIfSensitiveOutputs`)
- Fix OCI private key chmod: platform-aware error handling (throws on Linux/macOS, skips gracefully on Windows)
- Strengthen OCI PAR URL validation: `new URL()` parsing plus expanded forbidden template patterns (`${`, `%{`, `$((`, backtick)
- Add exponential backoff retry logic to OIDC token requests (3 attempts, 200ms initial backoff)
- Mark secret environment variables with `tasks.setSecret()` via new `isSecret` parameter on `setEnvironmentVariable()`

### Added

- `terraformVariables` multiline input for direct `-var` support on plan, apply, destroy, and import commands
- Detect destroy changes in JSON plan output: sets `destroyChangesPresent` pipeline variable and emits warning
- Code coverage enforcement via `nyc` with thresholds: 75% lines/functions, 70% branches
- Troubleshooting guide (`docs/troubleshooting.md`) covering auth, terraform, installer, and agent issues
- New test coverage: import command, force-unlock command, OCI parity (6 tests), terraform variables, parallelism, lockfile-readonly, fmt diff, test filter/junit, show-to-file JSON with sensitive output detection — **143 tests passing**

### Changed

- CI Node.js version updated from 18 to 20 LTS
- ESLint rules escalated from warnings to errors; added `no-floating-promises` and `return-await`
- ESLint configs exclude `**/*.mjs` from type-checked linting
- Enhanced `task.json` help text with code examples and Terraform CLI docs links
- `.gitignore` updated to exclude `.nyc_output/` and `coverage/` directories

### Fixed

- Fix floating promise in `index.ts` (`run()` → `void run()`)
- Fix `return-await` lint violations across base handler and id-token-generator
## [0.5.1] — 2026-04-08

### Security

- Upgrade `azure-pipelines-task-lib` from `^4.1.0` to `^5.2.8` in both V5 and InstallerV1 — fixes minimatch ReDoS vulnerabilities (GHSA-3ppc-4f35-3m26, GHSA-7r86-cg39-jmmj, GHSA-23c5-xmqv-rm74)

### Fixed

- CI audit now uses `--omit=dev` and fails on production vulnerabilities instead of silently continuing
- Set `FORCE_JAVASCRIPT_ACTIONS_TO_NODE24` on release workflow to address Node.js 20 deprecation in `softprops/action-gh-release`
- Fix lint warnings: `let` → `const` in import command, eslint-disable for untyped securefiles-common require

## [0.5.0] — 2026-04-08

### Security

- Move credential temp files (AWS OIDC tokens, GCP credentials JSON, GCP WIF credentials, OCI key files) from working directory to `os.tmpdir()` — prevents accidental commit and reduces exposure window
- Add `.gitignore` patterns for credential file types (`credentials-*.json`, `gcp-wif-credentials-*.json`, `keyfile-*.pem`, `*.jwt`, `config-*.tf`, `output-*.json`, `.env`)
- Restrict OCI config file permissions with `fs.chmodSync(path, 0o600)` after write
- Change `backendHCPToken` input type from `string` to `password` for log masking

### Added

- **Backend WIF for AWS S3**: `backendAuthSchemeAWS` picker with `backendAWSRoleArn`, `backendAWSRegion`, `backendAWSSessionName` inputs — OIDC authentication for S3 backend during `init`
- **Backend WIF for GCP GCS**: `backendAuthSchemeGCP` picker with `backendGCPProjectNumber`, `backendGCPWorkloadIdentityPoolId`, `backendGCPWorkloadIdentityProviderId`, `backendGCPServiceAccountEmail` inputs — OIDC authentication for GCS backend during `init`
- **Secure variables file**: `secureVarsFile` input (type `secureFile`) for plan/apply/destroy/import — downloads `.tfvars` from ADO Secure Files library and passes as `-var-file=<path>` with automatic cleanup
- **Az login integration**: `runAzLogin` boolean for AzureRM provider — runs `az login` using service connection credentials (WIF/ServicePrincipal/MSI) before terraform commands for local-exec provisioners and external data sources
- **OpenTofu support**: `binaryName` picker (terraform/tofu) — all commands and provider detection use the selected binary
- **Import command**: `terraform import` with `importAddress` and `importId` inputs
- **Force-unlock command**: `terraform force-unlock` with `lockId` input
- Auto-set pipeline variables from `terraform output` as `TF_OUT_<key>` (sensitive outputs marked as secrets)
- Destroy change detection: `destroyChangesPresent` output variable set when `terraform show -json` contains resource deletions
- Implement previously-unused inputs: `refreshOnly` (plan/apply), `lockfileReadonly` (init), `parallelism` (plan/apply/destroy), `testJunitXmlPath` and `testFilter` (test), `fmtDiff` (fmt)
- Process signal handlers (`SIGTERM`/`SIGINT`) for emergency credential cleanup
- `outputTo` now visible for `custom` command (was only `show`)

### Changed

- **Installer modernization**: Replace `node-fetch` v2 + `https-proxy-agent` v5 with built-in `fetch()` + `undici.ProxyAgent`; extract mockable `http-client.ts` module
- Add `azure-pipelines-tasks-securefiles-common` dependency for Secure Files support
- Extract 7+ helper methods in base handler to reduce code duplication (`getWorkingDirectory`, `getServiceName`, `createAuthCommand`, `createBaseCommand`, `ensureAutoApprove`, `prependReplaceFlag`, `prependRefreshOnly`, `appendParallelism`, `appendSecureVarFile`)
- AWS backend credentials now use environment variables (`AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`) instead of `-backend-config` CLI args
- Update error message for tool-not-found to mention both terraform and tofu

### Fixed

- Update all GCP init test mocks to use `os.tmpdir()` credential paths
- Update all AWS init test mocks to remove exposed access_key/secret_key from exec strings
- Update all installer test mocks from `node-fetch` to `./http-client` module mocks

**134 tests passing** (126 TerraformTaskV5 + 8 TerraformInstallerV1)

## [0.4.1] — 2026-04-07

### Fixed

- Make `npm audit` CI step non-blocking (`continue-on-error`) — pre-existing `azure-pipelines-task-lib` vulnerability in `minimatch` requires a breaking upgrade to resolve

## [0.4.0] — 2026-04-07

### Security

- Mask GCP private key with `tasks.setSecret()` for log masking parity with OCI/AWS/HCP (#60)
- Validate OCI PAR URL: require HTTPS scheme, reject HCL interpolation sequences `${` / `%{` (#61)
- Set file permissions `0o600` on all credential temp files — PEM keys, JSON credentials, JWT tokens (#62)
- Throw error on unrecognized Azure auth scheme instead of silent ServicePrincipal fallback (#63)

### Changed

- Drop Node16 execution target from both tasks; Node20 is now the sole target (#67)

### Fixed

- Add `showFilePath` and `customFilePath` to `task.json` `outputVariables` for ADO UI discoverability (#65)

### Added

- `npm audit --audit-level=high` CI step for dependency vulnerability scanning (#64)
- Version consistency check script (`scripts/check-versions.js`) and CI job (#68)
- Test command coverage for AWS, GCP, OCI providers; custom command coverage for AWS (#66)
- Document standard test helper pattern in CONTRIBUTING.md (#69)

## [0.3.3] — 2026-04-07

### Fixed

- Replace `execSync` with `execAsync` for file output in `show()`, `output()`, `custom()`, and `warnIfMultipleProviders()` (#46)

### Changed

- Migrate 117 L0 test handler files to shared `runCommand()` helper, reducing ~1,600 lines of boilerplate (#44)

### Added

- OCI validate, show-to-console, and output test coverage (#45)

## [0.3.2] — 2026-04-07

### Security

- Mask OCI private key with `tasks.setSecret()` before processing (#30)
- Add OIDC URL guard (`SYSTEM_OIDCREQUESTURI` check) and error handling to `id-token-generator.ts` (#31, #32)
- Escape backslash and double-quote characters in OCI PAR URLs before embedding in generated HCL backend config (#42)

### Fixed

- Rewrite `id-token-generator.ts`: proper error handling for fetch, HTTP status checks, response validation (#31, #32)
- Add runtime validation for external JSON responses in installer (`fetchJson` guard) (#40)
- Use `tasks.loc()` for non-localized log string in installer (#39)
- Extract hardcoded fallback Terraform version to `FALLBACK_TERRAFORM_VERSION` constant (#38)
- Defer proxy config evaluation to download time in installer (#47)
- Mirror SHA256 skip now uses `tasks.warning()` instead of `console.warn()` (#33)

### Changed

- Upgrade `uuid` from v3 (`^3.4.0`) to v9 (`^9.0.1`), `@types/uuid` to `^9.0.8` across V5 and InstallerV1 (#35)
- Replace all loose equality (`==`, `!=`) with strict equality (`===`, `!==`) or truthiness checks (#36)
- Replace `var` declarations with `const`/`let` throughout (#37)
- Extract duplicated backend config loop from provider handlers into `BaseTerraformCommandHandler.applyBackendConfig()` (#41)
- Make `warnIfMultipleProviders()` async (#43)
- Resolve all 61 ESLint warnings: `prefer-const`, unused params (`_` prefix convention), unused imports
- Add `argsIgnorePattern`/`varsIgnorePattern` to ESLint `no-unused-vars` rule
- Delete `src/types.d.ts` ambient declaration shim (no longer needed with uuid v9)
- Update all 18 test mock registrations from `uuid/v4` to `uuid` module

### Chore

- Sync InstallerV1 `task.loc.json` with `task.json` (matching id, name, author, execution targets) (#34)

---

## [0.3.1] — 2026-04-07

### Refactored

- Replace `(handler as any)[command]()` dynamic dispatch with typed `executeCommand()` method on `BaseTerraformCommandHandler`; `parent-handler.ts` now calls `handler.executeCommand(command)` with no unsafe cast
- Remove `VALID_COMMANDS` whitelist array from `parent-handler.ts` — the dispatch map in `executeCommand()` IS the whitelist
- Standardize all provider handlers (AWS, GCP, OCI) to use `EnvironmentVariableHelper.setEnvironmentVariable()` instead of direct `process.env` assignment, consistent with the Azure handler
- Replace `var` with `const`/`let` throughout `azure-terraform-command-handler.ts`
- Type `TerraformToolHandler` constructor parameter from `any` to `typeof import('azure-pipelines-task-lib/task')`
- Wrap switch case blocks in braces in `azure-terraform-command-handler.ts` to satisfy `no-case-declarations` ESLint rule

### Dependencies

- Migrate ESLint 8 (`.eslintrc.json`) → ESLint 9 flat config (`eslint.config.mjs`) with `typescript-eslint@8` in both TerraformTaskV5 and TerraformInstallerV1
- Update CI lint step to drop `--ext .ts` flag (ESLint 9 uses config-based file filtering)
- Remove dead devDependencies: `@types/q` from TerraformTaskV5 and TerraformInstallerV1; `nock` from TerraformTaskV5 Tests
- Add `uuid@^9.0.1` as a direct dependency in TerraformTaskV5
- Regenerate `package-lock.json` for both tasks (lockfileVersion 3)

### Fixed

- Update TerraformInstallerV1 tests to use `runAsync()` — sync `run()` was removed in `azure-pipelines-task-lib@4.x`

### Tests

- Add 15 new test cases; total **117 tests passing (TerraformTaskV5)**
  - ShowTests: AWS show (console), GCP show (console)
  - OutputTests: AWS output, GCP output
  - WorkspaceTests: workspace new, workspace delete, workspace show
  - StateTests: state show, state mv, state rm, state pull
  - ApplyTests: AWS WIF apply, GCP WIF apply
  - DestroyTests: AWS WIF destroy, GCP WIF destroy

### Removed

- Delete TerraformTaskV1, V2, V3, V4 task directories
- Delete TerraformInstallerV0 task directory
- Delete Microsoft-internal `.azure-pipelines/` CI files (unusable from fork)

---

## [0.3.0] — 2026-04-06

### Security

- Mask AWS backend credentials with `tasks.setSecret()` (access_key, secret_key)
- Mask Azure ARM_CLIENT_SECRET with `tasks.setSecret()` for ServicePrincipal auth
- Mask HCP API token with `tasks.setSecret()`
- Register OCI private key file and generated .tf config for temp file cleanup
- Fix proxy URL construction in installer using `URL` class (prevents malformed URLs with special characters)

### Fixed

- Fix GCP backend prefix: treat `backendGCPPrefix` as optional (no longer crashes when omitted)
- Fix output/show/custom file paths to resolve relative to `workingDirectory` instead of `process.cwd()`
- Fix `azure-devops-extension.json`: correct `"Tags"` → `"tags"` (marketplace schema), fix `"aws-enpoint-type"` typo
- Fix OCI handler typo `tfConfigyFilePath` → `tfConfigFilePath`
- Add missing `TerraformPlanFailed` localization key to task.json

### Added

- OCI provider tests: init, plan, apply, destroy
- Backend decoupling test: S3 backend with AzureRM provider
- ESLint configuration and CI lint step for V5 and InstallerV1
- ESLint devDependencies (`eslint`, `@typescript-eslint/parser`, `@typescript-eslint/eslint-plugin`)

### Changed

- Bump TypeScript from `^4.0.0` to `^5.0.0` in V5 and InstallerV1
- Bump `@types/node` to `^20.11.0`, `@types/mocha` to `^10.0.0` in V5 and InstallerV1
- Remove Node10 execution target from V5 and InstallerV1 task.json (Node16 + Node20_1 remain)
- Remove dead `del` dependency and unused `compareVersions()` method from base handler
- Replace `const fs = require('fs')` with `import fs = require('fs')` in base handler
- Update `author` to `sethbacon` and `helpMarkDown` to GitHub URL in task.json files
- Add `optimization.minimize: false` and `performance.hints: false` to webpack config
- Exclude `tsconfig*.json` and `.eslintrc.json` from webpack VSIX copy
- Rewrite `overview.md` to document fork capabilities

### Documentation

- Review and fix all markdown documentation for correctness
- Add implementation status to initiative docs (1, 2, 3 all marked COMPLETED)
- Update CLAUDE.md: fix Node10 reference, add missing commands, fix test description
- Fix CONTRIBUTING.md: correct test command description, add InstallerV1 test info
- Fix overview.md: correct backendType default behavior description
- Fix InstallerV1 README: update support links, fix typos, fix markdown formatting
- Fix V5 README: replace Microsoft aka.ms link with fork documentation link
- Update initiative-3: mark HCP as completed, note generic/local handler routing

### Removed

- Delete empty `temp.js` artifact from repo root
- Delete orphaned `L0CompareVersions.ts` test file (method was removed)

**102 tests passing (TerraformTaskV5)**

---

## [0.2.3] — 2026-03-22

### Documentation

- Rewrote README from scratch: fork identity, task reference (`PipelineTerraformInstaller@1`, `PipelineTerraformTask@5`), all 13 commands, all 7 `backendType` options, provider/auth table, service connection types, WIF quick-reference YAML, differences-from-MS-DevLabs comparison table
- Replaced SECURITY.md with GitHub Security Advisory guidance (removed Microsoft MSRC contact)
- Updated SUPPORT.md: removed Microsoft references, retained GitHub Issues guidance
- Replaced CODE_OF_CONDUCT.md with Contributor Covenant v2.1 (removed Microsoft OSS CoC)

---

## [0.2.1] — 2026-03-18

### Fixed
- Reverted task GUIDs to original values for marketplace compatibility (marketplace enforces GUID consistency across extension versions)
- Fixed task name consistency across V1-V4 versions (all now use `PipelineTerraformTask`)

---

## [0.2.0] - 2026-03-18

### Breaking Changes

- **Task rename for side-by-side install**: Tasks renamed to `PipelineTerraformTask` and `PipelineTerraformInstaller` with new unique GUIDs. Pipeline YAML references must change to `PipelineTerraformTask@5` and `PipelineTerraformInstaller@1`. This allows coexistence with the original MS DevLabs extension.

### Security

- **Credential debug logging removed** (HIGH): `environment-variables.ts` no longer logs secret values in `tasks.debug()` output
- **Command whitelist added** (MEDIUM): `parent-handler.ts` validates commands against a static whitelist before dynamic dispatch
- **SHA256 verification for HashiCorp downloads**: Installer now fetches and verifies `SHA256SUMS` for HashiCorp and mirror downloads (registry already had this)
- **AWS secrets registered for masking**: `tasks.setSecret()` called on AWS secret access key to prevent pipeline log exposure
- **Temp credential file cleanup**: OIDC token files and GCP credential JSON files are now deleted after terraform execution via `cleanupTempFiles()` in a `finally` block
- **GCP credentials built with JSON.stringify**: Replaced unsafe template literal with `JSON.stringify()` for service account JSON construction
- **URL-encoded serviceConnectionId**: `id-token-generator.ts` uses `encodeURIComponent()` for the OIDC request URL
- **chmod 755**: Installer binary permissions changed from `777` to `755`
- **Error handling hardened**: `index.ts` properly extracts error messages with `instanceof Error` check

### Added

- **HCP Terraform Cloud backend**: New `backendType: hcp` with `backendHCPToken`, `backendHCPOrganization`, `backendHCPWorkspace` inputs
- **InstallerV1 test suite** (8 tests): HashiCorp latest/specific version, cached install, registry download, mirror download, insecure URL rejection, SHA256 mismatch, invalid version
- **V5 command tests** (5 tests): show (console + file), output, custom, terraform test command
- **Test helper factory**: `Tests/test-helpers.ts` and `Tests/test-l0-helpers.ts` reduce boilerplate for new tests
- **Strict TypeScript**: Both V5 and InstallerV1 compile with `strict: true`, `noImplicitReturns`, `noFallthroughCasesInSwitch`
- **Type declaration** for `uuid/v4` module (`src/types.d.ts`)
- **Split tsconfig**: `tsconfig.json` (strict, src only) and `tsconfig.tests.json` (relaxed, includes tests) for each task

### Fixed

- **Return type bugs**: `show()`, `output()`, `custom()` methods now correctly return `commandOutput.code` (number) instead of the full `IExecSyncResult` object
- **Missing default case**: `getServiceProviderNameFromProviderInput()` now throws for unknown providers instead of returning `undefined`
- **Invalid outputTo handling**: `show()` and `custom()` throw descriptive errors instead of silently returning `undefined`

---

## [0.1.0] - 2026-03-07

First published release of the `sethbacon.pipeline-tasks-terraform` fork.

### Added

#### Foundation (Part 0)

- CI workflow (`.github/workflows/unit-test.yml`): `actions/checkout@v4`, `actions/setup-node@v4` pinned to Node 18 LTS, removed legacy V4 job, added TerraformInstallerV1 build job
- Release workflow (`.github/workflows/release.yml`): semver-tag-triggered, guards tag is on `main`, runs CI, packages `.vsix`, publishes to VS Marketplace, creates GitHub Release
- `configs/release.json`: release manifest override for `sethbacon` publisher
- `CHANGELOG.md`, `CLAUDE.md`, `CONTRIBUTING.md`: project documentation
- `docs/initiatives/`: initiative planning documents
- `docs/setup/aws-wif-setup.md`, `docs/setup/gcp-wif-setup.md`: Workload Identity Federation setup guides

#### Initiative 2: Complete CLI Coverage (TerraformTaskV5)

- `workspace` command with `workspaceSubCommand` (new/select/list/delete/show) and `workspaceName` inputs
- `state` command with `stateSubCommand` (list/pull/push/mv/rm/show) and `stateAddress` inputs
- `fmt` command with `fmtCheck` (fail if formatting needed) and `fmtRecursive` inputs
- `get` command for Terraform module download
- `-replace` flag input on `plan` and `apply` (`replaceAddress`) as the modern replacement for the deprecated `taint` command
- Tests for all new commands (WorkspaceTests, StateTests, FmtTests, GetTests, plan/apply with -replace)

#### Initiative 3: Workload Identity Federation for AWS and GCP (TerraformTaskV5)

- AWS WIF support: `environmentAuthSchemeAWS` (ServiceConnection / WorkloadIdentityFederation), `awsRoleArn`, `awsRegion`, `awsSessionName` inputs; writes OIDC JWT to temp file, sets `AWS_ROLE_ARN` + `AWS_WEB_IDENTITY_TOKEN_FILE`
- GCP WIF support: `environmentAuthSchemeGCP` (ServiceConnection / WorkloadIdentityFederation), `gcpProjectNumber`, `gcpWorkloadIdentityPoolId`, `gcpWorkloadIdentityProviderId`, `gcpServiceAccountEmail` inputs; builds external account credentials JSON for `GOOGLE_CREDENTIALS`
- Backend/provider decoupling: new `backendType` input (`azurerm`/`s3`/`gcs`/`oci`/`generic`/`local`) — for `init`, backend type selects the handler independently of the deployment `provider`
- Generic backend handler (`TerraformCommandHandlerGeneric`): `backendConfigFile` and `backendConfigArgs` (key=value lines) inputs passed as `-backend-config` flags to `terraform init`
- Backwards-compatible: existing pipelines without `backendType` continue to work (falls back to `provider`)
- Tests for generic init, AWS WIF plan, GCP WIF plan (92 total tests passing)

### Changed

- Extension manifest: publisher `sethbacon`, id `pipeline-tasks-terraform`, name `Pipeline Tasks for Terraform`
- Service endpoint type names made globally unique: `PTTAWSServiceEndpoint`, `PTTGoogleCloudServiceEndpoint`, `PTTOCIServiceEndpoint`
- Upgraded `tfx-cli` from `0.16.0` to `0.23.1`
- `parent-handler.ts`: routing decoupled for init (backend) vs. other commands (provider); added Generic/Local handler
- TerraformTaskV5 mocha upgraded to `^11.2.0` for Node 25 compatibility
- `visibleRule` expressions simplified to supported syntax (no `||` or parentheses)

---

## Fork History

This project is a fork of [azure-pipelines-terraform](https://github.com/microsoft/azure-pipelines-terraform) by Microsoft DevLabs (MIT License). The original extension was published as `ms-devlabs.custom-terraform-tasks`. Version history prior to this fork is maintained in the upstream repository.
