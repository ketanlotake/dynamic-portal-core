import { forbidden, notFound, redirect } from 'next/navigation';
import { buildMenu } from '@/core/resolve.ts';
import { ruleContext } from '@/core/scope.ts';
import { instanceStore } from '@/server/store.ts';
import { openScreen, source } from '@/server/workspace.ts';
import { ScreenRenderer } from '@/ui/ScreenRenderer.tsx';
import { Shell } from '@/ui/Shell.tsx';

type Props = {
    params: Promise<{ tenant: string; product: string; screen?: string[] }>;
    searchParams: Promise<{ i?: string }>;
};

/**
 * The only page. URL = /<tenant>/<product>/<screen>?i=<instance>.
 * No screen in the URL = the product's home screen.
 */
export default async function ScreenPage({ params, searchParams }: Props) {
    const { tenant, product, screen: segments } = await params;
    const { i } = await searchParams;
    if (segments && segments.length > 1) notFound();

    const opened = await openScreen(tenant, product, segments?.[0]);
    if (opened.status === 'signed-out') redirect('/');
    if (opened.status === 'forbidden') forbidden();
    if (opened.status !== 'ok') notFound();
    const { workspace, screen } = opened;

    const found = i ? await instanceStore.get(i) : undefined;
    const instance = found && found.tenant === tenant && found.product === product ? found : undefined;
    if (screen.needsInstance && !instance) redirect(`/${tenant}/${product}`);

    const menu = await buildMenu(source, workspace);
    return (
        <Shell
            brand={workspace.brand}
            tenant={tenant}
            product={product}
            products={workspace.products}
            menu={menu}
            current={screen.id}
        >
            <ScreenRenderer
                key={`${screen.id}:${instance?.id ?? 'new'}`}
                screen={screen}
                tenant={tenant}
                product={product}
                context={ruleContext(workspace.scope)}
                saved={instance?.data ?? {}}
                instance={instance?.id}
            />
        </Shell>
    );
}
