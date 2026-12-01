import { isRecord, isFiniteNumber, isNonBlankString } from './Validation';

/** Common subtitle multiplier; original site typography is preserved at 100%. */
export const DEFAULT_PICTURE_IN_PICTURE_SUBTITLE_SCALE = 1;

/** Common subtitle size preference bounds. */
export const PICTURE_IN_PICTURE_SUBTITLE_SCALE_LIMITS = {
    /** Smallest supported multiplier. */
    min: 0.5,
    /** Largest supported multiplier. */
    max: 3,
    /** Preference control increment. */
    step: 0.1,
} as const;

/** Reject invalid persisted values and clamp finite values to the supported range. */
export function validatePictureInPictureSubtitleScale(value: unknown): number {
    if (!isFiniteNumber(value)) {
        return DEFAULT_PICTURE_IN_PICTURE_SUBTITLE_SCALE;
    }
    return Math.max(
        PICTURE_IN_PICTURE_SUBTITLE_SCALE_LIMITS.min,
        Math.min(PICTURE_IN_PICTURE_SUBTITLE_SCALE_LIMITS.max, value),
    );
}

/** Defines the shared picture in picture size limits constant. */
export const PICTURE_IN_PICTURE_SIZE_LIMITS = {
    minWidth: 320,
    maxWidth: 1920,
    minHeight: 180,
    maxHeight: 1080,
} as const;

/** Defines the shared picture in picture automatic minimum constant. */
export const PICTURE_IN_PICTURE_AUTOMATIC_MINIMUM = {
    width: 200,
    height: 160,
} as const;

/** Defines the shared picture in picture size presets constant. */
export const PICTURE_IN_PICTURE_SIZE_PRESETS = {
    compact: {
        width: 384,
        height: 216,
    },
    medium: {
        width: 512,
        height: 288,
    },
    large: {
        width: 640,
        height: 360,
    },
} as const;

/** Defines the shared picture in picture portrait size limits constant. */
export const PICTURE_IN_PICTURE_PORTRAIT_SIZE_LIMITS = {
    minWidth: 200,
    maxWidth: 1080,
    minHeight: 320,
    maxHeight: 1920,
} as const;

/** Defines the shared picture in picture portrait size presets constant. */
export const PICTURE_IN_PICTURE_PORTRAIT_SIZE_PRESETS = {
    compact: {
        width: 216,
        height: 384,
    },
    medium: {
        width: 288,
        height: 512,
    },
    large: {
        width: 360,
        height: 640,
    },
} as const;

/** Defines the picture in picture size preset type. */
export type PictureInPictureSizePreset =
    | keyof typeof PICTURE_IN_PICTURE_SIZE_PRESETS
    | 'custom';

/** Describes the picture in picture size preference contract. */
export interface PictureInPictureSizePreference {
    /** The preset value. */
    readonly preset: PictureInPictureSizePreset;
    /** The width value. */
    readonly width: number;
    /** The height value. */
    readonly height: number;
}

/** Defines the shared picture in picture positions constant. */
export const PICTURE_IN_PICTURE_POSITIONS = [
    'top-left',
    'top-right',
    'bottom-left',
    'bottom-right',
    'last',
] as const;

/** Defines the picture in picture position type. */
export type PictureInPicturePosition =
    (typeof PICTURE_IN_PICTURE_POSITIONS)[number];

/** Defines the picture in picture monitor mode type. */
export type PictureInPictureMonitorMode =
    | 'current'
    | 'primary'
    | 'last-position'
    | 'last'
    | 'display';

/** Describes the picture in picture monitor preference contract. */
export interface PictureInPictureMonitorPreference {
    /** The mode value. */
    readonly mode: PictureInPictureMonitorMode;
    /** The display ID value. */
    readonly displayId?: string;
}

/** Describes the picture in picture last placement contract. */
export interface PictureInPictureLastPlacement {
    /** The display ID value. */
    readonly displayId: string;
    /** The x ratio value. */
    readonly xRatio: number;
    /** The y ratio value. */
    readonly yRatio: number;
    /** Exact DIP coordinates for same-monitor restoration; absent in older preferences. */
    readonly x?: number;
    /** Exact vertical DIP coordinate. */
    readonly y?: number;
}

