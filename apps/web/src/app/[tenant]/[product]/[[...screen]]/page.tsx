import { notFound, redirect } from 'next/navigation';
import {
    buildRuleContext,
    toBrowserScreen,
    buildMenu,
    getScreenProgress,
    selectSavedValues,
    applyInputStates,
    getInitialValues,
} from '@portal/engine';
import { ScreenRenderer, PageLayout } from '@portal/ui';
import { configSource, openScreen, portalName } from '@/server/screen-access.ts';
import {
    currentInstance,
    instanceForScreen,
    clearCurrentInstance,
    findRequiredScreen,
} from '@/server/current-work.ts';
import { loadPageOptions } from '@/server/lookup-options.ts';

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

    const [openedScreen, currentWork] = await Promise.all([
        openScreen(tenant, product, segments?.[0]),
        currentInstance(tenant, product),
    ]);
    if (!openedScreen) notFound();
    const { workspace, screen } = openedScreen;
    const instance = instanceForScreen(screen, currentWork);
    const requiredScreen = findRequiredScreen(screen, instance);
    if (requiredScreen !== undefined)
        redirect(`/${tenant}/${product}${requiredScreen ? `/${requiredScreen}` : ''}`);

    const context = buildRuleContext(workspace.scope);
    const initialValues = getInitialValues(screen, { ...instance?.data, ...instance?.results }, context);
    const { values } = applyInputStates(screen, initialValues, initialValues, context);
    const focused = screen.layout === 'focused';
    const [options, progress, menu] = await Promise.all([
        loadPageOptions(screen, { ...values, ...context }, { tenant, product }),
        getScreenProgress(configSource, screen),
        // A focused screen has no menu.
        focused ? [] : configSource.getMenu(),
    ]);
    const browserScreen = toBrowserScreen(screen, progress);

    /** A menu entry with `fresh`: leave the work in progress, then open the screen. */
    async function startNewWork(screenId: string) {
        'use server';
        await clearCurrentInstance(tenant, product);
        redirect(`/${tenant}/${product}/${encodeURIComponent(screenId)}`);
    }

    return (
        <PageLayout
            portalName={portalName}
            focused={focused}
            brand={workspace.brand}
            tenant={tenant}
            product={workspace.product}
            menu={buildMenu(menu, workspace.scope)}
            startNewWork={startNewWork}
            currentScreenId={screen.id}
        >
            <ScreenRenderer
                key={screen.id}
                screen={browserScreen}
                apiPath={`/api/${tenant}/${product}`}
                basePath={`/${tenant}/${product}`}
                context={context}
                options={options}
                work={{
                    saved: instance ? selectSavedValues(browserScreen, instance) : {},
                    savedAt: instance?.updatedAt,
                }}
            />
        </PageLayout>
    );
}
