import type { AppLocale, AppTheme, DevToolsMode, GraphicsMode } from './IPC';

const APP_LOCALES: ReadonlySet<unknown> = new Set<AppLocale>([
    'system',
    'ko-KR',
    'en-US',
    'ja-JP',
]);
const DEV_TOOLS_MODES: ReadonlySet<unknown> = new Set<DevToolsMode>([
    'left',
    'right',
    'bottom',
    'undocked',
    'detach',
]);
const APP_THEMES: ReadonlySet<unknown> = new Set<AppTheme>(['dark', 'light']);
const GRAPHICS_MODES: ReadonlySet<unknown> = new Set<GraphicsMode>([
    'native',
    'capture',
    'software',
]);

/** Accepts an application locale without coercion or Provider locale extensions. */
export function isAppLocale(value: unknown): value is AppLocale {
    return APP_LOCALES.has(value);
}

/** Accepts only Electron's supported DevTools docking modes. */
export function isDevToolsMode(value: unknown): value is DevToolsMode {
    return DEV_TOOLS_MODES.has(value);
}

/** Accepts a persisted application theme without coercing external input. */
export function isAppTheme(value: unknown): value is AppTheme {
    return APP_THEMES.has(value);
}

/** Accepts only graphics modes supported by startup and preference updates. */
export function isGraphicsMode(value: unknown): value is GraphicsMode {
    return GRAPHICS_MODES.has(value);
}
