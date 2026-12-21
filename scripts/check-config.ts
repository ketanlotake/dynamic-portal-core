/**
 * pnpm check:config — checks every file in ./config and ./requirements, then resolves every screen
 * for every tenant × product × role. Run it after any change; it is the definition of "valid".
 */
import { checkAll, products, report, screenIds, tenants } from './lib/config.ts';

const resolved = await checkAll();
report(`Configuration OK: ${tenants.length} tenants, ${products.length} products, ${screenIds.length} screens, ${resolved} resolved views.`);
