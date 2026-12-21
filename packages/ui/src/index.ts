/** @portal/ui — generic rendering. Knows no tenant, product or screen. */
export { ScreenRenderer, type ScreenRendererProps } from './ScreenRenderer.tsx';
export { Shell } from './Shell.tsx';
export { ThemeRoot, brandTheme } from './ThemeRoot.tsx';
export { PortalBand, ScreenHeader, ProgressIndicator, ActionBar, SectionIcon } from './frame.tsx';
export { registry, display, fill, type RenderProps } from './registry.tsx';
export { useScreen, type ScreenContextValue } from './context.tsx';
