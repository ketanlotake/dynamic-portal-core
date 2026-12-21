import { forbidden, notFound, redirect } from 'next/navigation';
import { buildMenu, contextOf } from '@portal/engine';
import { ScreenRenderer, Shell } from '@portal/ui';
import { config, openScreen, portalName } from '@/server/access.ts';
import { backend } from '@/server/backend.ts';

type Props = {
    params: Promise<{ tenant: string; product: string; screen?: string[] }>;
    searchParams: Promise<{ i?: string }>;
};

/**
 * The only page. URL: /<tenant>/<product>/<screen>?i=<instance>. No screen = the product's home.
 * Resolves the screen for this tenant/product/role, loads the instance, renders generically.
 */
export default async function ScreenPage({ params, searchParams }: Props) {
    const [{ tenant, product, screen: segments }, { i }] = await Promise.all([params, searchParams]);
    if (segments && segments.length > 1) notFound();

    const opened = await openScreen(tenant, product, segments?.[0]);
    if (opened.status === 'signed-out') redirect('/');
    if (opened.status === 'forbidden') forbidden();
    if (opened.status !== 'ok') notFound();
    const { workspace, screen } = opened;

    const [found, menu] = await Promise.all([
        i ? backend.getInstance(i) : undefined,
        buildMenu(config, workspace),
    ]);
    const instance = found && found.tenant === tenant && found.product === product ? found : undefined;
    if (screen.needsInstance && !instance) redirect(`/${tenant}/${product}`);

    return (
        <Shell
            portal={portalName}
            user={workspace.scope.role}
            focused={screen.layout === 'focused'}
            brand={workspace.brand}
            tenant={tenant}
            product={workspace.product}
            menu={menu}
            current={screen.id}
        >
            <ScreenRenderer
                key={`${screen.id}:${instance?.id ?? 'new'}:${instance?.version ?? 0}`}
                screen={screen}
                api={`/api/${tenant}/${product}`}
                base={`/${tenant}/${product}`}
                context={contextOf(workspace.scope)}
                saved={instance?.data ?? {}}
                instance={instance?.id}
            />
        </Shell>
    );
}