/** Describes the picture in picture placement preference contract. */
export interface PictureInPicturePlacementPreference {
    /** The position value. */
    readonly position: PictureInPicturePosition;
    /** The monitor value. */
    readonly monitor: PictureInPictureMonitorPreference;
    /** The last placement value. */
    readonly lastPlacement?: PictureInPictureLastPlacement;
    /** Whether a completed drag springs to the corner of its current quadrant. */
    readonly align?: boolean;
}

/** Defines the shared default picture in picture size constant. */
export const DEFAULT_PICTURE_IN_PICTURE_SIZE: PictureInPictureSizePreference = {
    preset: 'medium',
    width: PICTURE_IN_PICTURE_SIZE_PRESETS.medium.width,
    height: PICTURE_IN_PICTURE_SIZE_PRESETS.medium.height,
};

/** Defines the shared default picture in picture portrait size constant. */
export const DEFAULT_PICTURE_IN_PICTURE_PORTRAIT_SIZE: PictureInPictureSizePreference =
    {
        preset: 'medium',
        width: PICTURE_IN_PICTURE_PORTRAIT_SIZE_PRESETS.medium.width,
        height: PICTURE_IN_PICTURE_PORTRAIT_SIZE_PRESETS.medium.height,
    };

/** Defines the shared default picture in picture placement constant. */
export const DEFAULT_PICTURE_IN_PICTURE_PLACEMENT: PictureInPicturePlacementPreference =
    {
        position: 'top-right',
        monitor: {
            mode: 'current',
        },
    };

/** Resolves the picture in picture size. */
export function resolvePictureInPictureSize(
    preference: PictureInPictureSizePreference,
    videoAspectRatio?: number,
    orientation: 'landscape' | 'portrait' = 'landscape',
): {
    /** The width value. */
    readonly width: number;
    /** The height value. */
    readonly height: number;
} {
    const presets =
        orientation === 'portrait'
            ? PICTURE_IN_PICTURE_PORTRAIT_SIZE_PRESETS
            : PICTURE_IN_PICTURE_SIZE_PRESETS;
    const limits =
        orientation === 'portrait'
            ? PICTURE_IN_PICTURE_PORTRAIT_SIZE_LIMITS
            : PICTURE_IN_PICTURE_SIZE_LIMITS;
    if (preference.preset !== 'custom') {
        const preset = presets[preference.preset];
        if (!isUsableAspectRatio(videoAspectRatio)) return preset;
        const area = preset.width * preset.height;
        let width = Math.sqrt(area * videoAspectRatio);
        let height = width / videoAspectRatio;
        const minimumScale = Math.max(
            1,
            PICTURE_IN_PICTURE_AUTOMATIC_MINIMUM.width / width,
            PICTURE_IN_PICTURE_AUTOMATIC_MINIMUM.height / height,
        );
        width *= minimumScale;
        height *= minimumScale;
        const maximumScale = Math.min(
            1,
            limits.maxWidth / width,
            limits.maxHeight / height,
        );
        return {
            width: Math.round(width * maximumScale),
            height: Math.round(height * maximumScale),
        };
    }
    return {
        width: clampInteger(preference.width, limits.minWidth, limits.maxWidth),
        height: clampInteger(
            preference.height,
            limits.minHeight,
            limits.maxHeight,
        ),
    };
}

function isUsableAspectRatio(value: unknown): value is number {
    return isFiniteNumber(value) && value >= 0.1 && value <= 10;
}

/** Validates the picture in picture size. */
export function validatePictureInPictureSize(
    value: unknown,
): PictureInPictureSizePreference {
    return validateSizePreference(
        value,
        PICTURE_IN_PICTURE_SIZE_LIMITS,
        DEFAULT_PICTURE_IN_PICTURE_SIZE,
    );
}

/** Validates the picture in picture portrait size. */
export function validatePictureInPicturePortraitSize(
    value: unknown,
): PictureInPictureSizePreference {
    return validateSizePreference(
        value,
        PICTURE_IN_PICTURE_PORTRAIT_SIZE_LIMITS,
        DEFAULT_PICTURE_IN_PICTURE_PORTRAIT_SIZE,
    );
}

