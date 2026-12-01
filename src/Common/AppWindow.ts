import {
    isFiniteNumber,
    isNonBlankString,
    isObject,
    isPositiveFiniteNumber,
} from './Validation';
/** Startup presets retained from the original main-branch window manager. */
export const APP_WINDOW_SIZE_PRESETS = [
    {
        width: 720,
        height: 480,
    },
    {
        width: 720,
        height: 576,
    },
    {
        width: 800,
        height: 600,
    },
    {
        width: 1280,
        height: 720,
    },
    {
        width: 1920,
        height: 1080,
    },
    {
        width: 3840,
        height: 2160,
    },
    {
        width: 7680,
        height: 4320,
    },
] as const;

/** Shared limits for manual input and native startup bounds. */
export const APP_WINDOW_SIZE_LIMITS = {
    minWidth: 720,
    minHeight: 480,
    maxWidth: 2147483647,
    maxHeight: 2147483647,
} as const;

/** Startup-only window settings, independent of PiP and live window resizing. */
export interface AppWindowPreference {
    /** A resolution string from the preset list, or custom. */
    readonly preset: string;
    /** Manual width in Electron logical pixels. */
    readonly width: number;
    /** Manual height in Electron logical pixels. */
    readonly height: number;
    /** Selects the last closing position, primary display, or a specific display. */
    readonly monitor: 'last-position' | 'last-display' | 'primary' | 'display';
    /** Reopen using the last normal size or filled-work-area intent. */
    readonly rememberSize?: boolean;
    /** Stable Electron display ID for explicit selection. */
    readonly displayId?: string;
}

/** Last normal-window position; stored separately from editable startup settings. */
export interface AppWindowLastPosition {
    /** Display containing the normal window. */
    readonly displayId: string;
    /** Horizontal desktop coordinate. */
    readonly x: number;
    /** Vertical desktop coordinate. */
    readonly y: number;
    /** Last width, when recorded by a version supporting size memory. */
    readonly width?: number;
    /** Last height. */
    readonly height?: number;
    /** Refit the entire work area, including when the display has disappeared. */
    readonly fillsWorkArea?: boolean;
}

/** Default app size and monitor policy. */
export const DEFAULT_APP_WINDOW: AppWindowPreference = {
    preset: '1280x720',
    width: 1280,
    height: 720,
    monitor: 'last-position',
};

/** Rejects malformed values and clamps both manual dimensions. */
export function validateAppWindow(value: unknown): AppWindowPreference {
    const candidate = isObject(value) ? value : {};
    const preset = APP_WINDOW_SIZE_PRESETS.find(
        (size) => `${size.width}x${size.height}` === candidate.preset,
    );
    const monitor = resolveAppWindowMonitor(candidate.monitor);
    return {
        preset: preset
            ? `${preset.width}x${preset.height}`
            : resolveAppWindowPreset(candidate.preset),
        /** Size memory is explicitly enabled. */
        rememberSize: candidate.rememberSize === true,
        width: clampDimension(
            candidate.width,
            DEFAULT_APP_WINDOW.width,
            APP_WINDOW_SIZE_LIMITS.minWidth,
            APP_WINDOW_SIZE_LIMITS.maxWidth,
        ),
        height: clampDimension(
            candidate.height,
            DEFAULT_APP_WINDOW.height,
            APP_WINDOW_SIZE_LIMITS.minHeight,
            APP_WINDOW_SIZE_LIMITS.maxHeight,
        ),
        monitor:
            monitor === 'display' &&
            !(
                typeof candidate.displayId === 'string' &&
                candidate.displayId.trim()
            )
                ? 'primary'
                : monitor,
        ...(typeof candidate.displayId === 'string' &&
        candidate.displayId.trim()
            ? { displayId: candidate.displayId }
            : {}),
    };
}

/** Validates persisted placement without rejecting negative multi-monitor coordinates. */
export function validateAppWindowLastPosition(
    value: unknown,
): AppWindowLastPosition | undefined {
    if (!isObject(value)) return undefined;
    const candidate = value;
    if (!isNonBlankString(candidate.displayId)) return undefined;
    if (!isFiniteNumber(candidate.x) || !isFiniteNumber(candidate.y))
        return undefined;
    return {
        displayId: candidate.displayId,
        x: Math.round(candidate.x),
        y: Math.round(candidate.y),
        ...(isPositiveFiniteNumber(candidate.width) &&
        isPositiveFiniteNumber(candidate.height)
            ? {
                  width: Math.round(candidate.width),
                  height: Math.round(candidate.height),
                  fillsWorkArea: candidate.fillsWorkArea === true,
              }
            : {}),
    };
}

/** Minimal display geometry shared by startup placement and its tests. */
export interface AppWindowDisplay {
    /** Native display identifier. */
    readonly id: string | number;
    /** Usable desktop rectangle, excluding the taskbar or dock. */
    readonly workArea: {
        /** The x value. */
        x: number;
        /** The y value. */
        y: number;
        /** The width value. */
        width: number;
        /** The height value. */
        height: number;
    };
}

