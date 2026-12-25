import { notFound } from 'next/navigation';
import { contextOf, forBrowser, progressOf } from '@portal/engine';
import { ScreenRenderer, Shell } from '@portal/ui';
import { config, openScreen, portalName } from '@/server/screen-access.ts';

type Props = { params: Promise<{ tenant: string }> };

/**
 * Tenant level: /<tenant> opens the tenant's home screen (product selection, A100) before a product
 * is chosen. Its components see the products the tenant sells today as `$products`.
 */
export default async function TenantPage({ params }: Props) {
    const { tenant } = await params;
    const opened = await openScreen(tenant);
    if (!opened) notFound();
    const { workspace, screen } = opened;

    const context = {
        ...contextOf(workspace.scope),
        $products: workspace.offered.map(({ id, name, description }) => ({ id, name, description })),
    };
    return (
        <Shell
            portal={portalName}
            focused={screen.layout === 'focused'}
            brand={workspace.brand}
            tenant={tenant}
            menu={[]}
            current={screen.id}
        >
            <ScreenRenderer
                screen={forBrowser(screen, await progressOf(config, screen))}
                api={`/api/${tenant}`}
                base={`/${tenant}`}
                context={context}
                work={{ saved: {} }}
            />
        </Shell>
    );
}
