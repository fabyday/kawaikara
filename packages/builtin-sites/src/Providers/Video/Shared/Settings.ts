import type { ProviderSettings } from '@kawaikara/site-api';

/** Imports legacy application preferences while preserving every namespaced user choice. */
export function migrateVideoSettings(
    legacy: {
        /** Previous global layout preference. */ readonly videoControlsLayout?: unknown;
        /** Previous global seek preference. */ readonly videoSeekSeconds?: unknown;
        /** Previous global overlay timeout. */ readonly videoOverlayHideSeconds?: unknown;
    },
    stored: ProviderSettings = {},
): ProviderSettings {
    const values = {
        controlsLayout:
            legacy.videoControlsLayout === 'overlay' ? 'overlay' : 'inline',
        seekSeconds:
            typeof legacy.videoSeekSeconds === 'number' &&
            Number.isFinite(legacy.videoSeekSeconds)
                ? Math.max(1, Math.min(3600, legacy.videoSeekSeconds))
                : 10,
        overlayHideSeconds:
            typeof legacy.videoOverlayHideSeconds === 'number' &&
            Number.isFinite(legacy.videoOverlayHideSeconds)
                ? Math.max(0.5, Math.min(30, legacy.videoOverlayHideSeconds))
                : 1.8,
        ...stored,
    };
    return {
        ...values,
        controlsLayout:
            values.controlsLayout === 'overlay' ? 'overlay' : 'inline',
        seekSeconds:
            typeof values.seekSeconds === 'number' &&
            Number.isFinite(values.seekSeconds)
                ? Math.max(1, Math.min(3600, values.seekSeconds))
                : 10,
        overlayHideSeconds:
            typeof values.overlayHideSeconds === 'number' &&
            Number.isFinite(values.overlayHideSeconds)
                ? Math.max(0.5, Math.min(30, values.overlayHideSeconds))
                : 1.8,
    };
}

