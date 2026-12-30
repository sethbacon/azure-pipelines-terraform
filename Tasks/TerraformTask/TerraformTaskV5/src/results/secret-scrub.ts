// PRODUCER-SIDE TEXT SAFETY — the freeform-text controls that cannot ride on a
// structured mask. Three exports:
//   * scrubSecrets()          — best-effort redaction of diagnostic summary/detail
//                               (§5.4 / spec §4.9): explicit known-secret removal
//                               plus a conservative high-entropy/PEM heuristic.
//   * removeKnownSecrets()    — the known-secret removal alone, over a finished
//                               digest: Terraform's marks say what is sensitive
//                               there, and the heuristic would take long IDs.
//   * sanitizeAttachmentName() — strip logging-command / CRLF injection vectors
//                               from a publish name before it becomes an
//                               attachment name and is echoed into the digest
//                               (§5.6 / spec §4.10).
//
// scrubSecrets is documented BEST-EFFORT, not a guarantee: a provider can echo a
// secret the task never registered and that matches no heuristic. That residual
// risk is why `includeDiagnosticDetail` defaults to false and is recorded in
// SECURITY.md (§5.10 residual-risk register).

import { Digest, RedactedValue } from './digest-schema';
import { stableStringify } from './redact';

const REDACTED = '(redacted)';

// Known secrets shorter than this are ignored: real registered secrets (WIF
// tokens, provider creds, keys) comfortably exceed it, and replacing a 1-3 char
// string would destroy unrelated text (catastrophic over-scrub).
const MIN_KNOWN_SECRET_LEN = 4;

// PEM key/certificate blocks — multi-line, matched non-greedily.
const PEM_BLOCK = /-----BEGIN [^-]+-----[\s\S]*?-----END [^-]+-----/g;

// Long high-entropy runs: base64 / base64url / hex tokens of 40+ chars. 40 is
// conservative — ordinary words and short identifiers never reach it, so benign
// diagnostics survive intact (a targeted test asserts no over-scrub).
const HIGH_ENTROPY_RUN = /[A-Za-z0-9+/_-]{40,}={0,2}/g;

/** Longest first, so a secret that contains another is fully removed before its substring. */
function removableSecrets(knownSecrets: string[]): string[] {
  return [...new Set(knownSecrets)]
    .filter((s) => typeof s === 'string' && s.length >= MIN_KNOWN_SECRET_LEN)
    .sort((a, b) => b.length - a.length);
}

function replaceSecrets(text: string, secrets: string[]): string {
  let out = text;
  for (const secret of secrets) {
    if (out.includes(secret)) out = out.split(secret).join(REDACTED);
  }
  return out;
}

// Digest fields that hold the format's own words or facts about the run. A secret
// that happens to read "create" must not make the digest unreadable. Every field that
// is not listed is searched, so a new one is covered from the start.
const FIXED_FIELDS = new Set([
  'schemaVersion', 'kind', 'producedBy', 'tool', 'meta', 'planMode', 'outcome', 'reason',
  'action', 'actions', 'actionReason', 'status', 'severity', 'mode', 'type', 'providerName',
]);

/**
 * Returns the digest without the known secrets: in attribute and output values at any
 * depth, in map keys, and in names and addresses (a `for_each` key is part of one). A
 * value that is a secret as a whole becomes `{kind:"sensitive"}`, as if it were marked.
 */
export function removeKnownSecrets<T extends Digest>(digest: T, knownSecrets: string[]): T {
  const secrets = removableSecrets(knownSecrets);
  if (secrets.length === 0) return digest;

  const cleanValue = (value: unknown): unknown => {
    if (typeof value === 'string') return replaceSecrets(value, secrets);
    if (typeof value === 'number') return secrets.includes(String(value)) ? REDACTED : value;
    if (Array.isArray(value)) return value.map(cleanValue);
    if (value === null || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [replaceSecrets(key, secrets), cleanValue(item)]));
  };
  const cleanRedactedValue = (json: string): RedactedValue => {
    const value = cleanValue(JSON.parse(json));
    return value === REDACTED ? { kind: 'sensitive' } : { kind: 'value', json: stableStringify(value) };
  };
  const clean = (node: unknown): unknown => {
    if (typeof node === 'string') return replaceSecrets(node, secrets);
    if (Array.isArray(node)) return node.map(clean);
    if (node === null || typeof node !== 'object') return node;
    const fields = node as Record<string, unknown>;
    if (fields.kind === 'value' && typeof fields.json === 'string') return cleanRedactedValue(fields.json);
    return Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, FIXED_FIELDS.has(key) ? field : clean(field)]));
  };
  return clean(digest) as T;
}

/**
 * Redact secrets from a freeform diagnostic string. Explicitly-registered
 * secrets are removed first (exact literal match), then PEM blocks and long
 * high-entropy runs are scrubbed by heuristic. Returns the input unchanged when
 * nothing matches (no over-scrubbing of benign text).
 *
 * @param text         the freeform string (diagnostic summary or detail)
 * @param knownSecrets values the task registered via setSecret (order irrelevant)
 */
export function scrubSecrets(text: string, knownSecrets: string[]): string {
  if (typeof text !== 'string' || text.length === 0) return text;

  // (1) explicit known-secret removal
  let out = replaceSecrets(text, removableSecrets(knownSecrets));

  // (2) heuristic scrub — PEM blocks first (they contain base64 the run rule
  // would otherwise fragment), then long high-entropy runs.
  out = out.replace(PEM_BLOCK, '(redacted PEM)');
  out = out.replace(HIGH_ENTROPY_RUN, REDACTED);

  return out;
}

// Characters that would break the `##vso[task.addattachment …;name=NAME;]path`
// logging command or inject a new command: CR/LF, the `]` terminator, the `;`
// field separator, and `%` (the ADO logging-command escape lead-in). Plus any
// other C0 control character.
const NAME_INJECTION_CHARS = /[\r\n\]%;\x00-\x1f]/g;
const MAX_ATTACHMENT_NAME_LEN = 256;

/**
 * Make a publish name safe to use as an attachment name AND to interpolate into
 * an ADO logging command. Strips CR/LF and the `]` / `;` / `%` control sequences
 * (plus other control chars) and caps the length. Returns the sanitized name and
 * an optional note when the input was altered (so the change is observable in the
 * digest's truncationNotes). An empty/blank result falls back to "terraform".
 */
export function sanitizeAttachmentName(name: string): { name: string; note?: string } {
  const raw = typeof name === 'string' ? name : '';
  let sanitized = raw.replace(NAME_INJECTION_CHARS, '');
  let capped = false;
  if (sanitized.length > MAX_ATTACHMENT_NAME_LEN) {
    sanitized = sanitized.slice(0, MAX_ATTACHMENT_NAME_LEN);
    capped = true;
  }
  const trimmed = sanitized.trim();
  const finalName = trimmed.length > 0 ? sanitized : 'terraform';
  if (sanitized !== raw || capped) {
    return { name: finalName, note: `publish name sanitized (removed control/injection characters${capped ? ', truncated' : ''})` };
  }
  return { name: finalName };
}
