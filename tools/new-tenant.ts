/**
 * pnpm new:tenant <id> "<Name>" [--parent <tenant>] [--products a,b] [--primary #rrggbb]
 * Creates config/tenants/<id>.json (sub-tenants go in their parent's folder).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { args, configRoot, fail, source } from './lib.ts';

const { positional, options } = args();
const [id, name] = positional;
if (!id || !name || !/^[a-z][a-z0-9-]*$/.test(id))
    fail('Usage: pnpm new:tenant <id> "<Name>" [--parent p] [--products a,b] [--primary #rrggbb]');
const [tenants, products] = await Promise.all([source.tenants(), source.products()]);
if (tenants.some((t) => t.id === id)) fail(`Tenant "${id}" already exists`);
const parent = options.parent ? tenants.find((t) => t.id === options.parent) : undefined;
if (options.parent && !parent) fail(`Parent "${options.parent}" not found`);
const list = options.products?.split(',').filter(Boolean);
for (const p of list ?? []) if (!products.some((x) => x.id === p)) fail(`Product "${p}" not found`);
if (!parent && !list?.length) fail('A main tenant needs --products');

const tenant = {
    id,
    ...(parent ? { parent: parent.id } : {}),
    brand: { name, ...(options.primary ? { primary: options.primary } : {}) },
    ...(list?.length ? { products: list } : {}),
};
const dir = parent
    ? path.join(configRoot, 'tenants', parent.parent ?? parent.id)
    : path.join(configRoot, 'tenants');
await mkdir(dir, { recursive: true });
await writeFile(path.join(dir, `${id}.json`), JSON.stringify(tenant, null, 2) + '\n');
console.log(
    `Created ${path.relative(path.join(configRoot, '..'), path.join(dir, `${id}.json`)).replaceAll('\\', '/')}. Run pnpm check:config.`,
);
