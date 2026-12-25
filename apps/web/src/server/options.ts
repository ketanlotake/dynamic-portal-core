import 'server-only';
import {
    isFilled,
    lookupParams,
    visibleInputs,
    type Input,
    type Option,
    type ResolvedScreen,
    type TreeNode,
} from '@portal/engine';
import { backend } from './backend.ts';

type Place = { tenant: string; product: string };

/** Options of these lookup fields, by id. A failed lookup is left out unless `strict`. */
async function load(fields: readonly TreeNode[], input: Input, place: Place, strict = false) {
    const loaded = await Promise.all(
        fields.map(async (c) => {
            const params = lookupParams(c, input);
            const { options } = await backend
                .lookup(c.optionsFrom!.lookup, { ...params, ...place })
                .catch((error: unknown) => {
                    if (strict) throw error;
                    return { options: undefined };
                });
            return options ? [[c.id, { key: JSON.stringify(params), options }] as const] : [];
        }),
    );
    return Object.fromEntries(loaded.flat());
}

const lookups = (screen: ResolvedScreen, input: Input) =>
    visibleInputs(screen, input).filter((c) => c.optionsFrom);

/**
 * Options of every visible lookup field, sent with the page so the browser need not ask for them.
 * `key` says which parameter values they are for; the browser loads again when those change. A
 * failed lookup is left out, and the browser tries it.
 */
export const pageOptions = (screen: ResolvedScreen, input: Input, place: Place) =>
    load(lookups(screen, input), input, place);

/**
 * Options the server needs to check chosen values (`validate`) and to save their labels. When it
 * checks, a failed lookup fails the action: an unchecked value is never accepted.
 */
export async function chosenOptions(
    screen: ResolvedScreen,
    input: Input,
    place: Place,
    validate: boolean,
): Promise<Record<string, Option[]>> {
    const fields = lookups(screen, input).filter((c) => isFilled(input[c.id]) && (validate || c.keepLabel));
    const loaded = await load(fields, input, place, validate);
    return Object.fromEntries(Object.entries(loaded).map(([id, { options }]) => [id, options]));
}
