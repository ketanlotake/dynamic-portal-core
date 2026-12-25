import { NextResponse } from 'next/server';
import { acceptValues, CallRequestSchema, contextOf, type CallAnswer } from '@portal/engine';
import { openScreen } from '@/server/access.ts';
import { backend } from '@/server/backend.ts';
import { currentInstance, instanceFor, redirectFor } from '@/server/current.ts';
import { fail, guarded, returnedValues, type Params } from '@/server/http.ts';

/**
 * Runs a backend operation for a component's `{ "call": … }` change effect and returns values for
 * the form. Nothing is saved. Only operations the resolved screen declares can be called.
 */
export const POST = (request: Request, { params }: Params) =>
    guarded(async () => {
        const { tenant, product } = await params;
        const body = CallRequestSchema.safeParse(await request.json().catch(() => null));
        if (!body.success) return fail(400, 'Invalid request');
        const opened = await openScreen(tenant, product, body.data.screen);
        if (!opened) return fail(404, 'Screen not found');

        const component = opened.screen.nodes.get(body.data.component);
        const effect = component?.on?.change?.find((e) => 'call' in e && e.call === body.data.operation);
        if (!effect || !('call' in effect)) return fail(404, 'Operation not declared on this component');

        const instance = instanceFor(opened.screen, await currentInstance(tenant, product));
        if (redirectFor(opened.screen, instance) !== undefined)
            return fail(409, 'This screen is no longer open. Reload the page.');
        const context = contextOf(opened.workspace.scope);
        const saved = { data: instance?.data ?? {}, results: instance?.results ?? {} };
        const accepted = acceptValues(opened.screen, body.data.data, saved, context);
        if (accepted.wrongType.length) return fail(400, 'Invalid request');
        const known = { ...accepted.values, ...context };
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
