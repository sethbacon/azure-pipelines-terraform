import * as assert from 'assert';
import { scanSensitiveValues, SensitiveScan } from '../src/results/sensitive-scan';

/**
 * Direct tests for the scan that decides whether a Terraform JSON document may be
 * printed or left on disk without a warning.
 *
 * The shapes below were taken from terraform 1.17.2 (`show -json` of a plan, of a
 * state and of an empty workspace, `output -json`, `validate -json`, `version
 * -json`, `providers schema -json`, `state pull`), reduced to the parts the scan reads. Each
 * plan case marks exactly ONE place, so removing the code that reads that place
 * fails the case with its name.
 */

const resource = (address: string, sensitive_values: unknown) =>
    ({ address, mode: 'managed', type: 'terraform_data', name: 'a', values: { input: 'v' }, sensitive_values });
const change = (address: string, before_sensitive: unknown, after_sensitive: unknown) =>
    ({ address, change: { actions: ['update'], before: { input: 'v' }, after: { input: 'v' }, before_sensitive, after_sensitive } });
const plan = (extra: Record<string, unknown>) =>
    ({ format_version: '1.2', terraform_version: '1.17.2', planned_values: { root_module: {} }, resource_changes: [], ...extra });
const state = (values: Record<string, unknown>) =>
    ({ format_version: '1.0', terraform_version: '1.17.2', values });

const found = (s: SensitiveScan) => [s.outputs.length, s.variables.length, s.resourceCount];

