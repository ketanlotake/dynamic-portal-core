/**
 * pnpm new:tenant <id> "<Name>" [--parent <tenant>] [--products a,b] [--home <screen>] [--primary #rrggbb]
 * Creates config/tenants/<id>.json (sub-tenants go in their parent's folder) and, with --products,
 * config/offerings/<id>.json. A sub-tenant inherits what is left out. A main tenant needs --products;
 * its home is the tenant-level screen, and --home is only needed when there are several.
 */
import { OfferingSchema, TenantSchema } from '@portal/engine';
import { args, fail, isId, screensAt, source, writeConfig, text } from './tool-helpers.ts';

const usage =
    'Usage: pnpm new:tenant <id> "<Name>" [--parent p] [--products a,b] [--home screen] [--primary #rrggbb]';
const { positionals, values: options } = args(usage, {
    parent: text,
    products: text,
    home: text,
    primary: text,
});
const [id, name] = positionals;
if (!id || !name || !isId(id)) fail(usage);
const [tenants, products] = await Promise.all([source.tenants(), source.products()]);
if (tenants.some((t) => t.id === id)) fail(`Tenant "${id}" already exists`);
if (products.some((p) => p.id === id)) fail(`"${id}" is already a product`);
const parent = options.parent ? tenants.find((t) => t.id === options.parent) : undefined;
if (options.parent && !parent) fail(`Parent "${options.parent}" not found`);
const list = options.products?.split(',').filter(Boolean);
for (const p of list ?? []) if (!products.some((x) => x.id === p)) fail(`Product "${p}" not found`);
if (!parent && !list?.length) fail('A main tenant needs --products');

const homes = await screensAt('tenant');
if (options.home && !homes.includes(options.home))
    fail(`--home must be a tenant-level screen: ${homes.join(', ')}`);
if (!parent && !options.home && homes.length !== 1)
    fail(`Choose the first screen with --home: ${homes.join(', ') || '(no tenant-level screen exists yet)'}`);
const home = options.home ?? (parent ? undefined : homes[0]);

const folder = parent ? [parent.parent ?? parent.id] : [];
const created = [
    await writeConfig(['tenants', ...folder, `${id}.json`], TenantSchema, {
        id,
        ...(parent && { parent: parent.id }),
        brand: { name, ...(options.primary && { primary: options.primary }) },
        ...(home && { home }),
    }),
];
if (list?.length)
    created.push(
        await writeConfig(['offerings', `${id}.json`], OfferingSchema, {
            tenant: id,
            products: list.map((product) => ({ product })),
        }),
    );
console.log(`Created ${created.join(' and ')}. Run pnpm check:config.`);
