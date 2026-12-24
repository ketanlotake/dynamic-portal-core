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
import { currentInstance, leaveCurrentInstance, setCurrentInstance } from '@/server/current.ts';
import { fail, guarded, type Params } from '@/server/http.ts';

const Body = z.object({
    screen: z.string(),
    action: z.string(),
    /** When the data the screen shows was saved. */
    savedAt: z.string().optional(),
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
        if (opened.status !== 'ok') return fail(404, 'Screen not found');
        const { workspace, screen } = opened;

        let instance = await currentInstance(tenant, product);
        if (screen.needsInstance && !instance) return fail(409, 'Start from the first screen');
        // Another tab may have changed or replaced the work: never act on data the user has not seen.
        if (screen.needsInstance && instance?.updatedAt !== body.data.savedAt)
            return fail(409, 'This data was changed elsewhere. Reload and try again.');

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

        if (action.fresh) await leaveCurrentInstance(tenant, product);
        else await setCurrentInstance(tenant, product, instance.id);

        return NextResponse.json({ next: next ?? null });
    });
