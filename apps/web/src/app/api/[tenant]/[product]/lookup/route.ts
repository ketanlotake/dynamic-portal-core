import { NextResponse } from 'next/server';
import type { LookupResponse } from '@portal/engine';
import { openScreen } from '@/server/screen-access.ts';
import { backendClient } from '@/server/backend-client.ts';
import { errorResponse, withErrorHandling, type RouteContext } from '@/server/api-responses.ts';

/**
 * Options for a component's `optionsFrom`. Only lookups the resolved screen declares are served;
 * tenant and product are always taken from the URL, never from the browser's parameters.
 */
export const GET = (request: Request, { params }: RouteContext) =>
    withErrorHandling(async () => {
        const { tenant, product } = await params;
        const query = Object.fromEntries(new URL(request.url).searchParams);
        const { screen: screenId, component: componentId, ...receivedParams } = query;
        if (!screenId || !componentId) return errorResponse(400, 'screen and component are required');
        const openedScreen = await openScreen(tenant, product, screenId);
        if (!openedScreen) return errorResponse(404, 'Screen not found');

        const component = openedScreen.screen.nodes.get(componentId);
        if (!component?.optionsFrom) return errorResponse(404, 'No lookup on this component');
        const allowedParams = Object.keys(component.optionsFrom.params ?? {});
        const lookupParams = Object.fromEntries(
            Object.entries(receivedParams).filter(([k]) => allowedParams.includes(k)),
        );
        const { options } = await backendClient.getLookupOptions(component.optionsFrom.lookup, {
            ...lookupParams,
            tenant,
            product,
        });
        return NextResponse.json<LookupResponse>({ options });
    });
