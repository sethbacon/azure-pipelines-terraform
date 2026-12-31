import * as assert from 'assert';
import * as ttm from 'azure-pipelines-task-lib/mock-test';
import * as path from 'path';

// Direct unit tests for the http-client timeout guard.
import './HttpClientL0';
// Direct unit tests for the shared bounded-backoff retry helper (retry.ts), which
// the http-client withRetry now delegates to (#645).
import './RetryL0';
// Direct unit tests for the checksum/platform helpers.
import './InstallerHelpersL0';
// Direct unit tests for the registry download-host allowlist.
import './RegistryAllowedHostsL0';
// Direct unit tests for the shared registry-version-resolver module (#681).
import './RegistryVersionResolverL0';
// Direct unit tests for the shared url-secret-redaction module (#776).
import './UrlSecretRedactionL0';
// Table-driven: what a cache hit that has to be verified again does with each kind of
// answer, and the rule that decides it (fetch-errors.ts).
import './CacheRecheckL0';
import './CacheContentsL0';
import './CacheTrustL0';
import './FetchErrorsL0';

// Table-driven class test for the egress-authorization defect class
// (#161/#191/#200/#201, sibling azure-pipelines-packer #161). Imported for its
// side effect of registering the suite.
import './EgressAuthorizationL0';
// End-to-end coverage for index.ts's SIGTERM/SIGINT/uncaughtException/
// unhandledRejection registration (#1113).
import './SignalHandlerL0';

/**
 * True when `message` names `host` as a whole token.
 *
 * These are task error messages, not URLs, so they cannot be anchor-matched
 * end to end. Split into host-shaped tokens and compare for exact equality:
 * a substring or unanchored-regex test would also accept
 * `evilregistry.example.com` and `registry.example.com.evil.net`.
 */
function messageNamesHost(message: string, host: string): boolean {
  return message
    .split(/[^\w.-]+/)
    .map(token => token.replace(/^[.-]+|[.-]+$/g, ''))
    .includes(host);
}

