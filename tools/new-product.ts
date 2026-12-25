/**
 * pnpm new:product <id> "<Name>" [--home <screen>]
 * Creates config/products/<id>.json. Then add it to config/offerings/<tenant>.json of the
 * tenants that sell it and put product-specific screen parts in config/screens/<screen>/overrides/<id>.json.
 */
import { ProductSchema } from '@portal/engine';
import { args, fail, isId, screensAt, source, writeConfig, text } from './tool-helpers.ts';

const usage = 'Usage: pnpm new:product <id> "<Name>" [--home screen]';
const { positionals, values: options } = args(usage, { home: text });
const [id, name] = positionals;
if (!id || !name || !isId(id)) fail(usage);
if ((await source.products()).some((p) => p.id === id)) fail(`Product "${id}" already exists`);
if ((await source.tenants()).some((t) => t.id === id)) fail(`"${id}" is already a tenant`);
const home = options.home ?? 'home';
if (!(await screensAt('product')).includes(home)) fail(`Home "${home}" is not a product-level screen`);
const created = await writeConfig(['products', `${id}.json`], ProductSchema, {
    id,
    name,
    description: 'TODO',
    home,
});
console.log(
    `Created ${created}. Add "${id}" to config/offerings/<tenant>.json of each tenant that sells it, then run pnpm check:config.`,
);
