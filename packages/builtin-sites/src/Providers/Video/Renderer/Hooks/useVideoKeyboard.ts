import { videoHost } from '../Host';
import {
    registerViewShortcuts,
    ShortcutKey,
    ShortcutModifier,
    type ViewShortcut,
} from '@kawaikara/site-api';
import { useEffect } from 'react';
import type { VideoMessages } from '../../Shared/Environment';
import {
    VIDEO_SHORTCUTS,
    type VideoShortcutId,
} from '../../Shared/VideoControls';
import { VIDEO_VOLUME_STEP } from '../Playback/PlayerDefaults';
import { runVideoShortcut } from '../Playback/VideoShortcuts';
import { getMpvErrorMessage } from '../Presentation';
import { type usePlaybackControls } from './usePlaybackControls';
import { type useVideoChrome } from './useVideoChrome';
import { type useVideoState } from './useVideoState';
import { type useVideoVolume } from './useVideoVolume';

/** Inputs used by useVideoKeyboard. */
type VideoKeyboardOptions = Pick<
    ReturnType<typeof useVideoState>,
    | 'pictureInPicture'
    | 'hlsPanelOpen'
    | 'sourcePanelOpen'
    | 'source'
    | 'setSourcePanelOpen'
    | 'lastBrowseDirectory'
    | 'setRequestedDirectory'
    | 'volumeRef'
    | 'preferences'
    | 'playerRef'
    | 'fallbackVideoRef'
    | 'backendRef'
    | 'playerStateRef'
    | 'setError'
> &
    Pick<
        ReturnType<typeof useVideoChrome>,
        'closeHlsPanel' | 'revealControls'
    > &
    Pick<ReturnType<typeof usePlaybackControls>, 'togglePlayback' | 'seekTo'> &
    Pick<ReturnType<typeof useVideoVolume>, 'updateVolume'> & {
        /** The labels value for this section. */
        readonly labels: VideoMessages;
    };

/** Coordinates video keyboard behavior for this View. */
export function useVideoKeyboard({
    pictureInPicture,
    hlsPanelOpen,
    closeHlsPanel,

    sourcePanelOpen,
    source,
    setSourcePanelOpen,
    lastBrowseDirectory,
    setRequestedDirectory,
    revealControls,
    togglePlayback,
    updateVolume,
    volumeRef,
    preferences,
    playerRef,
    fallbackVideoRef,
    backendRef,
    playerStateRef,
    seekTo,
    setError,
    labels,
}: VideoKeyboardOptions) {
    useEffect(() => {
        const bindings: ViewShortcut<
            | VideoShortcutId
            | 'close'
            | 'toggle-playback'
            | 'volume-up'
            | 'volume-down'
        >[] = [
            {
                action: 'close',
                accelerator: ShortcutKey.Escape,
                allowInEditable: true,
            },
            { action: 'toggle-playback', accelerator: ShortcutKey.Space },
            { action: 'volume-up', accelerator: ShortcutKey.Up, repeat: true },
            {
                action: 'volume-down',
                accelerator: ShortcutKey.Down,
                repeat: true,
            },
            ...VIDEO_SHORTCUTS.map((shortcut) => ({
                action: shortcut.id,
                accelerator:
                    preferences.shortcuts[shortcut.id] ?? shortcut.defaultKey,
                modifierVariants:
                    'modifierVariants' in shortcut
                        ? shortcut.modifierVariants
                        : undefined,
                repeat: true,
            })),
        ];
        return registerViewShortcuts(
            window,
            window.kawaikaraProvider.platform,
            bindings,
            ({ action, extraModifiers }) => {
                if (action === 'close') {
                    void (async () => {
                        if (await videoHost.application.isFullScreen()) {
                            await videoHost.application.exitFullScreen();
                            return;
                        }
                        if (pictureInPicture) {
                            await videoHost.application.togglePictureInPicture();
                            return;
                        }
                        if (hlsPanelOpen) {
                            closeHlsPanel();
                            return;
                        }
                        if (sourcePanelOpen && source) {
                            setSourcePanelOpen(false);
                            return;
                        }
                        if (source && lastBrowseDirectory) {
                            setRequestedDirectory(lastBrowseDirectory);
                            setSourcePanelOpen(true);
                        }
                    })().catch((reason) =>
                        setError(getMpvErrorMessage(reason, labels)),
                    );
                    return;
                }
                revealControls();
                if (action === 'toggle-playback') {
                    togglePlayback();
                    return;
                }
                if (action === 'volume-up' || action === 'volume-down') {
                    updateVolume(
                        volumeRef.current +
                            (action === 'volume-up'
                                ? VIDEO_VOLUME_STEP
                                : -VIDEO_VOLUME_STEP),
                    );
                    return;
                }
                // Precision is a player policy; key parsing and modifier names belong to the SDK.
                const precision =
                    (extraModifiers.includes(ShortcutModifier.Control)
                        ? 0.5
                        : 1) *
                    (extraModifiers.includes(ShortcutModifier.Alt) ? 0.25 : 1);
                void runVideoShortcut(
                    playerRef.current,
                    fallbackVideoRef.current,
                    backendRef.current,
                    playerStateRef.current,
                    action,
                    preferences.videoSeekSeconds * precision,
                    seekTo,
                ).catch((reason) =>
                    setError(getMpvErrorMessage(reason, labels)),
                );
            },
        );
    }, [
        closeHlsPanel,

        hlsPanelOpen,
        labels,
        lastBrowseDirectory,
        pictureInPicture,
        preferences,
        revealControls,
        seekTo,
        source,
        sourcePanelOpen,
        togglePlayback,
        updateVolume,
    ]);
}