describe('TerraformDocsInstaller Test Suite', function () {

  before(() => {
    delete process.env.NODE_OPTIONS;
    (ttm.MockTestRunner.prototype as unknown as { getNodePath: () => string }).getNodePath = function () {
      return process.execPath;
    };
  });

  after(() => { });

  function runValidations(validator: () => void, tr: ttm.MockTestRunner) {
    try {
      validator();
    } catch (error) {
      console.log("STDERR", tr.stderr);
      console.log("STDOUT", tr.stdout);
      throw error;
    }
  }

  function expectSuccess(file: string) {
    it(file, async () => {
      const tp = path.join(__dirname, `${file}.js`);
      const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
      await tr.runAsync();
      runValidations(() => {
        assert(tr.succeeded, 'task should have succeeded');
        assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
      }, tr);
    });
  }

  function expectFailure(file: string, reason: string) {
    it(file, async () => {
      const tp = path.join(__dirname, `${file}.js`);
      const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
      await tr.runAsync();
      runValidations(() => {
        assert(tr.failed, 'task should have failed');
        assert(tr.errorIssues.some((e) => e.includes(reason)), `should fail with "${reason}". errors: ${tr.errorIssues}`);
      }, tr);
    });
  }

  // --- Success cases ---
    // #189: the two scenarios below point the mock runner at ../src/index.js
    // itself, not at the RunInstaller.js re-implementation, so the declared
    // task.json execution entry point is exercised (and measured — it is no
    // longer excluded in .nycrc.json) on both its success and its fail-closed path.
  it('EntryPointInstallSuccess', async () => {
      const tr = new ttm.MockTestRunner(path.join(__dirname, 'EntryPointInstallSuccess.js'));
      await tr.runAsync();
      runValidations(() => {
          assert.ok(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
          assert.ok(
              tr.stdout.includes('EntryPoint test: prependPath(' + path.join(path.sep + 'opt', 'hostedtoolcache', 'terraform-docs', '0.19.0', 'x64') + ')'),
              'src/index.ts must prepend the install directory to PATH when PATH does not already start with it. stdout: ' + tr.stdout
          );
          assert.ok(
              tr.stdout.includes('terraform-docs version v0.19.0'),
              'src/index.ts must run the post-install `terraform-docs version` verification. stdout: ' + tr.stdout
          );
      }, tr);
  });

  it('EntryPointVersionLoggingCommandsBlocked — logging commands in `terraform-docs version` output never reach the agent', async () => {
    const tr = new ttm.MockTestRunner(path.join(__dirname, 'EntryPointVersionLoggingCommandsBlocked.js'));
    await tr.runAsync();
    runValidations(() => {
      assert.ok(tr.succeeded, 'an injected task.complete must not fail the install. errors: ' + tr.errorIssues);
      assert.strictEqual(tr.warningIssues.length, 0, 'an injected task.issue must not raise a warning: ' + tr.warningIssues);
      for (const marker of [/^##vso\[task\.setvariable variable=injected/m, /^##vso\[task\.issue type=warning;\]injected/m, /^##vso\[task\.complete result=Failed;\]injected/m]) {
        assert.ok(!marker.test(tr.stdout), marker + ' reached the agent unfiltered');
      }
      assert.ok(tr.stdout.includes('##_vso[task.setvariable variable=injected]pwned'), 'the line stays visible in the log, neutralized');
    }, tr);
  });

  it('EntryPointVerifyFail', async () => {
      const tr = new ttm.MockTestRunner(path.join(__dirname, 'EntryPointVerifyFail.js'));
      await tr.runAsync();
      runValidations(() => {
          assert.ok(tr.failed, 'src/index.ts must fail closed when the post-install verification fails');
          assert.ok(tr.errorIssues.some((e) => e.includes('failed with return code: 1')), 'should fail with "failed with return code: 1". errors: ' + tr.errorIssues);
      }, tr);
  });

  expectSuccess('OfficialSuccess');
  expectSuccess('LatestSuccess');
  expectSuccess('RegistrySuccess');
  expectSuccess('MirrorSuccess');
  // #799: a private-IP mirror host explicitly pinned via mirrorAllowedHosts is
  // accepted (the air-gapped escape hatch), not refused by the default baseline.
  expectSuccess('MirrorAllowedHostAccept');

  it('OfficialChecksumSkip warns when the sha256sum is unavailable', async () => {
    const tp = path.join(__dirname, 'OfficialChecksumSkip.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();
    runValidations(() => {
      assert(tr.succeeded, 'task should have succeeded');
      assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
      assert(tr.stdout.includes('verification skipped'), 'should warn that SHA256 verification was skipped');
    }, tr);
  });

  // --- Cache-hit re-verification (#496): a version cached by a possibly-earlier
  // job is re-verified against a local integrity marker recorded at the original
  // verified download, rather than trusted unconditionally on every cache hit. ---

  it('cache hit verify pass: stored integrity marker matches, proceeds silently', async () => {
    const tp = path.join(__dirname, 'CacheHitVerifyPass.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();
    runValidations(() => {
      assert(tr.succeeded, 'task should have succeeded');
      assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
    }, tr);
  });

  it('cache hit verify pass, forceOnlineReverification=true: a valid marker is NOT trusted, escalates online anyway', async () => {
    const tp = path.join(__dirname, 'CacheHitVerifyPassForced.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();
    runValidations(() => {
      assert(tr.succeeded, 'task should have succeeded');
      assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
      assert(
        tr.stdout.includes('REVERIFY_DOWNLOAD_CALLED:'),
        'a valid marker must not skip the online check when forced. stdout: ' + tr.stdout
      );
      assert(
        tr.stdout.includes('ForcingOnlineReverification'),
        'must announce this as a FORCED escalation, not the no-marker one. stdout: ' + tr.stdout
      );
      assert(
        !tr.stdout.includes('ReverifyingCachedTool'),
        'must not claim no marker was found when one existed and passed. stdout: ' + tr.stdout
      );
    }, tr);
  });

  it('cache hit verify fail: stored integrity marker mismatches, rejects the cached copy', async () => {
    const tp = path.join(__dirname, 'CacheHitVerifyFail.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();
    runValidations(() => {
      assert(tr.failed, 'task should have failed');
      assert(
        tr.errorIssues.some((e) => e.includes('CachedToolVerificationFailed')),
        'should fail via the cache integrity re-verification. errors: ' + tr.errorIssues
      );
    }, tr);
  });

  // --- Cache-hit remote re-verification (#496, second half): a cache hit with
  // NO stored marker is re-downloaded through the normal verified path and
  // compared against the cached executable — failing closed on a mismatch, and
  // degrading gracefully (warn + trust the cache) only when the source is
  // unreachable, so offline/air-gapped cache reuse keeps working. ---

  it('cache hit, no marker, source unreachable: degrades to trusting the cache with a warning', async () => {
    const tp = path.join(__dirname, 'CacheHitHashUnavailable.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();
    runValidations(() => {
      assert(tr.succeeded, 'task should have succeeded');
      assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
      assert(
        tr.stdout.includes('ReverifyingCachedTool'),
        'should announce the re-verification attempt. stdout: ' + tr.stdout
      );
      assert(
        tr.warningIssues.some((w) => w.includes('CachedToolReverificationUnavailable')),
        'should warn that re-verification material was unavailable. warnings: ' + tr.warningIssues
      );
    }, tr);
  });


  // #198: a TRUNCATED integrity marker (an interrupted write: disk full, cancelled
  // job, container kill) is UNVERIFIABLE, not a mismatch. Feeding the fragment to the
  // hash comparison used to fail every subsequent install of that version with a
  // tampering-shaped CachedToolVerificationFailed. It must instead be treated exactly
  // like a missing marker: escalate, and degrade with a warning when the source is
  // unreachable. Sibling of the same row in TerraformInstallerV1's class test.
  it('cache hit, TRUNCATED marker, source unreachable: degrades instead of reporting tampering (#198)', async () => {
    const tp = path.join(__dirname, 'CacheHitTruncatedMarkerDegrades.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();
    runValidations(() => {
      assert(tr.succeeded, 'task should have succeeded');
      assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
      assert(
        !tr.stdout.includes('CachedToolVerificationFailed'),
        'a torn marker must never be reported as tampering. stdout: ' + tr.stdout
      );
      assert(
        tr.warningIssues.some((w) => w.includes('CachedToolReverificationUnavailable')),
        'should degrade through the unavailable-re-verification warning. warnings: ' + tr.warningIssues
      );
    }, tr);
  });

  it('cache hit, no marker, source unreachable, requireOnlineReverification=true: fails closed instead of degrading (#778)', async () => {
    const tp = path.join(__dirname, 'CacheHitHashUnavailableStrict.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();
    runValidations(() => {
      assert(tr.failed, 'task should have failed closed');
      assert(
        tr.errorIssues.some((e) => e.includes('CachedToolReverificationSourceUnreachable')),
        'should fail via the strict-mode source-unreachable error. errors: ' + tr.errorIssues
      );
      assert(
        tr.warningIssues.every((w) => !w.includes('CachedToolReverificationUnavailable')),
        'must NOT also emit the degrade-with-warning message when failing closed. warnings: ' + tr.warningIssues
      );
    }, tr);
  });

  it('cache hit, no marker: re-downloads, matches, writes the integrity marker', async () => {
    const tp = path.join(__dirname, 'CacheHitReverifyPass.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();
    runValidations(() => {
      assert(tr.succeeded, 'task should have succeeded');
      assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
      assert(
        tr.stdout.includes('REVERIFY_DOWNLOAD_CALLED:'),
        'should have re-downloaded the release to re-verify the cache entry. stdout: ' + tr.stdout
      );
      assert(
        tr.stdout.includes('MARKER_WRITTEN:') && tr.stdout.includes('.installer-verified.sha256'),
        'should write the integrity marker after a successful re-verification. stdout: ' + tr.stdout
      );
    }, tr);
  });

  it('cache hit, no marker: cached executable mismatches the verified release, rejects it', async () => {
    const tp = path.join(__dirname, 'CacheHitReverifyMismatch.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();
    runValidations(() => {
      assert(tr.failed, 'task should have failed');
      assert(
        tr.errorIssues.some((e) => e.includes('CachedToolReverificationMismatch')),
        'should fail closed via the re-verification mismatch. errors: ' + tr.errorIssues
      );
    }, tr);
  });

  it('cache hit, no marker, requireChecksum=false: skips remote re-verification', async () => {
    const tp = path.join(__dirname, 'CacheHitReverifySkipped.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();
    runValidations(() => {
      assert(tr.succeeded, 'task should have succeeded');
      assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
      assert(
        !tr.stdout.includes('DOWNLOAD_ATTEMPTED:'),
        'should not attempt any download when the operator opted out. stdout: ' + tr.stdout
      );
      assert(
        tr.stdout.includes('skipping remote re-verification'),
        'should log a debug note that re-verification was skipped. stdout: ' + tr.stdout
      );
    }, tr);
  });

  it('RegistryEmptySha256Warns', async () => {
    const tp = path.join(__dirname, 'RegistryEmptySha256Warns.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();
    runValidations(() => {
      assert(tr.succeeded, 'task should have succeeded');
      assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
      assert(tr.stdout.includes('skipping local verification'), 'should warn that local verification was skipped');
    }, tr);
  });

  // #589: reverify fails closed when a REACHABLE source withholds required material
  // (distinct from an unreachable source, which still degrades — CacheHitHashUnavailable
  // above). Exercises the real reverify classification (subject module not mocked).
  it('cache hit, no marker: reachable registry withholds required sha256, fails closed (not degraded)', async () => {
    const tp = path.join(__dirname, 'CacheHitReverifyWithheld.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();
    runValidations(() => {
      assert(tr.failed, 'task should have failed closed');
      assert(
        tr.errorIssues.some((e) => /Checksum verification is required/i.test(e)),
        'failure should stem from the withheld required checksum. errors: ' + tr.errorIssues
      );
      assert(
        tr.warningIssues.every((w) => !w.includes('CachedToolReverificationUnavailable')),
        'a withheld-material policy failure must NOT be degraded to the availability warning. warnings: ' + tr.warningIssues
      );
    }, tr);
  });

  // #586: an operator mirror URL with basic-auth userinfo is masked and stripped
  // from the persisted terraformDocsDownloadedFrom variable.
  it('mirror URL with userinfo: strips credentials from the output variable and masks them', async () => {
    const tp = path.join(__dirname, 'MirrorUserInfoRedacted.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();
    runValidations(() => {
      assert(tr.succeeded, 'task should have succeeded. errors: ' + tr.errorIssues);
      assert(
        tr.stdout.includes('##vso[task.setsecret]s3cr3t'),
        'the embedded password should be registered as a secret. stdout: ' + tr.stdout
      );
      assert(
        tr.stdout.includes('mirror:https://artifacts.example.com/terraform-docs'),
        'terraformDocsDownloadedFrom should store the userinfo-stripped mirror URL. stdout: ' + tr.stdout
      );
    }, tr);
  });

  // --- Registry pre-signed download-URL token masking ---
  // The registry download_url carries a live storage credential in its query
  // string and tool-lib logs the URL at INFO. Assert every token component is
  // registered as a secret (so the agent masks it) while benign params stay
  // visible.
  it('registry download token masking: sensitive query params are registered as secrets', async () => {
    const tp = path.join(__dirname, 'RegistryDownloadTokenMasked.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();
    runValidations(() => {
      assert(tr.succeeded, 'task should have succeeded');
      assert(tr.errorIssues.length === 0, 'should have no errors. errors: ' + tr.errorIssues);
      const maskedTokens = [
        'AWSSIGNATUREtoken1111',
        'AWSCREDENTIALtoken2222',
        'AWSSECURITYtoken3333',
        'GOOGSIGNATUREtoken4444',
        'GOOGCREDENTIALtoken5555',
        'AZURESIGtoken6666',
      ];
      for (const token of maskedTokens) {
        assert(
          tr.stdout.includes('##vso[task.setsecret]' + token),
          `expected ##vso[task.setsecret] for token ${token}. stdout: ${tr.stdout}`,
        );
      }
      assert(!tr.stdout.includes('##vso[task.setsecret]20260703T000000Z'),
        'benign X-Amz-Date must not be registered as a secret');
      assert(!tr.stdout.includes('##vso[task.setsecret]host'),
        'benign X-Amz-SignedHeaders must not be registered as a secret');
    }, tr);
  });

  // --- Failure cases ---
  expectFailure('InsecureUrlReject', 'mirrorBaseUrl must use https://');
  // #1110 finding 2 (class fix): registryUrl / mirrorBaseUrl are bases a fixed
  // path is concatenated onto, so '?' or '#' in them retargets the request while
  // the host allowlist sees nothing. Asserted on the guard's own message: the
  // fixtures also mock the client to throw, so bare failure would pass without it.
  for (const [fixture, input] of [['RegistryUrlQueryReject', 'registryUrl'], ['MirrorBaseUrlFragmentReject', 'mirrorBaseUrl']] as const) {
    it(`${fixture}: a query string or fragment in ${input} is refused before any request (#1110)`, async () => {
      const tr: ttm.MockTestRunner = new ttm.MockTestRunner(path.join(__dirname, `${fixture}.js`));
      await tr.runAsync();
      runValidations(() => {
        assert.ok(tr.failed, 'task should have failed');
        assert.ok(
          tr.errorIssues.some(e => e.includes(`${input} must not carry a query string or fragment`)),
          'should fail via assertPlainUrlBase. errors: ' + tr.errorIssues,
        );
      }, tr);
    });
  }
  expectFailure('RegistryInsecureUrl', 'InsecureUrlRejected');
  expectFailure('Sha256Fail', 'Sha256VerificationFailed');
  expectFailure('InvalidVersionFail', 'InputVersionNotValidSemanticVersion');
  expectFailure('RegistryEmptySha256RequireChecksum', 'Checksum verification is required but the registry did not provide a sha256');
  expectFailure('MirrorChecksumFetch5xxFail', 'HTTP 503 fetching .sha256sum');

  it('registry withholds sha256 but advertises shasums_url: fails closed and names the registry as the cause', async () => {
    const tp = path.join(__dirname, 'RegistryEmptySha256ShasumsHint.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();

    runValidations(() => {
      assert(tr.failed, 'task should have failed');
      assert(
        tr.errorIssues.some(e => /did not provide a sha256/i.test(e)),
        'should still fail closed on the missing checksum. errors: ' + tr.errorIssues,
      );
      assert(
        tr.errorIssues.some(e => /registry-side data problem/i.test(e)),
        'should report that the registry holds the checksum but left sha256 empty. errors: ' + tr.errorIssues,
      );
      assert(
        !tr.stdout.includes('terraform-docs installed'),
        'must not install from a same-origin shasums_url fallback',
      );
    }, tr);
  });

  it('registry host resolves to a private address: should reject on the DEFAULT (no allowlist) path (#769)', async () => {
    const tp = path.join(__dirname, 'RegistryHostResolvesPrivate.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();

    runValidations(() => {
      assert(tr.failed, 'task should have failed');
      assert(
        tr.errorIssues.some(e => e.includes('RegistryDownloadHostIsPrivate')),
        'should fail via the private-address check. errors: ' + tr.errorIssues,
      );
    }, tr);
  });

  it("registryUrl's OWN host is authorized BEFORE the metadata fetch for a SPECIFIC version, not only on the 'latest' resolution branch (#1104/20)", async () => {
    const tp = path.join(__dirname, 'RegistryUrlHostAuthorizedBeforeMetadataFetch.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();

    runValidations(() => {
      assert(tr.failed, 'task should have failed');
      // M3 mutation-coverage gap: the mocked dns.lookup returns the metadata
      // address for ANY hostname, so a mutated guard checking a hardcoded,
      // wrong constant host would still trip a generic
      // "RegistryDownloadHostIsPrivate" message. Require the message to name
      // the REAL registryUrl host, or a guard checking the wrong value passes
      // this assertion undetected.
      assert(
        tr.errorIssues.some(
          e =>
            e.includes('RegistryDownloadHostIsPrivate') &&
            messageNamesHost(e, 'registry.example.com'),
        ),
        'should fail via the private-address check on registryUrl\'s OWN host (registry.example.com), before any metadata fetch. errors: ' + tr.errorIssues,
      );
      assert(
        !tr.errorIssues.some(e => e.includes('fetchJson must not be called')),
        'fetchJson must never be reached once registryUrl host authorization has failed. errors: ' + tr.errorIssues,
      );
    }, tr);
  });

  it('registry default path redirects to a private/metadata address: should reject the redirect hop (#729 follow-up)', async () => {
    const tp = path.join(__dirname, 'RegistryDefaultPathRedirectToPrivate.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();

    runValidations(() => {
      assert(tr.failed, 'task should have failed');
      assert(
        tr.errorIssues.some(e => e.includes('RegistryDownloadHostIsPrivate')),
        'should fail via the private-address check on the redirect hop. errors: ' + tr.errorIssues,
      );
    }, tr);
  });

  it('registry default path redirects to a DNS name resolving to a private/metadata address: should reject the redirect hop (#769)', async () => {
    // The redirect hop's Location host is a DNS name (not a literal private IP),
    // so isPrivateOrLinkLocalHost alone would miss it. Proves the per-hop guard
    // now also performs DNS resolution on the default (no-allowlist) path.
    const tp = path.join(__dirname, 'RegistryDefaultPathRedirectDnsResolvesPrivate.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();

    runValidations(() => {
      assert(tr.failed, 'task should have failed');
      assert(
        tr.errorIssues.some(e => e.includes('RegistryDownloadHostIsPrivate')),
        'should fail via the private-address check on the DNS-resolved redirect hop. errors: ' + tr.errorIssues,
      );
    }, tr);
  });

  it('mirror host is a private/link-local address: should reject before downloading (#799)', async () => {
    const tp = path.join(__dirname, 'MirrorHostIsPrivateReject.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();

    runValidations(() => {
      assert(tr.failed, 'task should have failed');
      assert(
        tr.errorIssues.some(e => e.includes('MirrorDownloadHostIsPrivate')),
        'should fail via the mirror private-address check. errors: ' + tr.errorIssues,
      );
    }, tr);
  });

  it('mirror download redirects to a private/metadata address: should reject the redirect hop (#799)', async () => {
    const tp = path.join(__dirname, 'MirrorRedirectToPrivateReject.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();

    runValidations(() => {
      assert(tr.failed, 'task should have failed');
      assert(
        tr.errorIssues.some(e => e.includes('MirrorDownloadHostIsPrivate')),
        'should fail via the mirror private-address check on the redirect hop. errors: ' + tr.errorIssues,
      );
    }, tr);
  });

  it('mirror download redirects to a DNS name resolving to a private/metadata address: should reject the redirect hop (#769)', async () => {
    // The redirect hop's Location host is a DNS name (not a literal private IP),
    // so isPrivateOrLinkLocalHost alone would miss it. Proves the mirror path's
    // per-hop guard now also performs DNS resolution.
    const tp = path.join(__dirname, 'MirrorRedirectDnsResolvesPrivateReject.js');
    const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
    await tr.runAsync();

    runValidations(() => {
      assert(tr.failed, 'task should have failed');
      assert(
        tr.errorIssues.some(e => e.includes('MirrorDownloadHostIsPrivate')),
        'should fail via the mirror private-address check on the DNS-resolved redirect hop. errors: ' + tr.errorIssues,
      );
    }, tr);
  });
});
