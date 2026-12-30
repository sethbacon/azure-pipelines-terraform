import { cacheTrustSuite } from './CacheTrustSuite';
import { downloadPolicyAgent } from '../src/policy-agent-installer';
import gpgVerifier = require('../src/gpg-verifier');

const install = () => downloadPolicyAgent('1.9.8');
cacheTrustSuite({ tool: 'sentinel', inputs: { policyAgent: 'sentinel' }, install, signature: { input: 'requireGpgSignature', module: gpgVerifier, check: 'verifyGpgSignature', requiredAt: 2 } });
// OPA publishes no signature.
cacheTrustSuite({ tool: 'opa', inputs: { policyAgent: 'opa' }, install });
