import { notFound, redirect } from 'next/navigation';
import { contextOf, forBrowser, menuFor, progressOf, savedFor, settle, startValues } from '@portal/engine';
import { ScreenRenderer, Shell } from '@portal/ui';
import { config, openScreen, portalName } from '@/server/screen-access.ts';
import { currentInstance, instanceFor, leaveCurrentInstance, redirectFor } from '@/server/current-work.ts';
import { pageOptions } from '@/server/lookup-options.ts';

type Props = {
    params: Promise<{ tenant: string; product: string; screen?: string[] }>;
};

/**
 * The only page. URL: /<tenant>/<product>/<screen>. No screen = the product's home.
 * Resolves the screen for this tenant/product, loads the work in progress, renders generically.
 */
export default async function ScreenPage({ params }: Props) {
    const { tenant, product, screen: segments } = await params;
    if (segments && segments.length > 1) notFound();

    const [opened, current] = await Promise.all([
        openScreen(tenant, product, segments?.[0]),
        currentInstance(tenant, product),
    ]);
    if (!opened) notFound();
    const { workspace, screen } = opened;
    const instance = instanceFor(screen, current);
    const elsewhere = redirectFor(screen, instance);
    if (elsewhere !== undefined) redirect(`/${tenant}/${product}${elsewhere ? `/${elsewhere}` : ''}`);

    const context = contextOf(workspace.scope);
    const start = startValues(screen, { ...instance?.data, ...instance?.results }, context);
    const { values } = settle(screen, start, start, context);
    const focused = screen.layout === 'focused';
    const [options, progress, menu] = await Promise.all([
        pageOptions(screen, { ...values, ...context }, { tenant, product }),
        progressOf(config, screen),
        // A focused screen has no menu.
        focused ? [] : config.menu(),
    ]);
    const shown = forBrowser(screen, progress);

    /** A menu entry with `fresh`: leave the work in progress, then open the screen. */
    async function openFresh(screenId: string) {
        'use server';
        await leaveCurrentInstance(tenant, product);
        redirect(`/${tenant}/${product}/${encodeURIComponent(screenId)}`);
    }

    return (
        <Shell
            portal={portalName}
            focused={focused}
            brand={workspace.brand}
            tenant={tenant}
            product={workspace.product}
            menu={menuFor(menu, workspace.scope)}
            openFresh={openFresh}
            current={screen.id}
        >
            <ScreenRenderer
                key={screen.id}
                screen={shown}
                api={`/api/${tenant}/${product}`}
                base={`/${tenant}/${product}`}
                context={context}
                options={options}
                work={{ saved: instance ? savedFor(shown, instance) : {}, savedAt: instance?.updatedAt }}
            />
        </Shell>
    );
}
