import 'server-only';
import { lookupParams, visibleInputs, type Option, type ResolvedScreen } from '@portal/engine';
import { backend } from './backend.ts';

/**
 * Options of every visible lookup field, sent with the page so the browser need not ask for them.
 * `key` says which parameter values they are for; the browser loads again when those change. A
 * failed lookup is left out, and the browser tries it.
 */
export async function pageOptions(
    screen: ResolvedScreen,
    values: Record<string, unknown>,
    scope: { tenant: string; product: string },
): Promise<Record<string, { key: string; options: Option[] }>> {
    const fields = visibleInputs(screen, values).filter((c) => c.optionsFrom);
    const loaded = await Promise.all(
        fields.map(async (c) => {
            const params = lookupParams(c, values);
            const found = await backend
                .lookup(c.optionsFrom!.lookup, { ...params, ...scope })
                .catch(() => null);
            return found ? [[c.id, { key: JSON.stringify(params), options: found.options }] as const] : [];
        }),
    );
    return Object.fromEntries(loaded.flat());
}