/** Restores a visible startup window, falling back to the primary monitor. */
export function resolveAppWindowBounds(
    preference: AppWindowPreference,
    lastPosition: AppWindowLastPosition | undefined,
    displays: readonly AppWindowDisplay[],
    primary: AppWindowDisplay,
): {
    /** The x value. */
    x: number;
    /** The y value. */
    y: number;
    /** The width value. */
    width: number;
    /** The height value. */
    height: number;
} {
    const value = validateAppWindow(preference);
    const display = resolveAppWindowDisplay(
        value,
        lastPosition,
        displays,
        primary,
    );
    const area = display.workArea;
    let rememberedSize: typeof lastPosition | typeof area;
    if (value.rememberSize && lastPosition?.width && lastPosition.height) {
        rememberedSize = lastPosition.fillsWorkArea ? area : lastPosition;
    }
    const size =
        value.preset === 'maximum' && !rememberedSize
            ? area
            : (rememberedSize ??
              APP_WINDOW_SIZE_PRESETS.find(
                  (item) => `${item.width}x${item.height}` === value.preset,
              ) ??
              value);
    const width = Math.max(
        APP_WINDOW_SIZE_LIMITS.minWidth,
        Math.min(size.width ?? value.width, area.width),
    );
    const height = Math.max(
        APP_WINDOW_SIZE_LIMITS.minHeight,
        Math.min(size.height ?? value.height, area.height),
    );
    const restore =
        value.monitor === 'last-position' &&
        lastPosition?.displayId === String(display.id);
    const x = restore ? lastPosition.x : area.x + (area.width - width) / 2;
    const y = restore ? lastPosition.y : area.y + (area.height - height) / 2;
    return {
        width,
        height,
        x: Math.round(
            Math.max(area.x, Math.min(x, area.x + area.width - width)),
        ),
        y: Math.round(
            Math.max(area.y, Math.min(y, area.y + area.height - height)),
        ),
    };
}

/** Resolves the same target monitor in the renderer, save handler and startup. */
export function resolveAppWindowDisplay<T extends AppWindowDisplay>(
    preference: AppWindowPreference,
    lastPosition: AppWindowLastPosition | undefined,
    displays: readonly T[],
    primary: T,
): T {
    let wantedId: string | undefined;
    switch (preference.monitor) {
        case 'display':
            wantedId = preference.displayId;
            break;
        case 'last-position':
        case 'last-display':
            wantedId = lastPosition?.displayId;
            break;
    }
    return (
        displays.find((display) => String(display.id) === wantedId) ?? primary
    );
}

/** Computes input limits from the OS work area in logical pixels. */
export function getAppWindowSizeLimits(display: AppWindowDisplay) {
    return {
        minWidth: APP_WINDOW_SIZE_LIMITS.minWidth,
        minHeight: APP_WINDOW_SIZE_LIMITS.minHeight,
        maxWidth: Math.max(
            APP_WINDOW_SIZE_LIMITS.minWidth,
            Math.floor(display.workArea.width),
        ),
        maxHeight: Math.max(
            APP_WINDOW_SIZE_LIMITS.minHeight,
            Math.floor(display.workArea.height),
        ),
    };
}

/** Normalizes a saved or displayed preset against the current monitor topology. */
export function fitAppWindowPreference(
    preference: AppWindowPreference,
    display: AppWindowDisplay,
): AppWindowPreference {
    const value = validateAppWindow(preference);
    const limits = getAppWindowSizeLimits(display);
    const size =
        value.preset === 'maximum'
            ? display.workArea
            : (APP_WINDOW_SIZE_PRESETS.find(
                  (size) => `${size.width}x${size.height}` === value.preset,
              ) ?? value);
    const width = clampDimension(
        size.width,
        DEFAULT_APP_WINDOW.width,
        limits.minWidth,
        limits.maxWidth,
    );
    const height = clampDimension(
        size.height,
        DEFAULT_APP_WINDOW.height,
        limits.minHeight,
        limits.maxHeight,
    );
    return {
        ...value,
        width,
        height,
        preset:
            width === size.width && height === size.height
                ? value.preset
                : 'custom',
    };
}

/** Uses a finite rounded dimension within the shared limits. */
function clampDimension(
    value: unknown,
    fallback: number,
    min: number,
    max: number,
): number {
    return isFiniteNumber(value)
        ? Math.min(max, Math.max(min, Math.round(value)))
        : fallback;
}

function resolveAppWindowPreset(value: unknown): AppWindowPreference['preset'] {
    if (value === 'maximum') return value;
    return value === undefined ? DEFAULT_APP_WINDOW.preset : 'custom';
}
function resolveAppWindowMonitor(
    value: unknown,
): AppWindowPreference['monitor'] {
    switch (value) {
        case 'primary':
        case 'display':
        case 'last-display':
            return value;
        default:
            return 'last-position';
    }
}
