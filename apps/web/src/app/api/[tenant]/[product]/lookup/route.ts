import { NextResponse } from 'next/server';
import { walk } from '@portal/engine';
import { openScreen } from '@/server/access.ts';
import { backend } from '@/server/backend.ts';
import { fail, guarded, type Params } from '@/server/http.ts';

/**
 * Options for a component's `optionsFrom`. Only lookups the resolved screen declares are served;
 * tenant and product are always taken from the URL, never from the browser's parameters.
 */
export const GET = (request: Request, { params }: Params) =>
    guarded(async () => {
        const { tenant, product } = await params;
        const query = Object.fromEntries(new URL(request.url).searchParams);
        const { screen: screenId, component: componentId, ...rest } = query;
        if (!screenId || !componentId) return fail(400, 'screen and component are required');
        const opened = await openScreen(tenant, product, screenId);
        if (opened.status !== 'ok') return fail(404, 'Screen not found');

        const component = walk(opened.screen.components).find((c) => c.id === componentId);
        if (!component?.optionsFrom) return fail(404, 'No lookup on this component');
        const allowed = Object.keys(component.optionsFrom.params ?? {});
        const forwarded = Object.fromEntries(Object.entries(rest).filter(([k]) => allowed.includes(k)));
        const { options } = await backend.lookup(component.optionsFrom.lookup, {
            ...forwarded,
            tenant,
            product,
        });
        return NextResponse.json({ options });
    });
