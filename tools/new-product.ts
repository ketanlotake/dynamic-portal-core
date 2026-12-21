/**
 * pnpm new:product <id> "<Name>" [--home <screen>]
 * Creates config/products/<id>.json. Then add it to tenants' "products" and put product-specific
 * screen parts in config/screens/<screen>/overrides/<id>.json.
 */
import { writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { args, configRoot, fail, source } from './lib.ts';

const { positional, options } = args();
const [id, name] = positional;
if (!id || !name || !/^[a-z][a-z0-9-]*$/.test(id))
    fail('Usage: pnpm new:product <id> "<Name>" [--home screen]');
const file = path.join(configRoot, 'products', `${id}.json`);
if (
    await access(file).then(
        () => true,
        () => false,
    )
)
    fail(`Product "${id}" already exists`);
const home = options.home ?? 'home';
if (!(await source.screenIds()).includes(home)) fail(`Home screen "${home}" not found`);
await writeFile(file, JSON.stringify({ id, name, description: 'TODO', home }, null, 2) + '\n');
console.log(
    `Created config/products/${id}.json. Add "${id}" to tenants' products, then run pnpm check:config.`,
);
