/**
 * pnpm new:tenant <id> "<Name>" [--parent <tenant>] [--products a,b] [--primary #rrggbb]
 * Creates config/tenants/<id>.json (sub-tenants go in their parent's folder) and, with --products,
 * config/offerings/<id>.json. A sub-tenant without --products sells what its parent sells.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { args, configRoot, fail, isId, source } from './lib.ts';

const { positional, options } = args();
const [id, name] = positional;
if (!id || !name || !isId(id))
    fail('Usage: pnpm new:tenant <id> "<Name>" [--parent p] [--products a,b] [--primary #rrggbb]');
const [tenants, products] = await Promise.all([source.tenants(), source.products()]);
if (tenants.some((t) => t.id === id)) fail(`Tenant "${id}" already exists`);
if (products.some((p) => p.id === id)) fail(`"${id}" is already a product`);
const parent = options.parent ? tenants.find((t) => t.id === options.parent) : undefined;
if (options.parent && !parent) fail(`Parent "${options.parent}" not found`);
const list = options.products?.split(',').filter(Boolean);
for (const p of list ?? []) if (!products.some((x) => x.id === p)) fail(`Product "${p}" not found`);
if (!parent && !list?.length) fail('A main tenant needs --products');

const tenant = {
    id,
    ...(parent ? { parent: parent.id } : {}),
    brand: { name, ...(options.primary ? { primary: options.primary } : {}) },
};
const dir = parent
    ? path.join(configRoot, 'tenants', parent.parent ?? parent.id)
    : path.join(configRoot, 'tenants');
await mkdir(dir, { recursive: true });
const files = [path.join(dir, `${id}.json`)];
await writeFile(files[0]!, JSON.stringify(tenant, null, 2) + '\n');
if (list?.length) {
    const offering = { tenant: id, products: list.map((product) => ({ product })) };
    files.push(path.join(configRoot, 'offerings', `${id}.json`));
    await mkdir(path.dirname(files[1]!), { recursive: true });
    await writeFile(files[1]!, JSON.stringify(offering, null, 2) + '\n');
}
const shown = files.map((f) => path.relative(path.join(configRoot, '..'), f).replaceAll('\\', '/'));
console.log(`Created ${shown.join(' and ')}. Run pnpm check:config.`);
