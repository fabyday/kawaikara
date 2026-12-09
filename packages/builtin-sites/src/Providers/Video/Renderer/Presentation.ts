import { type MpvVideoState } from 'electron-mpv-video/renderer';
import { type FocusEvent } from 'react';
import type { VideoMessages } from '../Shared/Environment';
import type {
    PlayerSource,
    VideoPreferences,
    PlaybackBackend,
    FallbackReason,
    VideoSeekRange,
} from './Types';

const MISSING_MPV_BINARY_PATTERN =
    /mpv_addon|libmpv|dll|module could not be found|was compiled against/i;

/** Performs the blur video control operation. */
export function blurVideoControl(event: FocusEvent<HTMLElement>): void {
    event.currentTarget.blur();
}

/** Formats the duration. */
export function formatDuration(value: number): string {
    if (!Number.isFinite(value) || value < 0) return '--:--';
    const totalSeconds = Math.floor(value);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const minuteText = String(minutes).padStart(hours ? 2 : 1, '0');
    const secondText = String(seconds).padStart(2, '0');
    return hours
        ? `${String(hours)}:${minuteText}:${secondText}`
        : `${minuteText}:${secondText}`;
}

/** Returns the metadata label. */
export function getMetadataLabel(
    state: MpvVideoState,
    hasTimeline: boolean,
    liveLabel: string,
): string {
    const parts = [];
    if (state.codec && state.codec !== '-')
        parts.push(state.codec.toUpperCase());
    if (state.width > 0 && state.height > 0)
        parts.push(`${state.width}×${state.height}`);
    if (state.fps > 0)
        parts.push(`${state.fps.toFixed(2).replace(/\.00$/, '')} fps`);
    parts.push(hasTimeline ? formatDuration(state.duration) : liveLabel);
    return parts.join(' · ');
}

/** Determines whether the HTTP URL condition applies. */
export function isHttpUrl(value: string): boolean {
    try {
        return ['http:', 'https:'].includes(new URL(value).protocol);
    } catch {
        return false;
    }
}

/** Returns the stream label. */
export function getStreamLabel(value: string): string {
    try {
        const url = new URL(value);
        const tail = url.pathname.split('/').filter(Boolean).pop();
        return tail ? `${url.hostname} · ${tail}` : url.hostname;
    } catch {
        return value;
    }
}

/** Returns the chromium error message. */
export function getChromiumErrorMessage(
    reason: unknown,
    labels: VideoMessages,
): string {
    const message = getErrorText(reason).trim();
    return message
        ? `${labels.chromiumPlaybackFailed} ${message}`
        : labels.chromiumPlaybackFailed;
}

/** Returns an HLS source validation error message. */
export function getHlsPlaybackErrorMessage(
    reason: unknown,
    labels: VideoMessages,
): string {
    const message = getErrorText(reason).trim();
    return message
        ? `${labels.hlsPlaybackFailed} ${message}`
        : labels.hlsPlaybackFailed;
}

/** Returns the MPV error message. */
export function getMpvErrorMessage(
    reason: unknown,
    labels: VideoMessages,
): string {
    const message = getErrorText(reason);
    if (isMissingMpvBinary(message)) {
        return labels.runtimeMissing;
    }
    return message.trim()
        ? `${labels.playbackFailed} ${message}`
        : labels.playbackFailed;
}

/** Returns the error text. */
export function getErrorText(reason: unknown): string {
    return reason instanceof Error ? reason.message : String(reason ?? '');
}

/** Determines whether the same player source condition applies. */
export function isSamePlayerSource(
    current: PlayerSource | undefined,
    next: PlayerSource,
): boolean {
    return Boolean(
        current &&
            current.kind === next.kind &&
            current.nativeValue === next.nativeValue &&
            current.chromiumValue === next.chromiumValue,
    );
}

