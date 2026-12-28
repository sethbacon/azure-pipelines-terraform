import { downloadPolicyAgent } from '../src/policy-agent-installer';
import { cacheContentsSuite } from './CacheContentsSuite';

for (const policyAgent of ['sentinel', 'tfpolicy', 'tfpolicy-plugin']) {
    cacheContentsSuite({ tool: policyAgent, inputs: { policyAgent }, install: () => downloadPolicyAgent('1.9.8') });
}
cacheContentsSuite({ tool: 'opa', inputs: { policyAgent: 'opa' }, install: () => downloadPolicyAgent('1.9.8'), raw: true });
