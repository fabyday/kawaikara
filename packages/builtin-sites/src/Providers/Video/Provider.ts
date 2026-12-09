import { createVideoRuntime } from './Runtime/Factory';
import { VIDEO_SHORTCUTS } from './Shared/VideoControls';
import { VIDEO_SETTINGS } from './Settings';
import {
    AbstractProvider,
    provider,
    type SiteContext,
} from '@kawaikara/site-api';
/** Implements the video site provider. */
@provider({
    settings: VIDEO_SETTINGS,
    shortcut: { actions: VIDEO_SHORTCUTS },
    menu: {
        category: 'Video',
        panels: [
            {
                id: 'library',
                content: { kind: 'document', url: 'Panels/Library/index.html' },
            },
        ],
    },
})
export class VideoProvider extends AbstractProvider {
    /** Installs this Provider's domain services through the shared Site API lifecycle. */
    static readonly createRuntime = createVideoRuntime;

    /** Receives the same scoped capabilities as any other Provider. */
    constructor(context: SiteContext) {
        super(context);
    }

    /** Claims playback explicitly, as remote media Providers do. */
    getSpaceKeyAction(): string {
        return 'video.toggle-playback';
    }
    /** Delivers semantic actions to the retained document through the scoped host API. */
    async onAction(action: string): Promise<boolean> {
        if (action !== 'video.toggle-playback') return false;
        this.context.viewer.postMessage('playbackToggleRequested');
        return true;
    }
    /** HTML and React assets shipped in this Provider directory. */
    protected readonly url = 'Renderer/index.html';

    /** Opens the Provider-owned HTML through the host's scoped document loader. */
    async load(): Promise<void> {
        await this.context.viewer.loadURL(this.url);
    }
}
