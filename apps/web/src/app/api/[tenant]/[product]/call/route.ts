import { NextResponse } from 'next/server';
import {
    acceptSubmittedValues,
    CallRequestSchema,
    buildRuleContext,
    evaluateRule,
    referencedFields,
    visibleInputs,
    listComponents,
    type CallResponse,
} from '@portal/engine';
import { openScreen } from '@/server/screen-access.ts';
import { backendClient } from '@/server/backend-client.ts';
import { currentInstance, instanceForScreen, findRequiredScreen } from '@/server/current-work.ts';
import { acceptValuesWithOptions } from '@/server/lookup-options.ts';
import {
    errorResponse,
    withErrorHandling,
    readOperationResult,
    type RouteContext,
} from '@/server/api-responses.ts';

/**
 * Runs a backend operation for a component's `{ "call": … }` change effect and returns values for
 * the form. Nothing is saved. Only operations the resolved screen declares can be called, and only when
 * the component is in use and the effect's `when` is true for the values the server accepts.
 */
export const POST = (request: Request, { params }: RouteContext) =>
    withErrorHandling(async () => {
        const { tenant, product } = await params;
        const body = CallRequestSchema.safeParse(await request.json().catch(() => null));
        if (!body.success) return errorResponse(400, 'Invalid request');
        const openedScreen = await openScreen(tenant, product, body.data.screen);
        if (!openedScreen) return errorResponse(404, 'Screen not found');

        const component = openedScreen.screen.nodes.get(body.data.component);
        const effects = (component?.on?.change ?? []).filter(
            (e) => 'call' in e && e.call === body.data.operation,
        );
        if (!component || !effects.length)
            return errorResponse(404, 'Operation not declared on this component');

        const instance = instanceForScreen(openedScreen.screen, await currentInstance(tenant, product));
        if (findRequiredScreen(openedScreen.screen, instance) !== undefined)
            return errorResponse(409, 'This screen is no longer open. Reload the page.');
        const context = buildRuleContext(openedScreen.workspace.scope);
        const saved = { data: instance?.data ?? {}, results: instance?.results ?? {} };
        const nodes = listComponents(openedScreen.screen);
        const usedFields = referencedFields(
            effects,
            nodes.map((c) => [c.visible, c.disabled, c.value]),
        );
        const { data } = body.data;
        // Choices are asked for only when a rule or computed field reads the label of one.
        const accepted = nodes.some((c) => c.optionsFrom && usedFields.includes(`${c.id}Label`))
            ? await acceptValuesWithOptions(
                  openedScreen.screen,
                  data,
                  saved,
                  context,
                  { tenant, product },
                  new Map(),
                  false,
              )
            : acceptSubmittedValues(openedScreen.screen, data, saved, context);
        if (accepted.wrongType.length) return errorResponse(400, 'Invalid request');
        const ruleInput = { ...accepted.values, ...context };
        const isEditable =
            visibleInputs(openedScreen.screen, ruleInput).some((c) => c.id === component.id) &&
            !evaluateRule(component.disabled, ruleInput);
        const effect = effects.find((e) => isEditable && evaluateRule(e.when, ruleInput, true));
        if (!effect || !('call' in effect))
            return errorResponse(409, 'Not available with the values entered');
        const { values } = await backendClient.runOperation(body.data.operation, {
            tenant,
            product,
            data: effect.sends
                ? { ...Object.fromEntries(effect.sends.map((id) => [id, ruleInput[id]])), ...context }
                : ruleInput,
        });
        const { inputs, others: otherResults } = readOperationResult(openedScreen.screen, values);
        return NextResponse.json<CallResponse>({ values: { ...otherResults, ...inputs } });
    });
