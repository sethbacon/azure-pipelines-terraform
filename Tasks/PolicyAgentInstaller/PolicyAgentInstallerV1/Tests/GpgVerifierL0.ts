import { describe, it } from 'mocha';
import assert = require('assert');
import * as fs from 'fs';
import * as path from 'path';
import * as openpgp from 'openpgp';
import tasks = require('azure-pipelines-task-lib/task');
import * as httpClient from '../src/http-client';
import { verifyGpgSignature } from '../src/gpg-verifier';
import { HASHICORP_GPG_PUBLIC_KEY } from '../src/hashicorp-gpg-key';
import { isVerificationFailure } from '@4cloudguru/pipeline-task-core';

// Direct (parent-process) unit tests for the GPG signature gate. These use the
// REAL openpgp/crypto (the MockTestRunner integration scenarios stub openpgp away,
// so the verification logic itself is only exercised here). fetchBufferAllow404 is
// stubbed so no network is touched. The happy path requires HashiCorp's private key
// and is therefore unreachable; the security-relevant behaviour — rejecting a
// wrong-key signature, honouring the required/optional toggle, and distinguishing a
// genuine 404 (absent) from a transient failure — is what we assert.

describe('gpg-verifier: SHA256SUMS signature gate', function () {
    this.timeout(15000); // key generation can be slow on cold CI runners

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch shared modules
    const t = tasks as any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const hc = httpClient as any;
    const origWarning = t.warning;
    const origFetchBufferAllow404 = hc.fetchBufferAllow404;
    let warnings: string[] = [];

    beforeEach(() => { warnings = []; t.warning = (m: string) => warnings.push(m); });
    afterEach(() => { t.warning = origWarning; hc.fetchBufferAllow404 = origFetchBufferAllow404; });

    const SUMS = `${'a'.repeat(64)}  opa_linux_amd64\n`;
    const SIG_URL = 'https://releases.example.com/SHA256SUMS.sig';

    it('throws when the signature is genuinely absent (404) and verification is required', async () => {
        hc.fetchBufferAllow404 = async () => null;
        await assert.rejects(verifyGpgSignature(SUMS, SIG_URL, true), /signature verification is required/);
    });

    it('warns and proceeds when the signature is genuinely absent (404) and not required', async () => {
        hc.fetchBufferAllow404 = async () => null;
        await verifyGpgSignature(SUMS, SIG_URL, false);
        assert.ok(warnings.some(w => /without signature verification/i.test(w)), 'should warn about skipping verification');
    });

    it('propagates a transient fetch error fatally even when not required (does not conflate with a genuine 404)', async () => {
        hc.fetchBufferAllow404 = async () => { throw new Error('HTTP 503'); };
        await assert.rejects(verifyGpgSignature(SUMS, SIG_URL, false), /HTTP 503/);
    });

    it('throws a typed VerificationFailure that names the file when it is not a signature at all', async () => {
        for (const content of ['<!DOCTYPE html><html><body>Sign in</body></html>', '-----BEGIN PGP SIGNATURE-----\n\nnot base64\n', '']) {
            hc.fetchBufferAllow404 = async () => Buffer.from(content);
            await assert.rejects(verifyGpgSignature(SUMS, SIG_URL, false), (err: unknown) => {
                assert.ok(isVerificationFailure(err), `${JSON.stringify(content)}: ${String(err)}`);
                assert.ok((err as Error).message.includes(SIG_URL), String(err));
                return true;
            });
        }
    });

    it('rejects a signature made by a key other than HashiCorp\'s', async () => {
        const { privateKey } = await openpgp.generateKey({
            userIDs: [{ name: 'Imposter', email: 'imposter@example.com' }],
        });
        const signingKey = await openpgp.readPrivateKey({ armoredKey: privateKey });
        const message = await openpgp.createMessage({ text: SUMS });
        const detached = await openpgp.sign({ message, signingKeys: signingKey, detached: true, format: 'binary' });
        const sigBytes = detached as Uint8Array;

        hc.fetchBufferAllow404 = async () => sigBytes;
        await assert.rejects(verifyGpgSignature(SUMS, SIG_URL, true), /GPG signature verification failed/);
    });
});

// Trust-root currency canary (#497a). The tests above only prove verifyGpgSignature
// correctly REJECTS a wrong-key signature -- none of them prove the embedded
// HashiCorp key can still verify a genuine, current release signature. This test
// replays a real terraform_1.15.8_SHA256SUMS + its real HashiCorp-issued .sig
// (fetched from releases.hashicorp.com on 2026-07-15) through the exact same
// verifyGpgSignature() used in production. If HashiCorp ever rotates or revokes the
// signing key embedded in hashicorp-gpg-key.ts, or the SHA256SUMS format changes in
// a way openpgp can no longer parse, this test starts failing -- that failure IS the
// signal to rotate/update hashicorp-gpg-key.ts, caught here instead of as a runtime
// break of every default HashiCorp-sourced install.
//
// No OS-level `gpg` binary is involved or required: verifyGpgSignature() verifies
// purely in-process via the `openpgp` npm package (no native/shell dependency), so
// this canary needs no skip/guard for agents without a system gpg install -- verified
// to pass unmodified on both ubuntu-latest and windows-2025 (the two CI runners in
// unit-test.yml's Build and Test Policy Agent Installer V1 matrix).
describe('gpg-verifier: HashiCorp trust-root canary (real embedded key)', function () {
    this.timeout(15000);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch shared module
    const hc = httpClient as any;
    const origFetchBufferAllow404 = hc.fetchBufferAllow404;
    afterEach(() => { hc.fetchBufferAllow404 = origFetchBufferAllow404; });

    const FIXTURES_DIR = path.join(__dirname, 'fixtures');
    const SUMS_PATH = path.join(FIXTURES_DIR, 'terraform_1.15.8_SHA256SUMS');
    const SIG_PATH = path.join(FIXTURES_DIR, 'terraform_1.15.8_SHA256SUMS.sig');

    it('verifies a real, current HashiCorp-signed SHA256SUMS against the embedded public key', async () => {
        const sumsContent = fs.readFileSync(SUMS_PATH, 'utf8');
        const sigBytes = new Uint8Array(fs.readFileSync(SIG_PATH));

        hc.fetchBufferAllow404 = async () => sigBytes;

        // Must not throw. Confirmed independently with `gpg --verify` against this
        // exact fixture pair before committing (see PR description).
        await verifyGpgSignature(sumsContent, 'https://releases.hashicorp.com/terraform/1.15.8/terraform_1.15.8_SHA256SUMS.sig', true);
    });
});

