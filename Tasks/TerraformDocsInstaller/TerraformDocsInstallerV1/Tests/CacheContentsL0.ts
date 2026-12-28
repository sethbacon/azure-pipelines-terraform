import { downloadTerraformDocs } from '../src/terraform-docs-installer';
import { cacheContentsSuite } from './CacheContentsSuite';

cacheContentsSuite({ tool: 'terraform-docs', install: () => downloadTerraformDocs('1.9.8') });
