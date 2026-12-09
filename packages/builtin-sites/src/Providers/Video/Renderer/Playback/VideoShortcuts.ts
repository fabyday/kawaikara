import {
    type MpvVideoElement,
    type MpvVideoState,
} from 'electron-mpv-video/renderer';
import { type VideoShortcutId } from '../../Shared/VideoControls';
import { PlaybackBackend } from '../Types';
import { DEFAULT_FRAME_RATE } from './PlayerDefaults';
import { clampVideoTime } from './SeekRange';

/** Runs the video shortcut. */
export async function runVideoShortcut(
    player: MpvVideoElement | null,
    fallbackVideo: HTMLVideoElement | null,
    backend: PlaybackBackend,
    state: MpvVideoState,
    shortcutId: VideoShortcutId,
    seekSeconds: number,
    seekTo: (seconds: number) => void,
): Promise<void> {
    if (backend === 'detecting') return;
    const direction =
        shortcutId === 'video.frame-backward' ||
        shortcutId === 'video.seek-backward'
            ? -1
            : 1;
    const frameStep =
        shortcutId === 'video.frame-backward' ||
        shortcutId === 'video.frame-forward';
    if (frameStep) {
        const fps =
            state.fps > 1 && state.fps < 240 ? state.fps : DEFAULT_FRAME_RATE;
        const distance = 1 / fps + 0.000_1;
        const target = clampVideoTime(
            state.time + direction * distance,
            state.duration,
        );
        if (backend === 'chromium') {
            if (!fallbackVideo) return;
            fallbackVideo.pause();
        } else {
            if (!player) return;
            await player.pause();
        }
        seekTo(target);
        return;
    }
    const target = clampVideoTime(
        state.time + direction * seekSeconds,
        state.duration,
    );
    seekTo(target);
}
