import { forbidden, notFound, redirect } from 'next/navigation';
import { buildMenu, contextOf } from '@portal/engine';
import { ScreenRenderer, Shell } from '@portal/ui';
import { config, openScreen, portalName } from '@/server/access.ts';
import { currentInstance, leaveCurrentInstance } from '@/server/current.ts';

type Props = {
    params: Promise<{ tenant: string; product: string; screen?: string[] }>;
};

/**
 * The only page. URL: /<tenant>/<product>/<screen>. No screen = the product's home.
 * Resolves the screen for this tenant/product/role, loads the work in progress, renders generically.
 */
export default async function ScreenPage({ params }: Props) {
    const { tenant, product, screen: segments } = await params;
    if (segments && segments.length > 1) notFound();

    const opened = await openScreen(tenant, product, segments?.[0]);
    if (opened.status === 'signed-out') redirect('/');
    if (opened.status === 'forbidden') forbidden();
    if (opened.status !== 'ok') notFound();
    const { workspace, screen } = opened;

    const [instance, menu] = await Promise.all([
        currentInstance(tenant, product),
        buildMenu(config, workspace),
    ]);
    if (screen.needsInstance && !instance) redirect(`/${tenant}/${product}`);

    /** A menu entry with `fresh`: leave the work in progress, then open the screen. */
    async function openFresh(screenId: string) {
        'use server';
        await leaveCurrentInstance(tenant, product);
        redirect(`/${tenant}/${product}/${encodeURIComponent(screenId)}`);
    }

    return (
        <Shell
            portal={portalName}
            user={workspace.scope.role}
            focused={screen.layout === 'focused'}
            brand={workspace.brand}
            tenant={tenant}
            product={workspace.product}
            menu={menu}
            openFresh={openFresh}
            current={screen.id}
        >
            <ScreenRenderer
                key={`${screen.id}:${instance?.updatedAt ?? 'new'}`}
                screen={screen}
                api={`/api/${tenant}/${product}`}
                base={`/${tenant}/${product}`}
                context={contextOf(workspace.scope)}
                saved={instance?.data ?? {}}
                savedAt={instance?.updatedAt}
            />
        </Shell>
    );
}
