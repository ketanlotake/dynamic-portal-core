'use client';
import { useMemo } from 'react';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    Grid,
    Stack,
    Step,
    StepLabel,
    Stepper,
    Typography,
} from '@mui/material';
import { evaluateRule, referencedFields, isInput, listComponents, type BrowserAction } from '@portal/engine';
import { RunningCallsContext, HiddenInputsContext, ScreenContext, useFieldValues } from './ScreenContext.tsx';
import { ScreenComponents, InputStateUpdater } from './ScreenComponents.tsx';
import { useScreenForm, type ScreenRendererProps } from './useScreenForm.ts';

/**
 * Draws any screen from its resolved definition: title, progress, messages, components, buttons and the
 * confirmation dialog. It knows no tenant, product or screen. What the form does is in useScreenForm.ts.
 *
 * Typing never re-draws the whole form: each component subscribes only to the fields it reads
 * (ScreenComponents.tsx), and this component watches nothing. Its own state (busy, messages, dialog) re-draws no
 * component either, because the context keeps the same value.
 */
export function ScreenRenderer(props: ScreenRendererProps) {
    const { screen } = props;
    const {
        screenContext,
        hidden,
        loadingComponentIds,
        formMessages,
        isBusy,
        runningActionId,
        actionToConfirm,
        cancelConfirmation,
        runAction,
    } = useScreenForm(props);
    const stateDependentComponents = useMemo(
        () => listComponents(screen).filter((c) => isInput(c) || c.visible !== undefined),
        [screen],
    );

    // Top-level sections with `area: "aside"` form the side panel.
    const isAside = (id: string) => screen.nodes.get(id)?.area === 'aside';
    const asideIds = screen.rootIds.filter(isAside);
    const mainIds = screen.rootIds.filter((id) => !isAside(id));

    return (
        <ScreenContext value={screenContext}>
            <HiddenInputsContext value={hidden}>
                <RunningCallsContext value={loadingComponentIds}>
                    <Stack
                        spacing={3}
                        component="form"
                        noValidate
                        onSubmit={(e) => e.preventDefault()}
                        aria-busy={isBusy}
                    >
                        <Box>
                            <Typography variant="h4" component="h1">
                                {screen.title}
                            </Typography>
                            <Typography color="text.secondary">
                                {screen.subtitle} <Typography variant="caption">{screen.code}</Typography>
                            </Typography>
                            {screen.progress && (
                                <Stepper activeStep={screen.progress.current - 1} sx={{ mt: 3 }}>
                                    {screen.progress.steps.map((step) => (
                                        <Step key={step}>
                                            <StepLabel>{step}</StepLabel>
                                        </Step>
                                    ))}
                                </Stepper>
                            )}
                        </Box>
                        {formMessages.length > 0 && (
                            <Alert severity="error" role="alert">
                                {formMessages.map((m) => (
                                    <div key={m}>{m}</div>
                                ))}
                            </Alert>
                        )}
                        {stateDependentComponents.length > 0 && (
                            <InputStateUpdater nodes={stateDependentComponents} />
                        )}
                        <Box
                            inert={isBusy}
                            sx={{
                                display: 'grid',
                                gap: 2,
                                alignItems: 'start',
                                gridTemplateColumns: { md: asideIds.length ? '2fr 1fr' : '1fr' },
                            }}
                        >
                            {[mainIds, asideIds]
                                .filter((ids) => ids.length)
                                .map((ids, i) => (
                                    <Grid key={i} container spacing={2}>
                                        <ScreenComponents ids={ids} />
                                    </Grid>
                                ))}
                        </Box>
                        <ActionBar
                            actions={screen.actions}
                            isBusy={isBusy}
                            runningActionId={runningActionId}
                            runAction={runAction}
                        />
                    </Stack>
                    <ConfirmDialog
                        action={actionToConfirm}
                        onCancel={cancelConfirmation}
                        runAction={runAction}
                    />
                </RunningCallsContext>
            </HiddenInputsContext>
        </ScreenContext>
    );
}

/** Action buttons; re-drawn only when a field their `visible`/`disabled` rules read changes. */
function ActionBar({
    actions,
    isBusy,
    runningActionId,
    runAction,
}: {
    actions: readonly BrowserAction[];
    isBusy: boolean;
    /** Id of the action being run. */
    runningActionId?: string;
    runAction: (action: BrowserAction) => void;
}) {
    const values = useFieldValues(referencedFields(actions.map((a) => [a.visible, a.disabled])));
    return (
        <Box
            sx={{
                display: 'flex',
                gap: 2,
                flexWrap: 'wrap',
                justifyContent: 'flex-end',
                pt: 2,
                borderTop: 1,
                borderColor: 'divider',
                '&:empty': { display: 'none' },
            }}
        >
            {actions
                .filter((a) => evaluateRule(a.visible, values, true))
                .map((a) => (
                    <Button
                        key={a.id}
                        variant={a.variant}
                        size="large"
                        disabled={isBusy || evaluateRule(a.disabled, values)}
                        onClick={() => runAction(a)}
                        sx={{ minWidth: 120, minHeight: 44 }}
                    >
                        {runningActionId === a.id ? 'Please wait…' : a.label}
                    </Button>
                ))}
        </Box>
    );
}

/** Asks before an action with `confirm` runs. */
function ConfirmDialog({
    action,
    onCancel,
    runAction,
}: {
    action?: BrowserAction;
    onCancel: () => void;
    runAction: (action: BrowserAction, confirmed: boolean) => void;
}) {
    return (
        <Dialog open={!!action} onClose={onCancel} aria-labelledby="confirm-title">
            <DialogTitle id="confirm-title">{action?.confirm?.title}</DialogTitle>
            <DialogContent>
                <DialogContentText>{action?.confirm?.text}</DialogContentText>
            </DialogContent>
            <DialogActions>
                <Button onClick={onCancel}>Cancel</Button>
                <Button variant="contained" onClick={() => action && runAction(action, true)} autoFocus>
                    {action?.label}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
