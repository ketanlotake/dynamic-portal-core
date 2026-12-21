import { NextResponse } from 'next/server';
import { z } from 'zod';
import { pickVisible, validate } from '@/core/fields.ts';
import { decideNext } from '@/core/resolve.ts';
import { evaluate } from '@/core/rules.ts';
import { ruleContext } from '@/core/scope.ts';
import { handlers } from '@/server/handlers.ts';
import { instanceStore } from '@/server/store.ts';
import { openScreen } from '@/server/workspace.ts';

const Body = z.object({
    screen: z.string(),
    action: z.string(),
    instance: z.string().optional(),
    data: z.record(z.string(), z.unknown()).default({}),
});

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/**
 * The one endpoint every screen action posts to:
 * check access → validate → save → run handler → decide next screen.
 */
export async function POST(request: Request, { params }: { params: Promise<{ tenant: string; product: string }> }) {
    const { tenant, product } = await params;
    const body = Body.safeParse(await request.json().catch(() => null));
    if (!body.success) return fail(400, 'Invalid request');

    const opened = await openScreen(tenant, product, body.data.screen);
    if (opened.status === 'signed-out') return fail(401, 'Sign in first');
    if (opened.status === 'forbidden') return fail(403, 'Not allowed');
    if (opened.status !== 'ok') return fail(404, 'Screen not found');
    const { workspace, screen } = opened;

    let instance = body.data.instance ? await instanceStore.get(body.data.instance) : undefined;
    if (instance && (instance.tenant !== tenant || instance.product !== product)) return fail(404, 'Not found');
    if (screen.needsInstance && !instance) return fail(409, 'Start from the first screen');

    const context = ruleContext(workspace.scope);
    const before = { ...context, ...instance?.data, ...body.data.data };
    const action = screen.actions.find((a) => a.id === body.data.action && evaluate(a.visible, before, true));
    if (!action) return fail(404, 'Action not found');

    const data = body.data.data;
    if (action.validate) {
        const errors = validate(screen.components, data, { ...context, ...instance?.data });
        if (Object.keys(errors).length > 0) return NextResponse.json({ errors }, { status: 422 });
    }

    instance ??= await instanceStore.create(tenant, product);
    Object.assign(instance.data, pickVisible(screen.components, data, { ...context, ...instance.data }));

    if (action.handler) {
        const handler = handlers[action.handler];
        if (!handler) return fail(500, `Unknown handler "${action.handler}"`);
        Object.assign(instance.data, await handler(instance, workspace));
    }

    // `@back` returns to the previous screen of this instance; any other target is a screen id.
    let next = decideNext(action.next, { ...context, ...instance.data });
    if (next === '@back') next = instance.history.pop() ?? workspace.product.home;
    else if (next) instance.history.push(screen.id);
    await instanceStore.save(instance);
    return NextResponse.json({ instance: instance.id, next: next ?? null });
}
