/**
 * pnpm new:tenant <id> "<Name>" [--parent <tenant>] [--products a,b] [--home <screen>] [--primary #rrggbb]
 * Creates config/tenants/<id>.json (sub-tenants go in their parent's folder) and, with --products,
 * config/offerings/<id>.json. A sub-tenant inherits what is left out. A main tenant needs --products;
 * its home is the tenant-level screen, and --home is only needed when there are several.
 */
import { OfferingSchema, TenantSchema } from '@portal/engine';
import {
    parseCommandArguments,
    exitWithError,
    isId,
    listScreensAtLevel,
    configSource,
    writeConfigFile,
    textOption,
} from './tool-helpers.ts';

const usage =
    'Usage: pnpm new:tenant <id> "<Name>" [--parent p] [--products a,b] [--home screen] [--primary #rrggbb]';
const { positionals, values: options } = parseCommandArguments(usage, {
    parent: textOption,
    products: textOption,
    home: textOption,
    primary: textOption,
});
const [id, name] = positionals;
if (!id || !name || !isId(id)) exitWithError(usage);
const [tenants, products] = await Promise.all([configSource.listTenants(), configSource.listProducts()]);
if (tenants.some((t) => t.id === id)) exitWithError(`Tenant "${id}" already exists`);
if (products.some((p) => p.id === id)) exitWithError(`"${id}" is already a product`);
const parent = options.parent ? tenants.find((t) => t.id === options.parent) : undefined;
if (options.parent && !parent) exitWithError(`Parent "${options.parent}" not found`);
const list = options.products?.split(',').filter(Boolean);
for (const p of list ?? []) if (!products.some((x) => x.id === p)) exitWithError(`Product "${p}" not found`);
if (!parent && !list?.length) exitWithError('A main tenant needs --products');

const homes = await listScreensAtLevel('tenant');
if (options.home && !homes.includes(options.home))
    exitWithError(`--home must be a tenant-level screen: ${homes.join(', ')}`);
if (!parent && !options.home && homes.length !== 1)
    exitWithError(
        `Choose the first screen with --home: ${homes.join(', ') || '(no tenant-level screen exists yet)'}`,
    );
const home = options.home ?? (parent ? undefined : homes[0]);

const folder = parent ? [parent.parent ?? parent.id] : [];
const created = [
    await writeConfigFile(['tenants', ...folder, `${id}.json`], TenantSchema, {
        id,
        ...(parent && { parent: parent.id }),
        brand: { name, ...(options.primary && { primary: options.primary }) },
        ...(home && { home }),
    }),
];
if (list?.length)
    created.push(
        await writeConfigFile(['offerings', `${id}.json`], OfferingSchema, {
            tenant: id,
            products: list.map((product) => ({ product })),
        }),
    );
console.log(`Created ${created.join(' and ')}. Run pnpm check:config.`);
