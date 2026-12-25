import { NextResponse } from 'next/server';
import {
    acceptSubmittedValues,
    ActionRequestSchema,
    buildRuleContext,
    buildDataToSave,
    decideNextScreen,
    evaluateRule,
    toBrowserScreen,
    isInput,
    isValid,
    selectSavedValues,
    applyInputStates,
    applyInputStatesWithLabels,
    getInitialValues,
    findInvalidChoices,
    validateScreen,
    listComponents,
    type ActionResponse,
    type SavedWork,
} from '@portal/engine';
import { openScreen } from '@/server/screen-access.ts';
import { backendClient } from '@/server/backend-client.ts';
import {
    currentInstance,
    instanceForScreen,
    clearCurrentInstance,
    historyBefore,
    findRequiredScreen,
    setCurrentInstance,
} from '@/server/current-work.ts';
import {
    errorResponse,
    withErrorHandling,
    validationErrorResponse,
    readOperationResult,
    type RouteContext,
} from '@/server/api-responses.ts';
import { acceptValuesWithOptions, loadChosenOptions, type LookupRequests } from '@/server/lookup-options.ts';

/**
 * The one endpoint every screen action posts to. The server repeats every check the browser did:
 * access → action allowed → computed values → validation → backend operation → next screen → save.
 * From the browser it takes only the screen's own inputs (engine/screen-values.ts).
 */
export const POST = (request: Request, { params }: RouteContext) =>
    withErrorHandling(async () => {
        const { tenant, product } = await params;
        const body = ActionRequestSchema.safeParse(await request.json().catch(() => null));
        if (!body.success) return errorResponse(400, 'Invalid request');

        const openedScreen = await openScreen(tenant, product, body.data.screen);
        if (!openedScreen) return errorResponse(404, 'Screen not found');
        const { workspace, screen } = openedScreen;

        const instance = instanceForScreen(screen, await currentInstance(tenant, product));
        const requiredScreen = findRequiredScreen(screen, instance);
        if (requiredScreen === null) return errorResponse(409, 'Start from the first screen');
        if (requiredScreen !== undefined)
            return errorResponse(
                409,
                instance?.finalScreen
                    ? 'This work is finished and can no longer be changed.'
                    : 'Complete the earlier screen first. Reload the page.',
            );
        const action = screen.actions.find((a) => a.id === body.data.action);
        // Another tab may have changed or replaced the work: never act on data the user has not seen.
        // An action that only leads on (e.g. from home) uses none, so it always works.
        const usesSavedWork =
            screen.needsInstance ||
            !!action?.operation ||
            !!action?.final ||
            listComponents(screen).some(isInput);
        if (usesSavedWork && instance?.updatedAt !== body.data.savedAt)
            return errorResponse(409, 'This data was changed elsewhere. Reload and try again.');

        const context = buildRuleContext(workspace.scope);
        const savedData = instance?.data ?? {};
        const saved = { data: savedData, results: instance?.results ?? {} };
        const submitted = body.data.data;
        const tenantProduct = { tenant, product };
        const lookupRequests: LookupRequests = new Map();
        const accepted = await acceptValuesWithOptions(
            screen,
            submitted,
            saved,
            context,
            tenantProduct,
            lookupRequests,
            !!action?.validate,
        );
        const { wrongType } = accepted;
        let { values, results, options } = accepted;
        if (wrongType.length)
            return validationErrorResponse({
                fields: Object.fromEntries(wrongType.map((id) => [id, 'Invalid value'])),
            });
        if (!action || action.kind !== 'submit') return errorResponse(404, 'Action not available');

        const invalidChoices = action.validate
            ? {}
            : findInvalidChoices(screen, values, savedData, context, options);
        if (Object.keys(invalidChoices).length)
            ({ values, results } = acceptSubmittedValues(
                screen,
                { ...submitted, ...invalidChoices },
                saved,
                context,
                options,
            ));
        const input = { ...values, ...context };
        if (!evaluateRule(action.visible, input, true) || evaluateRule(action.disabled, input))
            return errorResponse(404, 'Action not available');
        if (action.validate) {
            const result = validateScreen(screen, values, context, action.id, options);
            if (!isValid(result)) return validationErrorResponse(result);
        }

        let data = buildDataToSave(screen, values, savedData, context, options);
        for (const id of Object.keys(data)) delete results[id];
        const { values: returned } = action.operation
            ? await backendClient.runOperation(action.operation, {
                  tenant,
                  product,
                  data: { ...data, ...results },
                  // The same for a repeated request on the same saved work, so the backend can tell.
                  key: instance && `${instance.id}:${instance.version}`,
              })
            : { values: {} };
        // A returned value that fills an input is data the user may change; anything else is a result.
        const { inputs: returnedInputs, others: otherResults } = readOperationResult(screen, returned);
        if (Object.keys(returnedInputs).length) {
            const initialValues = getInitialValues(screen, { ...data, ...returnedInputs }, context);
            values = applyInputStates(
                screen,
                { ...values, ...returnedInputs },
                initialValues,
                context,
            ).values;
            options = await loadChosenOptions(
                screen,
                { ...values, ...context },
                tenantProduct,
                lookupRequests,
                false,
            );
            ({ values } = applyInputStatesWithLabels(screen, values, initialValues, context, data, options));
            data = buildDataToSave(screen, values, data, context, options);
        }
        for (const [id, value] of Object.entries(otherResults)) (id in data ? data : results)[id] = value;

        const history = historyBefore(screen.id, instance);
        let next = decideNextScreen(action, { ...data, ...results, ...context });
        if (next === '@back') next = history.pop() ?? workspace.product?.home;
        else if (next && next !== screen.id) history.push(screen.id);

        let savedInstance = instance;
        // Finished work is locked, and leaving without any work leaves nothing to save.
        if (instance ? !instance.finalScreen : !action.fresh) {
            const reachedScreen = next ?? screen.id;
            const work = {
                data,
                results,
                screen: reachedScreen,
                history,
                finalScreen: action.final ? reachedScreen : null,
            };
            savedInstance = instance
                ? await backendClient.saveInstance(instance, work)
                : await backendClient.createInstance(tenant, product, work);
            await setCurrentInstance(tenant, product, savedInstance.id);
        }
        if (action.fresh) await clearCurrentInstance(tenant, product);

        if (next && next !== screen.id) return NextResponse.json<ActionResponse>({ next });
        // The screen stays open: it shows the work as it is saved now, without loading the page again.
        const shownInstance = action.fresh ? undefined : instanceForScreen(screen, savedInstance);
        const work: SavedWork | undefined = shownInstance && {
            saved: selectSavedValues(toBrowserScreen(screen), shownInstance),
            savedAt: shownInstance.updatedAt,
        };
        return NextResponse.json<ActionResponse>({
            next: null,
            ...(work ? { work } : { values: { ...otherResults, ...returnedInputs } }),
        });
    });
