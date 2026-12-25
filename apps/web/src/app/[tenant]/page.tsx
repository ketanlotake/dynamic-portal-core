import { notFound } from 'next/navigation';
import { buildRuleContext, toBrowserScreen, getScreenProgress } from '@portal/engine';
import { ScreenRenderer, PageLayout } from '@portal/ui';
import { configSource, openScreen, portalName } from '@/server/screen-access.ts';

type Props = { params: Promise<{ tenant: string }> };

/**
 * Tenant level: /<tenant> opens the tenant's home screen (product selection, A100) before a product
 * is chosen. Its components see the products the tenant sells today as `$products`.
 */
export default async function TenantPage({ params }: Props) {
    const { tenant } = await params;
    const openedScreen = await openScreen(tenant);
    if (!openedScreen) notFound();
    const { workspace, screen } = openedScreen;

    const context = {
        ...buildRuleContext(workspace.scope),
        $products: workspace.offeredProducts.map(({ id, name, description }) => ({ id, name, description })),
    };
    return (
        <PageLayout
            portalName={portalName}
            focused={screen.layout === 'focused'}
            brand={workspace.brand}
            tenant={tenant}
            menu={[]}
            currentScreenId={screen.id}
        >
            <ScreenRenderer
                screen={toBrowserScreen(screen, await getScreenProgress(configSource, screen))}
                apiPath={`/api/${tenant}`}
                basePath={`/${tenant}`}
                context={context}
                work={{ saved: {} }}
            />
        </PageLayout>
    );
}
