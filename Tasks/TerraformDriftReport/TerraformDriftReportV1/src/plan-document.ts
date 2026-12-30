import { Plan } from '@4cloudguru/terraform-drift-contract';

/**
 * A plan with no resources at all has no `resource_changes` key (Terraform 1.17.2
 * leaves the empty list out), and the drift contract reads a document without that
 * key as "not a plan". `planned_values` tells the two apart: every plan has it, and
 * a state, an empty document or another file does not.
 */
export function withResourceChanges(document: Plan): Plan {
    const doc = document as unknown;
    if (typeof doc !== 'object' || doc === null || Array.isArray(doc) || 'resource_changes' in doc) return document;
    const planned = (doc as { planned_values?: unknown }).planned_values;
    if (typeof planned !== 'object' || planned === null) return document;
    return { ...document, resource_changes: [] };
}
