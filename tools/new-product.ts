/**
 * pnpm new:product <id> "<Name>" [--home <screen>]
 * Creates config/products/<id>.json. Then add it to config/offerings/<tenant>.json of the
 * tenants that sell it and put product-specific screen parts in config/screens/<screen>/overrides/<id>.json.
 */
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { args, configRoot, fail, isId, source } from './lib.ts';

const { positional, options } = args();
const [id, name] = positional;
if (!id || !name || !isId(id)) fail('Usage: pnpm new:product <id> "<Name>" [--home screen]');
const file = path.join(configRoot, 'products', `${id}.json`);
if (existsSync(file)) fail(`Product "${id}" already exists`);
if ((await source.tenants()).some((t) => t.id === id)) fail(`"${id}" is already a tenant`);
const home = options.home ?? 'home';
if (!(await source.screenIds()).includes(home)) fail(`Home screen "${home}" not found`);
await writeFile(file, JSON.stringify({ id, name, description: 'TODO', home }, null, 2) + '\n');
console.log(
    `Created config/products/${id}.json. Add "${id}" to config/offerings/<tenant>.json of each tenant that sells it, then run pnpm check:config.`,
);