// Self-signature generations: the class behind the canary above staying green
// while every older release failed. OpenPGP asks whether a key was valid when a
// signature was MADE, and the answer comes from the self-signature the key carried
// at that time. HashiCorp re-certified this key on 2026-02-18 and now publishes it
// with the new self-signature only. Embedding that publication on its own rejected
// every release signed earlier ("Could not find valid self-signature in key
// 34365d9472d7468f: Signature creation time is in the future"), so a pipeline
// pinned to an older release -- terraform 1.5.7, say -- could not install it.
//
// One row per generation. Each replays a real SHA256SUMS and its real detached
// signature, as served by releases.hashicorp.com, through the production
// verifyGpgSignature() and the real embedded key. A row that starts failing after
// the key is updated means its generation was dropped: a new publication is ADDED
// to hashicorp-gpg-key.ts, never pasted over it (its header says how, and why the
// obvious tools lose a generation).
describe('gpg-verifier: embedded key verifies releases from every self-signature generation', function () {
    this.timeout(15000);

    const RECERTIFIED = Date.parse('2026-02-18T00:00:00Z');
    const GENERATIONS: { release: string; selfSignature: string; signedBeforeRecertification: boolean }[] = [
        { release: '1.5.7', selfSignature: '2021-04-19', signedBeforeRecertification: true },
        { release: '1.15.8', selfSignature: '2026-02-18', signedBeforeRecertification: false },
    ];

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- monkeypatch shared module
    const hc = httpClient as any;
    const origFetchBufferAllow404 = hc.fetchBufferAllow404;
    afterEach(() => { hc.fetchBufferAllow404 = origFetchBufferAllow404; });

    for (const row of GENERATIONS) {
        const name = `terraform_${row.release}_SHA256SUMS`;
        const sigUrl = `https://releases.hashicorp.com/terraform/${row.release}/${name}.sig`;
        const read = () => ({
            sumsContent: fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8'),
            sigBytes: new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', `${name}.sig`))),
        });

        it(`terraform ${row.release} is signed under the ${row.selfSignature} self-signature`, async () => {
            // Without this the row could name a generation its fixture does not
            // belong to, and keep passing while that generation went untested.
            const { packets } = await openpgp.readSignature({ binarySignature: read().sigBytes });
            const created = packets[0].created as Date;
            assert.strictEqual(created.getTime() < RECERTIFIED, row.signedBeforeRecertification, `signed ${created.toISOString()}`);
        });

        it(`verifies the real terraform ${row.release} SHA256SUMS`, async () => {
            const { sumsContent, sigBytes } = read();
            hc.fetchBufferAllow404 = async () => sigBytes;
            await verifyGpgSignature(sumsContent, sigUrl, true);
        });

        it(`still rejects terraform ${row.release} SHA256SUMS with one checksum altered`, async () => {
            const { sumsContent, sigBytes } = read();
            hc.fetchBufferAllow404 = async () => sigBytes;
            const altered = (sumsContent[0] === '0' ? '1' : '0') + sumsContent.slice(1);
            await assert.rejects(verifyGpgSignature(altered, sigUrl, true), /GPG signature verification failed/);
        });
    }
});

// Fingerprint pin (#652). The trust-root canary above proves the embedded key can
// still verify a genuine HashiCorp signature; the CI byte-identity check
// (scripts/check-shared-modules.js) proves the bundled copies match EACH OTHER — but
// neither proves the embedded key is the specific, documented HashiCorp identity
// rather than some other well-formed OpenPGP key a coordinated edit to all copies
// could substitute. This computes the primary key's fingerprint/key-ID from the
// embedded armored block with openpgp and pins them to the documented values
// (hashicorp-gpg-key.ts's header: Key ID 34365D9472D7468F), so any key swap fails CI
// independently of the copy-equality check.
describe('hashicorp-gpg-key: embedded key is pinned to the documented HashiCorp fingerprint (#652)', function () {
    this.timeout(15000);

    it('the embedded key primary fingerprint / key-ID equal HashiCorp Security\'s known identity', async () => {
        const key = await openpgp.readKey({ armoredKey: HASHICORP_GPG_PUBLIC_KEY });
        // Full 40-hex primary fingerprint of HashiCorp Security (security@hashicorp.com);
        // its low 16 hex are the documented Key ID 34365D9472D7468F.
        assert.strictEqual(key.getFingerprint(), 'c874011f0ab405110d02105534365d9472d7468f');
        assert.strictEqual(key.getKeyID().toHex(), '34365d9472d7468f');
    });
});
