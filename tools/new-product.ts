/**
 * pnpm new:product <id> "<Name>" [--home <screen>]
 * Creates config/products/<id>.json. Then add it to config/offerings/<tenant>.json of the
 * tenants that sell it and put product-specific screen parts in config/screens/<screen>/overrides/<id>.json.
 */
import { ProductSchema } from '@portal/engine';
import {
    parseCommandArguments,
    exitWithError,
    isId,
    listScreensAtLevel,
    configSource,
    writeConfigFile,
    textOption,
} from './tool-helpers.ts';

const usage = 'Usage: pnpm new:product <id> "<Name>" [--home screen]';
const { positionals, values: options } = parseCommandArguments(usage, { home: textOption });
const [id, name] = positionals;
if (!id || !name || !isId(id)) exitWithError(usage);
if ((await configSource.listProducts()).some((p) => p.id === id))
    exitWithError(`Product "${id}" already exists`);
if ((await configSource.listTenants()).some((t) => t.id === id)) exitWithError(`"${id}" is already a tenant`);
const home = options.home ?? 'home';
if (!(await listScreensAtLevel('product')).includes(home))
    exitWithError(`Home "${home}" is not a product-level screen`);
const created = await writeConfigFile(['products', `${id}.json`], ProductSchema, {
    id,
    name,
    description: 'TODO',
    home,
});
console.log(
    `Created ${created}. Add "${id}" to config/offerings/<tenant>.json of each tenant that sells it, then run pnpm check:config.`,
);
