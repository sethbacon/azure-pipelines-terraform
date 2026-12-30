import { cacheTrustSuite } from './CacheTrustSuite';
import { downloadTerraformDocs } from '../src/terraform-docs-installer';

// terraform-docs publishes no signature.
cacheTrustSuite({ tool: 'terraform-docs', install: () => downloadTerraformDocs('1.9.8') });