describe('scanSensitiveValues', () => {
    describe('state', () => {
        it('finds a sensitive output and names it', () => {
            const s = scanSensitiveValues(state({ outputs: {
                db_password: { sensitive: true, type: 'string', value: 'v' },
                app_name: { sensitive: false, type: 'string', value: 'v' },
            } }));
            assert.strictEqual(s.kind, 'state');
            assert.deepStrictEqual(s.outputs, ['db_password']);
        });

        it('finds a sensitive attribute in the root module', () => {
            const s = scanSensitiveValues(state({ root_module: { resources: [resource('a.a', { input: { secret: true } }), resource('a.b', {})] } }));
            assert.deepStrictEqual(found(s), [0, 0, 1]);
        });

        it('finds a sensitive attribute in a nested child module', () => {
            const s = scanSensitiveValues(state({ root_module: { child_modules: [{ address: 'module.m', child_modules: [
                { address: 'module.m.module.n', resources: [resource('module.m.module.n.a.a', { input: true })] },
            ] }] } }));
            assert.deepStrictEqual(found(s), [0, 0, 1]);
        });

        it('reports nothing for a state without marks', () => {
            const s = scanSensitiveValues(state({ outputs: { app_name: { sensitive: false, value: 'v' } }, root_module: { resources: [resource('a.a', {})] } }));
            assert.strictEqual(s.kind, 'state');
            assert.deepStrictEqual(found(s), [0, 0, 0]);
        });
    });

    describe('state file', () => {
        const file = (extra: Record<string, unknown>) =>
            ({ version: 4, terraform_version: '1.17.2', serial: 1, lineage: 'l', outputs: {}, resources: [], check_results: null, ...extra });
        const MARK = [[{ type: 'get_attr', value: 'input' }]];
        const entry = (name: string, ...sensitive_attributes: unknown[]) =>
            ({ mode: 'managed', type: 'terraform_data', name, instances: sensitive_attributes.map(marks => ({ attributes: { input: 'v' }, sensitive_attributes: marks })) });

        it('finds a sensitive output and names it', () => {
            const s = scanSensitiveValues(file({ outputs: { pw: { value: 'v', type: 'string', sensitive: true }, open: { value: 'v', type: 'string' } } }));
            assert.strictEqual(s.kind, 'state');
            assert.deepStrictEqual(s.outputs, ['pw']);
        });

        it('counts every instance with a sensitive attribute, also when modules use the same name', () => {
            const s = scanSensitiveValues(file({ resources: [
                entry('a', MARK, [], MARK), { ...entry('a', MARK), module: 'module.m' }, { ...entry('a', MARK), mode: 'data' }, entry('b', [], undefined),
            ] }));
            assert.deepStrictEqual(found(s), [0, 0, 4]);
        });

        it('reports nothing for one without marks', () => {
            const s = scanSensitiveValues(file({}));
            assert.strictEqual(s.kind, 'state');
            assert.deepStrictEqual(found(s), [0, 0, 0]);
        });
    });

    describe('plan', () => {
        const PLACES: Array<[string, Record<string, unknown>, number[]]> = [
            ['planned_values outputs', { planned_values: { outputs: { pw: { sensitive: true, value: 'v' } } } }, [1, 0, 0]],
            ['planned_values resources', { planned_values: { root_module: { resources: [resource('a.a', { input: true })] } } }, [0, 0, 1]],
            ['output_changes, new value', { output_changes: { pw: { before_sensitive: false, after_sensitive: true } } }, [1, 0, 0]],
            ['output_changes, value being removed', { output_changes: { pw: { before_sensitive: true, after_sensitive: false } } }, [1, 0, 0]],
            ['resource_changes, new value', { resource_changes: [change('a.a', false, { input: true })] }, [0, 0, 1]],
            ['resource_changes, value being replaced or destroyed', { resource_changes: [change('a.a', { input: true }, false)] }, [0, 0, 1]],
            ['resource_drift', { resource_drift: [change('a.a', { input: true }, {})] }, [0, 0, 1]],
            ['deferred_changes', { deferred_changes: [{ reason: 'provider_config_unknown', resource_change: change('a.a', {}, { input: true }) }] }, [0, 0, 1]],
            ['action_invocations', { action_invocations: [{ address: 'action.x.y', config_sensitive: { token: true } }] }, [0, 0, 1]],
            ['deferred_action_invocations', { deferred_action_invocations: [{ reason: 'r', action_invocation: { address: 'action.x.y', config_sensitive: { token: true } } }] }, [0, 0, 1]],
            ['prior_state outputs', { prior_state: state({ outputs: { pw: { sensitive: true, value: 'v' } } }) }, [1, 0, 0]],
            ['prior_state resources', { prior_state: state({ root_module: { resources: [resource('data.a.a', { input: true })] } }) }, [0, 0, 1]],
            ['a sensitive input variable', { variables: { pw: { value: 'v' }, plain: { value: 'v' } }, configuration: { root_module: { variables: { pw: { sensitive: true }, plain: {} } } } }, [0, 1, 0]],
        ];
        for (const [place, extra, expected] of PLACES) {
            it(`finds a mark in ${place}`, () => {
                const s = scanSensitiveValues(plan(extra));
                assert.strictEqual(s.kind, 'plan');
                assert.deepStrictEqual(found(s), expected);
            });
        }

        it('counts a resource once when several places mark it', () => {
            const s = scanSensitiveValues(plan({
                planned_values: { root_module: { resources: [resource('a.a', { input: true })] } },
                resource_changes: [change('a.a', { input: true }, { input: true })],
                prior_state: state({ root_module: { resources: [resource('a.a', { input: true })] } }),
            }));
            assert.strictEqual(s.resourceCount, 1);
        });

        it('counts entries without an address', () => {
            const entry = { change: { after_sensitive: { input: true } } };
            assert.strictEqual(scanSensitiveValues(plan({ resource_changes: [entry, entry] })).resourceCount, 2);
        });

        it('reports nothing for a plan without marks', () => {
            const s = scanSensitiveValues(plan({ variables: { plain: { value: 'v' } }, output_changes: { o: { before_sensitive: false, after_sensitive: false } } }));
            assert.strictEqual(s.kind, 'plan');
            assert.deepStrictEqual(found(s), [0, 0, 0]);
        });
    });

    describe('output map', () => {
        it('finds a sensitive output', () => {
            const s = scanSensitiveValues({ pw: { sensitive: true, type: 'string', value: 'v' }, plain: { sensitive: false, type: 'string', value: 'v' } });
            assert.strictEqual(s.kind, 'outputs');
            assert.deepStrictEqual(s.outputs, ['pw']);
        });

        it('is recognised when an output has the name of a state key', () => {
            const s = scanSensitiveValues({ values: { sensitive: true, type: 'string', value: 'v' } });
            assert.strictEqual(s.kind, 'outputs');
            assert.deepStrictEqual(s.outputs, ['values']);
        });
    });

    it('recognises documents that hold no values', () => {
        for (const doc of [
            {},
            { format_version: '1.0' }, // show -json in an empty workspace
            { format_version: '1.0', valid: true, error_count: 0, warning_count: 0, diagnostics: [] },
            { format_version: '1.0', terraform_version: '1.17.2', platform: 'linux_amd64', provider_selections: {}, terraform_outdated: false },
            { format_version: '1.0', provider_schemas: { p: { provider: { block: { attributes: { token: { sensitive: true } } } } } } },
        ]) {
            const s = scanSensitiveValues(doc);
            assert.strictEqual(s.kind, 'no-values', JSON.stringify(doc));
            assert.deepStrictEqual(found(s), [0, 0, 0]);
        }
    });

    it('does not claim to have read anything else', () => {
        for (const doc of [null, 'a single output value', 7, [], [{ sensitive: false, value: 'v' }],
            { format_version: '9.0', something_new: { secret: 'v' } }, { values: 'not an object' }, { outputs: { pw: { sensitive: true } } },
            { version: 4 }, { lineage: 'l' }]) {
            assert.strictEqual(scanSensitiveValues(doc).kind, 'unknown', JSON.stringify(doc));
        }
    });

    it('tolerates malformed entries', () => {
        const s = scanSensitiveValues(plan({ planned_values: { outputs: { a: null, b: 'x' }, root_module: { resources: [null, 'x'], child_modules: 'x' } }, resource_changes: [null, {}, { change: null }], variables: { v: null } }));
        assert.deepStrictEqual(found(s), [0, 0, 0]);
    });
});
