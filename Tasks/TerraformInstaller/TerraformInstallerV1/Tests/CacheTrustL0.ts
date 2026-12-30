import { cacheTrustSuite } from './CacheTrustSuite';
import { downloadTerraform } from '../src/terraform-installer';
import gpgVerifier = require('../src/gpg-verifier');
import cosignVerifier = require('../src/cosign-verifier');

const install = () => downloadTerraform('1.9.8');
cacheTrustSuite({ tool: 'terraform', install, signature: { input: 'requireGpgSignature', module: gpgVerifier, check: 'verifyGpgSignature', requiredAt: 2 } });
cacheTrustSuite({ tool: 'tofu', inputs: { binary: 'tofu' }, install, signature: { input: 'requireCosignVerification', module: cosignVerifier, check: 'verifyCosignSignature', requiredAt: 4 } });
