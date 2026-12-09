import type { ProviderLocalViewHost } from '@kawaikara/site-api';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { VIDEO_FILE_EXTENSIONS } from './VideoLibrary';
import type { VideoOpenRequest } from '../Shared/Contracts';
import { getVideoMessages } from '../Shared/Messages';

/** Source selection and resume policy owned entirely by the Video Provider. */
export class VideoSources {
    /** Receives only local-view and native-dialog capabilities scoped to Video. */
    constructor(
        /** Owner-scoped presentation and file facilities. */ private readonly host: ProviderLocalViewHost,
        /** Effective locale for the native picker. */ private readonly locale: () => string,
    ) {}
    /** The current video open request value. */
    currentVideoOpenRequest: VideoOpenRequest | null = null;

    /** The pending video open request value. */
    pendingVideoOpenRequest?: VideoOpenRequest;

    /** The last local video open request value. */
    lastLocalVideoOpenRequest?: Extract<
        VideoOpenRequest,
        {
            /** The kind value. */
            readonly kind: 'local';
        }
    >;

    /** Performs the queue dropped video files operation. */
    async queueDroppedVideoFiles(value: unknown): Promise<boolean> {
        if (!Array.isArray(value)) {
            return false;
        }
        for (const candidate of value) {
            if (typeof candidate !== 'string' || !path.isAbsolute(candidate)) {
                continue;
            }
            const filePath = path.resolve(candidate);
            if (
                !VIDEO_FILE_EXTENSIONS.has(path.extname(filePath).toLowerCase())
            ) {
                continue;
            }
            try {
                if (!(await fs.stat(filePath)).isFile()) {
                    continue;
                }
            } catch {
                continue;
            }
            const request: Extract<
                VideoOpenRequest,
                { readonly kind: 'local' }
            > = {
                kind: 'local',
                displayName: path.basename(filePath),
                directory: path.dirname(filePath),
                path: filePath,
                url: pathToFileURL(filePath).href,
            };
            this.pendingVideoOpenRequest = request;
            this.lastLocalVideoOpenRequest = request;
            return true;
        }
        return false;
    }

    /** Selects the local video. */
    async selectLocalVideo(): Promise<VideoOpenRequest | null> {
        const labels = getVideoMessages(this.locale()).videoBrowser;
        const paths = await this.host.selectFiles({
            title: labels.selectFile,
            filters: [
                {
                    name: labels.supportedFiles,
                    extensions: Array.from(VIDEO_FILE_EXTENSIONS, (extension) =>
                        extension.slice(1),
                    ),
                },
                { name: '*', extensions: ['*'] },
            ],
        });
        if (paths.length === 0) return null;

        const filePath = path.resolve(paths[0]);
        try {
            if (!(await fs.stat(filePath)).isFile()) return null;
        } catch {
            return null;
        }
        const request: VideoOpenRequest = {
            kind: 'local',
            displayName: path.basename(filePath),
            directory: path.dirname(filePath),
            path: filePath,
            url: pathToFileURL(filePath).href,
        };
        this.currentVideoOpenRequest = request;
        this.lastLocalVideoOpenRequest = request;
        return request;
    }

    /** Returns the current video open request. */
    getCurrentVideoOpenRequest(): VideoOpenRequest | null {
        return this.currentVideoOpenRequest;
    }

    /** Performs the activate video open request operation. */
    activateVideoOpenRequest(
        webContentsId: number,
        request: Extract<
            VideoOpenRequest,
            {
                /** The kind value. */
                readonly kind: 'local';
            }
        >,
    ): boolean {
        const video = this.host.activeViewId();
        if (!video || video !== webContentsId) return false;
        this.currentVideoOpenRequest = request;
        this.lastLocalVideoOpenRequest = request;
        return true;
    }

    /** Performs the queue video open request operation. */
    queueVideoOpenRequest(request: VideoOpenRequest): void {
        this.pendingVideoOpenRequest = request;
        if (request.kind === 'local') this.lastLocalVideoOpenRequest = request;
    }

    /** Delivers a queued request to an already active Video view. */
    presentQueuedVideoOpenRequest(): boolean {
        const request = this.pendingVideoOpenRequest;
        if (!request) return false;
        const video = this.host.activeViewId();
        if (!video) return false;
        this.pendingVideoOpenRequest = undefined;
        this.currentVideoOpenRequest = request;
        this.host.emit('visibilityChanged', true);
        this.host.emit('openRequestChanged', request);
        return true;
    }

    /** Consumes explicit requests on presentation while preserving an existing player's position. */
    presented(existing: boolean): void {
        const request =
            this.pendingVideoOpenRequest ??
            (!existing ? this.lastLocalVideoOpenRequest : undefined);
        this.pendingVideoOpenRequest = undefined;
        if (request) this.currentVideoOpenRequest = request;
        else if (!existing) this.currentVideoOpenRequest = null;
        if (existing && request) this.host.emit('openRequestChanged', request);
    }
}
