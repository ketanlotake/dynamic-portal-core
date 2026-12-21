/**
 * pnpm explain <tenant> [product|-] [screen] [--role id]
 * Without a product (or with "-"): the tenant-level screens (e.g. product selection).
 * Shows what that tenant and product get, without running the app: tenant chain, brand, every
 * screen with its override files and where each action goes; with a screen, its final JSON.
 */
import {
    contextOf,
    evaluate,
    inherit,
    menuFor,
    offered,
    resolveScreen,
    tenantChain,
    today,
} from '@portal/engine';
import { args, fail, scopeOf, source } from './lib.ts';

const { positional, options } = args();
const [tenant, productArg, screenId] = positional;
if (!tenant) fail('Usage: pnpm explain <tenant> [product|-] [screen] [--role id]');
const product = productArg === '-' ? undefined : productArg;

const [tenants, products, offerings, roles, menuEntries] = await Promise.all([
    source.tenants(),
    source.products(),
    source.offerings(),
    source.roles(),
    source.menu(),
]);
const chain = tenantChain(tenants, tenant);
if (!chain.length) fail(`Unknown tenant "${tenant}".`);
const { brand } = inherit(chain);
const selling = offered(chain, offerings, products, today());
const sells = selling.map((p) => p.id).join(', ');
if (product && !selling.some((p) => p.id === product))
    fail(`Tenant "${tenant}" does not sell "${product}" today. It sells: ${sells}`);
const scope = await scopeOf(tenant, product, options.role);
const permissions = roles.find((r) => r.id === scope.role)?.permissions ?? [];
const menu = product ? menuFor(menuEntries, scope, permissions) : [];

console.log(`Tenant chain: ${chain.map((t) => t.id).join(' → ')}`);
console.log(`Brand:        ${JSON.stringify(brand)}`);
console.log(
    `Product:      ${product ? selling.find((p) => p.id === product)?.name : '(none: tenant level)'}   Role: ${scope.role}`,
);
console.log(
    `Sells today:  ${selling.map((p) => `${p.id} "${p.name}"${p.until ? ` until ${p.until}` : ''}`).join(', ')}\n`,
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
        const entry = menu.find((m) => m.id === id);
        const menuText = entry ? `  menu "${entry.label}"` : '';
        console.log(
            `${id}${s.code ? ` (${s.code})` : ''}: "${s.title}" [${s.permission}]${menuText}${resolved.applied.length ? `  overrides: ${resolved.applied.join(', ')}` : ''}`,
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
