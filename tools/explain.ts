/**
 * pnpm explain <tenant> [product|-] [screen] [--role id]
 * Without a product (or with "-"): the tenant-level screens (e.g. product selection).
 * Shows what that tenant and product get, without running the app: tenant chain, brand, every
 * screen with its override files and where each action goes; with a screen, its final JSON.
 */
import { contextOf, evaluate, inherit, resolveScreen, tenantChain } from '@portal/engine';
import { args, fail, scopeOf, source } from './lib.ts';

const { positional, options } = args();
const [tenant, productArg, screenId] = positional;
if (!tenant) fail('Usage: pnpm explain <tenant> [product|-] [screen] [--role id]');
const product = productArg === '-' ? undefined : productArg;

const [tenants, products] = await Promise.all([source.tenants(), source.products()]);
const chain = tenantChain(tenants, tenant);
if (!chain.length) fail(`Unknown tenant "${tenant}".`);
const { brand, products: offered } = inherit(chain);
if (product && !offered.includes(product))
    fail(`Tenant "${tenant}" does not offer "${product}". It offers: ${offered.join(', ')}`);
const scope = await scopeOf(tenant, product, options.role);

console.log(`Tenant chain: ${chain.map((t) => t.id).join(' → ')}`);
console.log(`Brand:        ${JSON.stringify(brand)}`);
console.log(
    `Product:      ${product ? products.find((p) => p.id === product)?.name : '(none: tenant level)'}   Role: ${scope.role}   Offers: ${offered.join(', ')}\n`,
);

if (screenId) {
    const resolved = await resolveScreen(source, scope, screenId);
    if (!resolved) fail(`Screen "${screenId}" does not exist or is not available here.`);
    console.log(`Overrides applied: ${resolved.applied.join(' → ') || 'none'}\n`);
    console.log(JSON.stringify(resolved.screen, null, 2));
} else {
    for (const id of await source.screenIds()) {
        const resolved = await resolveScreen(source, scope, id);
        if (!resolved) {
            console.log(`${id}: not available here`);
            continue;
        }
        const s = resolved.screen;
        const menu = s.menu ? `  menu "${s.menu.label}"` : '';
        console.log(
            `${id}${s.code ? ` (${s.code})` : ''}: "${s.title}" [${s.permission}]${menu}${resolved.applied.length ? `  overrides: ${resolved.applied.join(', ')}` : ''}`,
        );
        for (const a of s.actions) {
            const to =
                a.next.map((n) => (n.when ? `${n.to} if ${JSON.stringify(n.when)}` : n.to)).join(', else ') ||
                'stay';
            const hidden =
                a.visible !== undefined && !evaluate(a.visible, contextOf(scope), true)
                    ? '  (hidden for this role)'
                    : '';
            console.log(
                `   ${a.id} "${a.label}"${a.operation ? ` → op ${a.operation}` : ''}${a.kind === 'reset' ? ' (reset)' : ` → ${to}`}${hidden}`,
            );
        }
    }
}
