import { NextResponse } from 'next/server';
import {
    acceptValues,
    CallRequestSchema,
    contextOf,
    evaluate,
    fieldsRead,
    visibleInputs,
    walk,
    type CallAnswer,
} from '@portal/engine';
import { openScreen } from '@/server/screen-access.ts';
import { backend } from '@/server/backend-client.ts';
import { currentInstance, instanceFor, redirectFor } from '@/server/current-work.ts';
import { acceptWithOptions } from '@/server/lookup-options.ts';
import { fail, guarded, returnedValues, type Params } from '@/server/api-responses.ts';

/**
 * Runs a backend operation for a component's `{ "call": … }` change effect and returns values for
 * the form. Nothing is saved. Only operations the resolved screen declares can be called, and only when
 * the component is in use and the effect's `when` is true for the values the server accepts.
 */
export const POST = (request: Request, { params }: Params) =>
    guarded(async () => {
        const { tenant, product } = await params;
        const body = CallRequestSchema.safeParse(await request.json().catch(() => null));
        if (!body.success) return fail(400, 'Invalid request');
        const opened = await openScreen(tenant, product, body.data.screen);
        if (!opened) return fail(404, 'Screen not found');

        const component = opened.screen.nodes.get(body.data.component);
        const effects = (component?.on?.change ?? []).filter(
            (e) => 'call' in e && e.call === body.data.operation,
        );
        if (!component || !effects.length) return fail(404, 'Operation not declared on this component');

        const instance = instanceFor(opened.screen, await currentInstance(tenant, product));
        if (redirectFor(opened.screen, instance) !== undefined)
            return fail(409, 'This screen is no longer open. Reload the page.');
        const context = contextOf(opened.workspace.scope);
        const saved = { data: instance?.data ?? {}, results: instance?.results ?? {} };
        const nodes = walk(opened.screen);
        const reads = fieldsRead(
            effects,
            nodes.map((c) => [c.visible, c.disabled, c.value]),
        );
        const { data } = body.data;
        // Choices are asked for only when a rule or computed field reads the label of one.
        const accepted = nodes.some((c) => c.optionsFrom && reads.includes(`${c.id}Label`))
            ? await acceptWithOptions(
                  opened.screen,
                  data,
                  saved,
                  context,
                  { tenant, product },
                  new Map(),
                  false,
              )
            : acceptValues(opened.screen, data, saved, context);
        if (accepted.wrongType.length) return fail(400, 'Invalid request');
        const known = { ...accepted.values, ...context };
        const usable =
            visibleInputs(opened.screen, known).some((c) => c.id === component.id) &&
            !evaluate(component.disabled, known);
        const effect = effects.find((e) => usable && evaluate(e.when, known, true));
        if (!effect || !('call' in effect)) return fail(409, 'Not available with the values entered');
        const { values } = await backend.operation(body.data.operation, {
            tenant,
            product,
            data: effect.sends
                ? { ...Object.fromEntries(effect.sends.map((id) => [id, known[id]])), ...context }
                : known,
        });
        const { inputs, others } = returnedValues(opened.screen, values);
        return NextResponse.json<CallAnswer>({ values: { ...others, ...inputs } });
    });
