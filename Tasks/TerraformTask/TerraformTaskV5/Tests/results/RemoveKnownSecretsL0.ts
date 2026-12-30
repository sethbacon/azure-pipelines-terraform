import * as assert from 'assert';
import { removeKnownSecrets } from '../../src/results/secret-scrub';
import { finishDigest, DigestBuildMeta } from '../../src/results/digest-common';
import { Digest, PlanDigest, RedactedValue } from '../../src/results/digest-schema';

const value = (v: unknown): RedactedValue => ({ kind: 'value', json: JSON.stringify(v) });

function plan(after: RedactedValue, more: Partial<PlanDigest> = {}): PlanDigest {
  return {
    schemaVersion: 1, kind: 'plan', producedBy: { task: 'TerraformTaskV5', taskVersion: '1' }, tool: { name: 'terraform', version: '1.17.2' },
    meta: { name: 'n', createdIso: 'i' }, truncated: false,
    summary: { add: 1, change: 0, destroy: 0, replace: 0, read: 0, noChanges: false, driftDetected: false },
    resources: [{ address: 'a.b', type: 'a', name: 'b', providerName: 'p', actions: ['create'], attributeChanges: [{ path: 'x', before: value(null), after }] }],
    outputChanges: [], ...more,
  };
}
const after = (digest: PlanDigest) => digest.resources[0].attributeChanges[0].after;

describe('removeKnownSecrets (#1378)', () => {
  it('replaces a secret inside a value, at any depth and in map keys', () => {
    const cleaned = removeKnownSecrets(plan(value({ list: ['https://u:hunter22@h/'], hunter22: { n: 1, b: true, z: null } })), ['hunter22']);
    assert.deepStrictEqual(after(cleaned), value({ '(redacted)': { b: true, n: 1, z: null }, list: ['https://u:(redacted)@h/'] }));
  });

  it('marks a value that is a secret as a whole sensitive, a number too', () => {
    for (const [secret, v] of [['hunter22', 'hunter22'], ['12345678', 12345678]] as const) {
      assert.deepStrictEqual(after(removeKnownSecrets(plan(value(v)), [secret])), { kind: 'sensitive' });
    }
    assert.deepStrictEqual(after(removeKnownSecrets(plan(value(123456789)), ['12345678'])), value(123456789), 'part of another number is not the secret');
  });

  it('replaces it in addresses, names, drift, outputs and notes', () => {
    const cleaned = removeKnownSecrets(plan(value(1), {
      resources: [{ address: 'a.b["hunter22"]', type: 'a', name: 'b', providerName: 'p', actions: ['create'], replacePaths: ['m.hunter22'], attributeChanges: [] }],
      drift: [{ address: 'a.c["hunter22"]', type: 'a', name: 'c', providerName: 'p', attributeChanges: [{ path: 'hunter22', before: value('hunter22'), after: { kind: 'unknown' } }] }],
      outputChanges: [{ name: 'o', action: 'update', value: value('x hunter22') }],
      truncationNotes: ['attributes for a.b["hunter22"] capped'],
    }), ['hunter22']);
    assert.ok(!JSON.stringify(cleaned).includes('hunter22'));
    assert.strictEqual(cleaned.resources[0].address, 'a.b["(redacted)"]');
    assert.deepStrictEqual(cleaned.outputChanges[0].value, value('x (redacted)'));
  });

  it("keeps the format's own words, whatever the secrets are", () => {
    const original = plan({ kind: 'unknown' }, { planMode: 'destroy' });
    const words = ['plan', 'create', 'terraform', 'TerraformTaskV5', 'destroy', 'unknown'];
    assert.deepStrictEqual(removeKnownSecrets(original, words), original);
    const state: Digest = {
      schemaVersion: 1, kind: 'state', producedBy: original.producedBy, tool: original.tool, meta: original.meta, truncated: false, outputs: [], summary: { resourceCount: 1, dataSourceCount: 0 },
      resources: [{ address: 'x.y', type: 'x', name: 'y', providerName: 'p', mode: 'managed', attributes: [{ name: 'i', value: { kind: 'omitted', reason: 'too-large' } }] }],
    };
    assert.deepStrictEqual(removeKnownSecrets(state, ['managed', 'state', 'omitted', 'too-large']), state);
  });

  it('ignores values too short to be a credential, and leaves long identifiers alone', () => {
    const id = 'arn:aws:iam::123456789012:policy/a-long-identifier-that-is-no-secret-0123456789abcdef';
    assert.deepStrictEqual(after(removeKnownSecrets(plan(value(`dev ${id}`)), ['dev'])), value(`dev ${id}`));
    assert.deepStrictEqual(after(removeKnownSecrets(plan(value(id)), ['hunter22'])), value(id));
  });

  it('happens before the size caps', () => {
    const meta: DigestBuildMeta = { taskVersion: '1', toolName: 'terraform', name: 'n', createdIso: 'i', knownSecrets: ['abcd'] };
    const digest = () => plan(value('abcd '.repeat(400)));
    const limits = { softMaxBytes: 3500, hardMaxBytes: 100_000 };
    assert.strictEqual(finishDigest(digest(), { ...meta, knownSecrets: [] }, limits).truncated, false);
    assert.strictEqual(finishDigest(digest(), meta, limits).truncated, true, 'the longer marker counts');
  });
});