/** Performs the are video preferences equal operation. */
export function areVideoPreferencesEqual(
    current: VideoPreferences,
    next: VideoPreferences,
): boolean {
    return (
        current.appTheme === next.appTheme &&
        current.videoControlsLayout === next.videoControlsLayout &&
        current.videoOverlayHideSeconds === next.videoOverlayHideSeconds &&
        current.videoSeekSeconds === next.videoSeekSeconds &&
        current.videoVolume === next.videoVolume &&
        areShortcutRecordsEqual(current.shortcuts, next.shortcuts)
    );
}

/** Performs the are shortcut records equal operation. */
export function areShortcutRecordsEqual(
    current: VideoPreferences['shortcuts'],
    next: VideoPreferences['shortcuts'],
): boolean {
    const currentKeys = Object.keys(current);
    const nextKeys = Object.keys(next);
    return (
        currentKeys.length === nextKeys.length &&
        currentKeys.every((key) => current[key] === next[key])
    );
}

/** Recognizes native playback library loading errors for the user-facing installation message. */
function isMissingMpvBinary(value: string): boolean {
    return MISSING_MPV_BINARY_PATTERN.test(value);
}

/** Chooses the source-specific error before the backend-specific fallback. */
export function getPlaybackErrorMessage(
    reason: unknown,
    labels: VideoMessages | undefined,
    kind: PlayerSource['kind'],
    backend: PlaybackBackend,
): string {
    if (!labels) return getErrorText(reason);
    if (kind === 'hls') return getHlsPlaybackErrorMessage(reason, labels);
    return backend === 'chromium'
        ? getChromiumErrorMessage(reason, labels)
        : getMpvErrorMessage(reason, labels);
}

/** Presentation policy for the active native or Chromium renderer. */
export interface VideoBackendPresentation {
    /** Backend whose availability determines the final fallback warning. */
    backend: PlaybackBackend;
    /** Application-level GPU enablement takes precedence over backend warnings. */
    electronGpuAccelerationEnabled: boolean;
    /** User-selected software decoding/rendering mode. */
    hardwareAccelerationDisabled: boolean;
    /** Reason Chromium was selected instead of the native backend. */
    fallbackReason?: FallbackReason;
}

/** Resolves graphics warnings in their existing user-visible priority order. */
export function getVideoBackendWarning(
    state: VideoBackendPresentation,
    labels: VideoMessages,
): string | undefined {
    if (!state.electronGpuAccelerationEnabled)
        return labels.captureCompatibleRenderingWarning;
    if (state.hardwareAccelerationDisabled)
        return labels.softwareRenderingWarning;
    if (state.backend !== 'chromium') return undefined;
    switch (state.fallbackReason) {
        case 'intel-mac':
            return labels.intelMacFallback;
        case 'native-error':
            return labels.nativeErrorFallback;
        default:
            return labels.nativeUnavailableFallback;
    }
}

/** Formats the backend identity independently from graphics compatibility warnings. */
export function getVideoBackendLabel(
    backend: PlaybackBackend,
    labels: VideoMessages,
): string {
    if (backend === 'libmpv') return 'libmpv';
    return backend === 'chromium'
        ? labels.chromiumFallback
        : labels.detectingBackend;
}

/** Keeps live-edge behavior distinct from finite seek-range progress. */
export function getTimelineProgress(
    range: VideoSeekRange | undefined,
    time: number,
    isHls: boolean,
    followingLive: boolean,
): number {
    if (isHls && followingLive) return 100;
    if (!range) return isHls ? 100 : 0;
    return Math.min(
        100,
        Math.max(0, ((time - range.start) / (range.end - range.start)) * 100),
    );
}

/** Resolves the slider position for live playback, finite ranges and unavailable timelines. */
export function getTimelinePosition(
    range: VideoSeekRange | undefined,
    time: number,
    isHls: boolean,
    followingLive: boolean,
): number {
    if (!range) return isHls ? 1 : 0;
    if (isHls && followingLive) return range.end;
    return Math.min(range.end, Math.max(range.start, time));
}
