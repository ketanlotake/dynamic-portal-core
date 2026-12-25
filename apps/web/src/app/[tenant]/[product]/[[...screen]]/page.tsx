import { notFound, redirect } from 'next/navigation';
import { contextOf, menuFor, settle, startValues } from '@portal/engine';
import { ScreenRenderer, Shell } from '@portal/ui';
import { config, openScreen, portalName } from '@/server/access.ts';
import { currentInstance, instanceFor, leaveCurrentInstance, redirectFor } from '@/server/current.ts';
import { pageOptions } from '@/server/options.ts';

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

    const [opened, current, menu] = await Promise.all([
        openScreen(tenant, product, segments?.[0]),
        currentInstance(tenant, product),
        config.menu(),
    ]);
    if (!opened) notFound();
    const { workspace, screen } = opened;
    const instance = instanceFor(screen, current);
    const elsewhere = redirectFor(screen, instance);
    if (elsewhere !== undefined) redirect(`/${tenant}/${product}${elsewhere ? `/${elsewhere}` : ''}`);

    const context = contextOf(workspace.scope);
    const saved = { ...instance?.data, ...instance?.results };
    const start = startValues(screen, saved, context);
    const { values } = settle(screen, start, start, context);
    const options = await pageOptions(screen, { ...values, ...context }, { tenant, product });

    /** A menu entry with `fresh`: leave the work in progress, then open the screen. */
    async function openFresh(screenId: string) {
        'use server';
        await leaveCurrentInstance(tenant, product);
        redirect(`/${tenant}/${product}/${encodeURIComponent(screenId)}`);
    }

    return (
        <Shell
            portal={portalName}
            focused={screen.layout === 'focused'}
            brand={workspace.brand}
            tenant={tenant}
            product={workspace.product}
            menu={menuFor(menu, workspace.scope)}
            openFresh={openFresh}
            current={screen.id}
        >
            <ScreenRenderer
                key={screen.id}
                screen={screen}
                api={`/api/${tenant}/${product}`}
                base={`/${tenant}/${product}`}
                context={context}
                options={options}
                saved={saved}
                savedAt={instance?.updatedAt}
            />
        </Shell>
    );
}
