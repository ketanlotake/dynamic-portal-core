import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
    contextOf,
    decideNext,
    evaluate,
    hiddenInputs,
    isValid,
    pickVisible,
    validateScreen,
    withComputed,
} from '@portal/engine';
import { openScreen } from '@/server/access.ts';
import { backend } from '@/server/backend.ts';
import { denied, fail, guarded, type Params } from '@/server/http.ts';

const Body = z.object({
    screen: z.string(),
    action: z.string(),
    instance: z.string().optional(),
    data: z.record(z.string(), z.unknown()).default({}),
});

/**
 * The one endpoint every screen action posts to. The server repeats every check the browser did:
 * access → action allowed → computed values → validation → save → backend operation → next screen.
 */
export const POST = (request: Request, { params }: Params) =>
    guarded(async () => {
        const { tenant, product } = await params;
        const body = Body.safeParse(await request.json().catch(() => null));
        if (!body.success) return fail(400, 'Invalid request');

        const opened = await openScreen(tenant, product, body.data.screen);
        if (opened.status !== 'ok') return denied(opened);
        const { workspace, screen } = opened;

        let instance = body.data.instance ? await backend.getInstance(body.data.instance) : undefined;
        if (instance && (instance.tenant !== tenant || instance.product !== product))
            return fail(404, 'Not found');
        if (screen.needsInstance && !instance) return fail(409, 'Start from the first screen');

        const context = { ...contextOf(workspace.scope), ...instance?.data };
        const data = withComputed(screen.components, body.data.data, context);
        const input = { ...context, ...data };
        const action = screen.actions.find((a) => a.id === body.data.action);
        if (
            !action ||
            action.kind !== 'submit' ||
            !evaluate(action.visible, input, true) ||
            evaluate(action.disabled, input)
        )
            return fail(404, 'Action not available');

        if (action.validate) {
            const result = validateScreen(screen, data, context, action.id);
            if (!isValid(result)) return NextResponse.json(result, { status: 422 });
        }

        instance ??= await backend.createInstance(tenant, product);
        const merged = { ...instance.data, ...pickVisible(screen.components, data, context) };
        for (const id of hiddenInputs(screen.components, { ...context, ...merged })) delete merged[id];
        instance.data = merged;

        if (action.operation) {
            const { values } = await backend.operation(action.operation, {
                tenant,
                product,
                instanceId: instance.id,
                data: merged,
            });
            Object.assign(instance.data, values);
        }

        let next = decideNext(action, { ...contextOf(workspace.scope), ...instance.data });
        if (next === '@back') next = instance.history.pop() ?? workspace.product?.home;
        else if (next && next !== screen.id) instance.history.push(screen.id);
        await backend.saveInstance(instance);

        return NextResponse.json({ instance: action.fresh ? null : instance.id, next: next ?? null });
    });
