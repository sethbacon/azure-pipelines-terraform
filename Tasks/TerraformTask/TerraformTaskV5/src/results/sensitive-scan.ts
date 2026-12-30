// SENSITIVE-VALUE SCAN — finds what a Terraform JSON document marks sensitive,
// for the checks that run before such a document is printed or left on disk.
//
// `terraform show -json` prints a PLAN when it is given a plan file and the
// current STATE when it is not, and the two have different shapes. The marks sit
// in several places in each, because a plan also carries the values it replaces
// and the state it started from. Every place is read here, whatever the document
// turns out to be, so a mark cannot be missed because the document was taken for
// the other kind.
//
// Pure: no task-lib calls and no values in the result, only output, variable and
// resource names. `maskHasSensitiveLeaf` is the redaction core's own predicate,
// so this cannot drift from what the structured digests redact.

import { maskHasSensitiveLeaf } from './redact';

/**
 * - `plan` / `state`: what `show -json` prints. A `state` can also be the state file
 *   itself, which `state pull` prints in its own format.
 * - `outputs`: the top-level map `output -json` prints.
 * - `no-values`: a document that holds no plan, state or output values, such as
 *   the state of an empty workspace or the result of `validate -json`.
 * - `unknown`: anything else. Nothing can be said about it, so a caller must not
 *   read an empty scan of one as "nothing sensitive".
 */
export type TerraformJsonKind = 'plan' | 'state' | 'outputs' | 'no-values' | 'unknown';

export interface SensitiveScan {
  kind: TerraformJsonKind;
  /** Names of outputs marked sensitive, before or after the change. */
  outputs: string[];
  /** Names of sensitive input variables whose values the document carries. */
  variables: string[];
  /** How many resources, data sources and actions carry a sensitive value. */
  resourceCount: number;
}

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const obj = (v: unknown): Json => (isObject(v) ? v : {});
const objects = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isObject) : []);

/** Top-level keys of documents that describe the tool, a provider or the configuration, not values. */
const NO_VALUES_KEYS = new Set([
  'format_version', 'terraform_version', 'checks',
  'valid', 'error_count', 'warning_count', 'diagnostics', // validate -json
  'platform', 'provider_selections', 'terraform_outdated', // version -json
  'provider_schemas', // providers schema -json
  'function_signatures', // metadata functions -json
  'provider_config', 'root_module', // tofu show -json -config
]);

export function scanSensitiveValues(doc: unknown): SensitiveScan {
  const d = obj(doc);
  const outputs = new Set<string>();
  const resources = new Set<string>();

  const addOutputs = (map: unknown): void => {
    for (const [name, def] of Object.entries(obj(map))) {
      const o = obj(def);
      if (maskHasSensitiveLeaf(o.sensitive) || changeIsSensitive(o)) outputs.add(name);
    }
  };
  // Keyed by address, so a resource that appears in the plan, the prior state and
  // the planned values counts once. An entry without an address still counts.
  const addResource = (r: Json, sensitive: boolean): void => {
    if (sensitive) resources.add(typeof r.address === 'string' ? r.address : `#${resources.size}`);
  };
  const addModule = (module: unknown): void => {
    const m = obj(module);
    for (const r of objects(m.resources)) addResource(r, maskHasSensitiveLeaf(r.sensitive_values));
    for (const child of objects(m.child_modules)) addModule(child);
  };
  const addValues = (values: unknown): void => {
    const v = obj(values);
    addOutputs(v.outputs);
    addModule(v.root_module);
  };
  const addAction = (a: Json): void => addResource(a, maskHasSensitiveLeaf(a.config_sensitive));

  // State, on its own and inside a plan.
  addValues(d.values);
  addValues(obj(d.prior_state).values);

  // The state file itself. Its marks are paths into the attributes, on each instance.
  if (isStateFile(d)) {
    addOutputs(d.outputs);
    for (const r of objects(d.resources)) {
      const address = [r.module, r.mode === 'data' ? 'data' : undefined, r.type, r.name].filter((part) => typeof part === 'string').join('.');
      objects(r.instances).forEach((instance, i) =>
        addResource({ address: `${address}[${i}]` }, Array.isArray(instance.sensitive_attributes) && instance.sensitive_attributes.length > 0));
    }
  }

  // Plan.
  addValues(d.planned_values);
  addOutputs(d.output_changes);
  for (const rc of [
    ...objects(d.resource_changes),
    ...objects(d.resource_drift),
    ...objects(d.deferred_changes).map((c) => obj(c.resource_change)),
  ]) addResource(rc, changeIsSensitive(obj(rc.change)));
  for (const a of objects(d.action_invocations)) addAction(a);
  for (const a of objects(d.deferred_action_invocations)) addAction(obj(a.action_invocation));

  // The plan prints variable values without a mark beside them; the mark is on the
  // variable's declaration in the configuration.
  const declared = obj(obj(obj(d.configuration).root_module).variables);
  const variables = Object.keys(obj(d.variables)).filter((name) => obj(declared[name]).sensitive === true);

  const kind = kindOf(doc);
  if (kind === 'outputs') addOutputs(d);
  return { kind, outputs: [...outputs], variables, resourceCount: resources.size };
}

/** A change is sensitive when either side is: it prints the old value as well as the new one. */
function changeIsSensitive(change: Json): boolean {
  return maskHasSensitiveLeaf(change.before_sensitive) || maskHasSensitiveLeaf(change.after_sensitive);
}

function isStateFile(doc: Json): boolean {
  return typeof doc.version === 'number' && typeof doc.lineage === 'string';
}

function kindOf(doc: unknown): TerraformJsonKind {
  if (!isObject(doc)) return 'unknown';
  const entries = Object.entries(doc);
  // First: an output may have any name, including one of the keys tested below.
  if (entries.length > 0 && entries.every(([, v]) => isObject(v) && typeof v.sensitive === 'boolean' && 'value' in v)) return 'outputs';
  if (isObject(doc.planned_values) || isObject(doc.output_changes) || Array.isArray(doc.resource_changes)) return 'plan';
  if (isObject(doc.values) || isStateFile(doc)) return 'state';
  return entries.every(([key]) => NO_VALUES_KEYS.has(key)) ? 'no-values' : 'unknown';
}
