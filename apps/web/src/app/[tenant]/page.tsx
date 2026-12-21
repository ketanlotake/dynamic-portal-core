import { forbidden, notFound, redirect } from 'next/navigation';
import { contextOf } from '@portal/engine';
import { ScreenRenderer, Shell } from '@portal/ui';
import { openScreen, portalName } from '@/server/access.ts';

type Props = { params: Promise<{ tenant: string }> };

/**
 * Tenant level: /<tenant> opens the tenant's home screen (product selection, A100) before a product
 * is chosen. Its components see the products the tenant sells today as `$products`.
 */
export default async function TenantPage({ params }: Props) {
    const { tenant } = await params;
    const opened = await openScreen(tenant, undefined);
    if (opened.status === 'signed-out') redirect('/');
    if (opened.status === 'forbidden') forbidden();
    if (opened.status !== 'ok') notFound();
    const { workspace, screen } = opened;

    const context = {
        ...contextOf(workspace.scope),
        $products: workspace.offered.map(({ id, name, description }) => ({ id, name, description })),
    };
    return (
        <Shell
            portal={portalName}
            user={workspace.scope.role}
            focused={screen.layout === 'focused'}
            brand={workspace.brand}
            tenant={tenant}
            menu={[]}
            current={screen.id}
        >
            <ScreenRenderer
                screen={screen}
                api={`/api/${tenant}`}
                base={`/${tenant}`}
                context={context}
                saved={{}}
            />
        </Shell>
    );
}
