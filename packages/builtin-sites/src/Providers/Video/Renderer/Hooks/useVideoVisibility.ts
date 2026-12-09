import { videoHost } from '../Host';
import { useEffect } from 'react';
import { type useVideoChrome } from './useVideoChrome';
import { type useVideoState } from './useVideoState';

/** Inputs used by useVideoVisibility. */
type VideoVisibilityOptions = Pick<
    ReturnType<typeof useVideoState>,
    | 'mpvSeekQueueRef'
    | 'viewVisibleRef'
    | 'playerStateRef'
    | 'sourceRef'
    | 'setControlsVisible'
    | 'setTitleVisible'
    | 'backendRef'
    | 'fallbackVideoRef'
    | 'playerRef'
> &
    Pick<
        ReturnType<typeof useVideoChrome>,
        'clearControlsHideTimer' | 'clearTitleHideTimer'
    >;

/** Coordinates video visibility behavior for this View. */
export function useVideoVisibility({
    mpvSeekQueueRef,
    viewVisibleRef,
    playerStateRef,
    sourceRef,
    clearControlsHideTimer,
    clearTitleHideTimer,
    setControlsVisible,
    setTitleVisible,
    backendRef,
    fallbackVideoRef,
    playerRef,
}: VideoVisibilityOptions) {
    useEffect(
        () =>
            videoHost.application.onVisibilityChanged((visible) => {
                viewVisibleRef.current = visible;
                if (visible) {
                    const state = playerStateRef.current;
                    videoHost.presentation.update({
                        ready: Boolean(
                            sourceRef.current &&
                                state.width > 0 &&
                                state.height > 0 &&
                                !['Idle', 'Opening'].includes(state.status),
                        ),
                        width: state.width,
                        height: state.height,
                    });
                    return;
                }
                mpvSeekQueueRef.current?.cancel();
                clearControlsHideTimer();
                clearTitleHideTimer();
                setControlsVisible(false);
                setTitleVisible(false);
                if (backendRef.current === 'chromium') {
                    fallbackVideoRef.current?.pause();
                    return;
                }
                void playerRef.current?.pause().catch((reason: unknown) => {
                    console.warn(
                        '[video] Playback could not be paused while hidden.',
                        reason,
                    );
                });
            }),
        [clearControlsHideTimer, clearTitleHideTimer],
    );
}
