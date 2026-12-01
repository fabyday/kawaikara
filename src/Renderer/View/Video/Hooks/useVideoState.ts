import {
    type MpvVideoElement,
    type MpvVideoState,
} from 'electron-mpv-video/renderer';
import Hls from 'hls.js';
import { useRef, useState } from 'react';
import type { RendererMessages, VideoMessages } from '../../../../Common/IPC';
import { DEFAULT_VIDEO_SEEK_SECONDS } from '../../../../Common/VideoControls';
import type { MpvSeekQueue } from '../Playback/MpvSeekQueue';
import { INITIAL_PLAYER_STATE } from '../Playback/PlayerDefaults';
import {
    FallbackReason,
    PlaybackBackend,
    PlayerSource,
    VideoPreferences,
    VideoSeekRange,
} from '../Types';

/** Coordinates video state behavior for this View. */
export function useVideoState() {
    const playerHostRef = useRef<HTMLDivElement>(null);

    const playerRef = useRef<MpvVideoElement | null>(null);

    const fallbackVideoRef = useRef<HTMLVideoElement>(null);

    const hlsRef = useRef<Hls | null>(null);

    const fallbackFrameSamplesRef = useRef<number[]>([]);

    const rendererLogSignatureRef = useRef('');

    const playerStateRef = useRef<MpvVideoState>(INITIAL_PLAYER_STATE);

    const pendingMpvStateRef = useRef<MpvVideoState | undefined>(undefined);

    const mpvStateUiTimerRef = useRef<number | undefined>(undefined);

    const backendRef = useRef<PlaybackBackend>('detecting');

    const sourceRef = useRef<PlayerSource | undefined>(undefined);

    const viewVisibleRef = useRef(true);

    const controlsHideTimerRef = useRef<number | undefined>(undefined);

    const titleHideTimerRef = useRef<number | undefined>(undefined);

    const timelineRef = useRef<HTMLInputElement>(null);

    const scrubbingRef = useRef(false);

    const scrubPointerIdRef = useRef<number | undefined>(undefined);

    const scrubTargetRef = useRef(0);

    const lastScrubPreviewAtRef = useRef(Number.NEGATIVE_INFINITY);

    const volumeRef = useRef(100);

    const pendingVolumePersistRef = useRef<number | undefined>(undefined);

    const volumePersistTimerRef = useRef<number | undefined>(undefined);

    const openGenerationRef = useRef(0);

    const sourceOpeningRef = useRef(false);

    const mpvSeekQueueRef = useRef<MpvSeekQueue | undefined>(undefined);

    const replayInFlightRef = useRef(false);

    const labelsRef = useRef<VideoMessages | undefined>(undefined);

    const revealControlsRef = useRef<() => void>(() => undefined);

    const [backend, setBackend] = useState<PlaybackBackend>('detecting');

    const [fallbackReason, setFallbackReason] = useState<FallbackReason>();

    const [hardwareAccelerationDisabled, setHardwareAccelerationDisabled] =
        useState(false);

    const [electronGpuAccelerationEnabled, setElectronGpuAccelerationEnabled] =
        useState(true);

    const [mpvRenderMode, setMpvRenderMode] = useState<
        'shared-texture' | 'webgl' | 'canvas2d'
    >('shared-texture');

    const [playerState, setPlayerState] = useState(INITIAL_PLAYER_STATE);

    const [source, setSource] = useState<PlayerSource>();

    const [sourceRevision, setSourceRevision] = useState(0);

    const [hlsUrl, setHlsUrl] = useState('');

    const [error, setError] = useState<string>();

    const [loading, setLoading] = useState(false);

    const [sourcePanelOpen, setSourcePanelOpen] = useState(true);

    const [initialRequestResolved, setInitialRequestResolved] = useState(false);

    const [requestedDirectory, setRequestedDirectory] = useState<string>();

    const [lastBrowseDirectory, setLastBrowseDirectory] = useState<string>();

    const [fullScreen, setFullScreen] = useState(false);

    const [pictureInPicture, setPictureInPicture] = useState(false);

    const [pictureInPicturePointerInside, setPictureInPicturePointerInside] =
        useState(false);

    const [hlsPanelOpen, setHlsPanelOpen] = useState(false);

    const [controlsVisible, setControlsVisible] = useState(true);

    const [titleVisible, setTitleVisible] = useState(false);

    const [scrubTime, setScrubTime] = useState<number>();

    const [hlsSeekRange, setHlsSeekRange] = useState<VideoSeekRange>();

    const [followingLive, setFollowingLive] = useState(false);

    const [volume, setVolume] = useState(100);

    const [localization, setLocalization] = useState<RendererMessages>();

    const [preferences, setPreferences] = useState<VideoPreferences>({
        appTheme: 'dark',
        shortcuts: {},
        videoControlsLayout: 'inline',
        videoOverlayHideSeconds: 1.8,
        videoSeekSeconds: DEFAULT_VIDEO_SEEK_SECONDS,
        videoVolume: 100,
    });

    return {
        playerHostRef,
        playerRef,
        fallbackVideoRef,
        hlsRef,
        fallbackFrameSamplesRef,
        rendererLogSignatureRef,
        playerStateRef,
        pendingMpvStateRef,
        mpvStateUiTimerRef,
        backendRef,
        sourceRef,
        viewVisibleRef,
        controlsHideTimerRef,
        titleHideTimerRef,
        timelineRef,
        scrubbingRef,
        scrubPointerIdRef,
        scrubTargetRef,
        lastScrubPreviewAtRef,
        volumeRef,
        pendingVolumePersistRef,
        volumePersistTimerRef,
        openGenerationRef,
        sourceOpeningRef,
        /** Completion-aware native seek scheduling. */
        mpvSeekQueueRef,
        replayInFlightRef,
        labelsRef,
        revealControlsRef,
        backend,
        setBackend,
        fallbackReason,
        setFallbackReason,
        hardwareAccelerationDisabled,
        setHardwareAccelerationDisabled,
        electronGpuAccelerationEnabled,
        setElectronGpuAccelerationEnabled,
        mpvRenderMode,
        setMpvRenderMode,
        playerState,
        setPlayerState,
        source,
        setSource,
        sourceRevision,
        setSourceRevision,
        hlsUrl,
        setHlsUrl,
        error,
        setError,
        loading,
        setLoading,
        sourcePanelOpen,
        setSourcePanelOpen,
        initialRequestResolved,
        setInitialRequestResolved,
        requestedDirectory,
        setRequestedDirectory,
        lastBrowseDirectory,
        setLastBrowseDirectory,
        fullScreen,
        setFullScreen,
        pictureInPicture,
        setPictureInPicture,
        pictureInPicturePointerInside,
        setPictureInPicturePointerInside,
        hlsPanelOpen,
        setHlsPanelOpen,
        controlsVisible,
        setControlsVisible,
        titleVisible,
        setTitleVisible,
        scrubTime,
        setScrubTime,
        hlsSeekRange,
        setHlsSeekRange,
        followingLive,
        setFollowingLive,
        volume,
        setVolume,
        localization,
        setLocalization,
        preferences,
        setPreferences,
    };
}
