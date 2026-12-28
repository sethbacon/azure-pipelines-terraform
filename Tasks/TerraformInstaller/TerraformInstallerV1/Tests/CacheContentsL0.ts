import { downloadTerraform } from '../src/terraform-installer';
import { cacheContentsSuite } from './CacheContentsSuite';

cacheContentsSuite({ tool: 'terraform', install: () => downloadTerraform('1.9.8') });
cacheContentsSuite({ tool: 'tofu', inputs: { binary: 'tofu' }, install: () => downloadTerraform('1.9.8') });
