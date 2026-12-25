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
import { evaluate, fieldsRead, isInput, walk, type BrowserAction } from '@portal/engine';
import { CallingContext, HiddenContext, ScreenContext, useValues } from './ScreenContext.tsx';
import { Nodes, Settle } from './ScreenComponents.tsx';
import { useScreenForm, type ScreenProps } from './useScreenForm.ts';

/**
 * Draws any screen from its resolved definition: title, progress, messages, components, buttons and the
 * confirmation dialog. It knows no tenant, product or screen. What the form does is in useScreenForm.ts.
 *
 * Typing never re-draws the whole form: each component subscribes only to the fields it reads
 * (Node.tsx), and this component watches nothing. Its own state (busy, messages, dialog) re-draws no
 * component either, because the context keeps the same value.
 */
export function ScreenRenderer(props: ScreenProps) {
    const { screen } = props;
    const { forComponents, hidden, calling, banner, busy, running, confirming, cancelConfirm, run } =
        useScreenForm(props);
    const ruled = useMemo(() => walk(screen).filter((c) => isInput(c) || c.visible !== undefined), [screen]);

    // Top-level sections with `area: "aside"` form the side panel.
    const isAside = (id: string) => screen.nodes.get(id)?.area === 'aside';
    const aside = screen.rootIds.filter(isAside);
    const main = screen.rootIds.filter((id) => !isAside(id));

    return (
        <ScreenContext value={forComponents}>
            <HiddenContext value={hidden}>
                <CallingContext value={calling}>
                    <Stack
                        spacing={3}
                        component="form"
                        noValidate
                        onSubmit={(e) => e.preventDefault()}
                        aria-busy={busy}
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
                        {banner.length > 0 && (
                            <Alert severity="error" role="alert">
                                {banner.map((m) => (
                                    <div key={m}>{m}</div>
                                ))}
                            </Alert>
                        )}
                        {ruled.length > 0 && <Settle nodes={ruled} />}
                        <Box
                            inert={busy}
                            sx={{
                                display: 'grid',
                                gap: 2,
                                alignItems: 'start',
                                gridTemplateColumns: { md: aside.length ? '2fr 1fr' : '1fr' },
                            }}
                        >
                            {[main, aside]
                                .filter((ids) => ids.length)
                                .map((ids, i) => (
                                    <Grid key={i} container spacing={2}>
                                        <Nodes ids={ids} />
                                    </Grid>
                                ))}
                        </Box>
                        <Actions actions={screen.actions} busy={busy} running={running} run={run} />
                    </Stack>
                    <ConfirmDialog action={confirming} close={cancelConfirm} run={run} />
                </CallingContext>
            </HiddenContext>
        </ScreenContext>
    );
}

/** Action buttons; re-drawn only when a field their `visible`/`disabled` rules read changes. */
function Actions({
    actions,
    busy,
    running,
    run,
}: {
    actions: readonly BrowserAction[];
    busy: boolean;
    /** Id of the action being run. */
    running?: string;
    run: (action: BrowserAction) => void;
}) {
    const values = useValues(fieldsRead(actions.map((a) => [a.visible, a.disabled])));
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
                .filter((a) => evaluate(a.visible, values, true))
                .map((a) => (
                    <Button
                        key={a.id}
                        variant={a.variant}
                        size="large"
                        disabled={busy || evaluate(a.disabled, values)}
                        onClick={() => run(a)}
                        sx={{ minWidth: 120, minHeight: 44 }}
                    >
                        {running === a.id ? 'Please wait…' : a.label}
                    </Button>
                ))}
        </Box>
    );
}

/** Asks before an action with `confirm` runs. */
function ConfirmDialog({
    action,
    close,
    run,
}: {
    action?: BrowserAction;
    close: () => void;
    run: (action: BrowserAction, confirmed: boolean) => void;
}) {
    return (
        <Dialog open={!!action} onClose={close} aria-labelledby="confirm-title">
            <DialogTitle id="confirm-title">{action?.confirm?.title}</DialogTitle>
            <DialogContent>
                <DialogContentText>{action?.confirm?.text}</DialogContentText>
            </DialogContent>
            <DialogActions>
                <Button onClick={close}>Cancel</Button>
                <Button variant="contained" onClick={() => action && run(action, true)} autoFocus>
                    {action?.label}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
