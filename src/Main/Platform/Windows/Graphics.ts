import { app } from 'electron';
/** Apply capture-compatible native video overlay settings. */
export function configureCaptureCompatibleGraphics(): void {
    app.commandLine.appendSwitch(
        'disable_direct_composition_video_overlays',
        '1',
    );
}
