/**
 * pnpm explain <tenant> <product> [screen] — prints what a user of that tenant and product gets:
 * the override files applied (in order) and the final screen JSON. Without a screen: the menu,
 * all screens and where each action leads. Made for people and AI agents checking a change.
 */
import { evaluate } from '../src/core/rules.ts';
import { resolveScreen } from '../src/core/resolve.ts';
import { effectiveTenant, ruleContext, tenantChain } from '../src/core/scope.ts';
import { appliedOverrides, products, scopeOf, screenIds, source, tenants } from './lib/config.ts';

const [tenant, product, screenId] = process.argv.slice(2);
const usage = 'Usage: pnpm explain <tenant> <product> [screen]';
if (!tenant || !product) {
    console.error(usage);
    process.exit(1);
}
const chain = tenantChain(tenants, tenant);
if (!chain.length) throw new Error(`Unknown tenant "${tenant}". Tenants: ${tenants.map((t) => t.id).join(', ')}`);
const { brand, products: offered } = effectiveTenant(chain);
if (!offered.includes(product)) throw new Error(`Tenant "${tenant}" does not offer "${product}". It offers: ${offered.join(', ')}`);
const scope = scopeOf(tenant, product);

console.log(`Tenant chain: ${chain.map((t) => t.id).join(' → ')}   Brand: ${JSON.stringify(brand)}`);
console.log(`Product: ${products.find((p) => p.id === product)?.name} (home: ${products.find((p) => p.id === product)?.home})\n`);

if (screenId) {
    const screen = await resolveScreen(source, scope, screenId);
    if (!screen) throw new Error(`Screen "${screenId}" does not exist or is not available here.`);
    const applied = appliedOverrides(screenId, scope);
    console.log(`Override files applied: ${applied.length ? applied.map((s) => `${screenId}/${s}.json`).join(' → ') : 'none'}\n`);
    console.log(JSON.stringify(screen, null, 2));
} else {
    for (const id of screenIds) {
        const screen = await resolveScreen(source, scope, id);
        if (!screen) {
            console.log(`- ${id}: not available here`);
            continue;
        }
        const applied = appliedOverrides(id, scope);
        console.log(`- ${id}: "${screen.title}" [${screen.permission}]${screen.menu ? ` menu "${screen.menu.label}"` : ''}${applied.length ? `  overrides: ${applied.join(', ')}` : ''}`);
        for (const a of screen.actions) {
            const targets = a.next.map((n) => (n.when ? `${n.to} if ${JSON.stringify(n.when)}` : n.to)).join(', else ');
            const hidden = a.visible !== undefined && !evaluate(a.visible, ruleContext(scope), true) ? ' (hidden for this role)' : '';
            console.log(`    ${a.id} "${a.label}"${a.handler ? ` handler:${a.handler}` : ''} → ${targets || 'stay'}${hidden}`);
        }
    }
}
