import 'server-only';
import {
    acceptValues,
    isFilled,
    lookupParams,
    visibleInputs,
    type Input,
    type Option,
    type ResolvedScreen,
    type Saved,
    type TreeNode,
} from '@portal/engine';
import { backend } from './backend-client.ts';

type Place = { tenant: string; product: string };
/** Lookups already asked for by this request, so one with the same parameters is not asked twice. */
export type Asked = Map<string, ReturnType<typeof backend.lookup>>;

/** Options of these lookup fields, by id. A failed lookup is left out (backend.ts logs it) unless `strict`. */
async function load(
    fields: readonly TreeNode[],
    input: Input,
    place: Place,
    asked: Asked = new Map(),
    strict = false,
) {
    const loaded = await Promise.all(
        fields.map(async (c) => {
            const params = lookupParams(c, input);
            const key = JSON.stringify(params);
            const { lookup } = c.optionsFrom!;
            const answer = asked.get(lookup + key) ?? backend.lookup(lookup, { ...params, ...place });
            asked.set(lookup + key, answer);
            const { options } = await answer.catch((error: unknown) => {
                if (strict) throw error;
                return { options: undefined };
            });
            return options ? [[c.id, { key, options }] as const] : [];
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
 * Options the server needs to check chosen values and to save their labels. For an action that
 * validates, a failed lookup fails the action: an unchecked value is never accepted.
 */
export async function chosenOptions(
    screen: ResolvedScreen,
    input: Input,
    place: Place,
    asked: Asked,
    validate: boolean,
): Promise<Record<string, Option[]>> {
    const fields = lookups(screen, input).filter((c) => isFilled(input[c.id]));
    const loaded = await load(fields, input, place, asked, validate);
    return Object.fromEntries(Object.entries(loaded).map(([id, { options }]) => [id, options]));
}

/**
 * `acceptValues` with the choices known. A chosen label can show another lookup field, so it repeats
 * until no other choices are needed.
 */
export async function acceptWithOptions(
    screen: ResolvedScreen,
    sent: Input,
    saved: Saved,
    context: Input,
    place: Place,
    asked: Asked,
    validate: boolean,
) {
    let options: Record<string, Option[]> = {};
    let accepted = acceptValues(screen, sent, saved, context);
    for (let round = 0; round <= screen.nodes.size && !accepted.wrongType.length; round++) {
        const next = await chosenOptions(screen, { ...accepted.values, ...context }, place, asked, validate);
        if (JSON.stringify(next) === JSON.stringify(options)) break;
        options = next;
        accepted = acceptValues(screen, sent, saved, context, options);
    }
    return { ...accepted, options };
}