/** Validates the size preference. */
function validateSizePreference(
    value: unknown,
    limits: {
        /** The max height value. */
        readonly maxHeight: number;
        /** The max width value. */
        readonly maxWidth: number;
        /** The min height value. */
        readonly minHeight: number;
        /** The min width value. */
        readonly minWidth: number;
    },
    defaults: PictureInPictureSizePreference,
): PictureInPictureSizePreference {
    if (!isRecord(value)) {
        return defaults;
    }
    const candidate = value;
    const preset = isPictureInPictureSizePreset(candidate.preset)
        ? candidate.preset
        : defaults.preset;
    return {
        preset,
        width: clampInteger(
            candidate.width,
            limits.minWidth,
            limits.maxWidth,
            defaults.width,
        ),
        height: clampInteger(
            candidate.height,
            limits.minHeight,
            limits.maxHeight,
            defaults.height,
        ),
    };
}

/** Validates the picture in picture placement. */
export function validatePictureInPicturePlacement(
    value: unknown,
): PictureInPicturePlacementPreference {
    if (!isRecord(value)) {
        return DEFAULT_PICTURE_IN_PICTURE_PLACEMENT;
    }
    const candidate = value;
    const position =
        PICTURE_IN_PICTURE_POSITIONS.find(
            (position) => position === candidate.position,
        ) ?? DEFAULT_PICTURE_IN_PICTURE_PLACEMENT.position;
    const monitor =
        position === 'last'
            ? { mode: 'last-position' as const }
            : validatePictureInPictureMonitor(candidate.monitor);
    return {
        position: position === 'last' ? 'top-right' : position,
        /** Existing installations keep free positioning until explicitly enabled. */
        align: monitor.mode !== 'last-position' && candidate.align === true,
        monitor,
        ...validateLastPlacement(candidate.lastPlacement),
    };
}

/** Validates the picture in picture monitor. */
function validatePictureInPictureMonitor(
    value: unknown,
): PictureInPictureMonitorPreference {
    if (!isRecord(value)) {
        return DEFAULT_PICTURE_IN_PICTURE_PLACEMENT.monitor;
    }
    const candidate = value;
    const mode = [
        'current',
        'primary',
        'last-position',
        'last',
        'display',
    ].includes(String(candidate.mode))
        ? (candidate.mode as PictureInPictureMonitorMode)
        : DEFAULT_PICTURE_IN_PICTURE_PLACEMENT.monitor.mode;
    if (
        mode === 'display' &&
        typeof candidate.displayId === 'string' &&
        candidate.displayId.trim()
    ) {
        return {
            mode,
            displayId: candidate.displayId,
        };
    }
    return mode === 'display'
        ? DEFAULT_PICTURE_IN_PICTURE_PLACEMENT.monitor
        : {
              mode,
          };
}

/** Validates the last placement. */
function validateLastPlacement(
    value: unknown,
): Partial<Pick<PictureInPicturePlacementPreference, 'lastPlacement'>> {
    if (!isRecord(value)) return {};
    const candidate = value;
    if (!isNonBlankString(candidate.displayId)) return {};
    if (
        !isFiniteNumber(candidate.xRatio) ||
        !isFiniteNumber(candidate.yRatio)
    ) {
        return {};
    }
    return {
        lastPlacement: {
            displayId: candidate.displayId,
            xRatio: Math.min(1, Math.max(0, candidate.xRatio)),
            yRatio: Math.min(1, Math.max(0, candidate.yRatio)),
            ...(isFiniteNumber(candidate.x) && isFiniteNumber(candidate.y)
                ? { x: Math.round(candidate.x), y: Math.round(candidate.y) }
                : {}),
        },
    };
}

function isPictureInPictureSizePreset(
    value: unknown,
): value is PictureInPictureSizePreset {
    return ['compact', 'medium', 'large', 'custom'].includes(String(value));
}

function clampInteger(
    value: unknown,
    minimum: number,
    maximum: number,
    fallback = minimum,
): number {
    const number = typeof value === 'number' ? value : Number.NaN;
    if (!Number.isFinite(number)) return fallback;
    return Math.min(maximum, Math.max(minimum, Math.round(number)));
}
