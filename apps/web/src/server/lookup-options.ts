import 'server-only';
import {
    acceptSubmittedValues,
    isFilled,
    lookupParams,
    visibleInputs,
    type RuleInput,
    type Option,
    type ResolvedScreen,
    type SavedValues,
    type ComponentNode,
} from '@portal/engine';
import { backendClient } from './backend-client.ts';

type TenantProduct = { tenant: string; product: string };
/** Lookups already asked for by this request, so one with the same parameters is not asked twice. */
export type LookupRequests = Map<string, ReturnType<typeof backendClient.getLookupOptions>>;

/** Options of these lookup fields, by id. A failed lookup is left out (backend-client.ts logs it) unless `strict`. */
async function loadOptions(
    fields: readonly ComponentNode[],
    input: RuleInput,
    tenantProduct: TenantProduct,
    lookupRequests: LookupRequests = new Map(),
    strict = false,
) {
    const loaded = await Promise.all(
        fields.map(async (field) => {
            const params = lookupParams(field, input);
            const key = JSON.stringify(params);
            const { lookup } = field.optionsFrom!;
            const answer =
                lookupRequests.get(lookup + key) ??
                backendClient.getLookupOptions(lookup, { ...params, ...tenantProduct });
            lookupRequests.set(lookup + key, answer);
            const { options } = await answer.catch((error: unknown) => {
                if (strict) throw error;
                return { options: undefined };
            });
            return options ? [[field.id, { key, options }] as const] : [];
        }),
    );
    return Object.fromEntries(loaded.flat());
}

const visibleLookupFields = (screen: ResolvedScreen, input: RuleInput) =>
    visibleInputs(screen, input).filter((field) => field.optionsFrom);

/**
 * Options of every visible lookup field, sent with the page so the browser need not ask for them.
 * `key` says which parameter values they are for; the browser loads again when those change. A
 * failed lookup is left out, and the browser tries it.
 */
export const loadPageOptions = (screen: ResolvedScreen, input: RuleInput, tenantProduct: TenantProduct) =>
    loadOptions(visibleLookupFields(screen, input), input, tenantProduct);

/**
 * Options the server needs to check chosen values and to save their labels. For an action that
 * validates, a failed lookup fails the action: an unchecked value is never accepted.
 */
export async function loadChosenOptions(
    screen: ResolvedScreen,
    input: RuleInput,
    tenantProduct: TenantProduct,
    lookupRequests: LookupRequests,
    validate: boolean,
): Promise<Record<string, Option[]>> {
    const fields = visibleLookupFields(screen, input).filter((field) => isFilled(input[field.id]));
    const loaded = await loadOptions(fields, input, tenantProduct, lookupRequests, validate);
    return Object.fromEntries(Object.entries(loaded).map(([id, { options }]) => [id, options]));
}

/**
 * `acceptSubmittedValues` with the choices known. A chosen label can show another lookup field, so it repeats
 * until no other choices are needed.
 */
export async function acceptValuesWithOptions(
    screen: ResolvedScreen,
    submitted: RuleInput,
    saved: SavedValues,
    context: RuleInput,
    tenantProduct: TenantProduct,
    lookupRequests: LookupRequests,
    validate: boolean,
) {
    let options: Record<string, Option[]> = {};
    let accepted = acceptSubmittedValues(screen, submitted, saved, context);
    for (let round = 0; round <= screen.nodes.size && !accepted.wrongType.length; round++) {
        const next = await loadChosenOptions(
            screen,
            { ...accepted.values, ...context },
            tenantProduct,
            lookupRequests,
            validate,
        );
        if (JSON.stringify(next) === JSON.stringify(options)) break;
        options = next;
        accepted = acceptSubmittedValues(screen, submitted, saved, context, options);
    }
    return { ...accepted, options };
}
