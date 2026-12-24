import { NextResponse } from 'next/server';
import { z } from 'zod';
import { contextOf, walk } from '@portal/engine';
import { openScreen } from '@/server/access.ts';
import { backend } from '@/server/backend.ts';
import { currentInstance } from '@/server/current.ts';
import { fail, guarded, type Params } from '@/server/http.ts';

const Body = z.object({
    screen: z.string(),
    component: z.string(),
    operation: z.string(),
    data: z.record(z.string(), z.unknown()).default({}),
});

/**
 * Runs a backend operation for a component's `{ "call": … }` change effect and returns values for
 * the form. Nothing is saved. Only operations the resolved screen declares can be called.
 */
export const POST = (request: Request, { params }: Params) =>
    guarded(async () => {
        const { tenant, product } = await params;
        const body = Body.safeParse(await request.json().catch(() => null));
        if (!body.success) return fail(400, 'Invalid request');
        const opened = await openScreen(tenant, product, body.data.screen);
        if (opened.status !== 'ok') return fail(404, 'Screen not found');

        const component = walk(opened.screen.components).find((c) => c.id === body.data.component);
        const declared = component?.on?.change?.some((e) => 'call' in e && e.call === body.data.operation);
        if (!declared) return fail(404, 'Operation not declared on this component');

        const instance = await currentInstance(tenant, product);
        const { values } = await backend.operation(body.data.operation, {
            tenant,
            product,
            instanceId: instance?.id,
            data: { ...contextOf(opened.workspace.scope), ...instance?.data, ...body.data.data },
        });
        return NextResponse.json({ values });
    });
