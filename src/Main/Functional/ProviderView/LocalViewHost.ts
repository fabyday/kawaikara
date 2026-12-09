import { dialog } from 'electron';
import type { ProviderLocalViewHost } from '@kawaikara/site-api';
import type { ViewerRuntime } from '../Viewer/ViewerRuntime';

/**
 * Creates a local-document facade scoped to an installed Provider's identity.
 * @param providerId - Owner assigned by application composition, not a renderer payload.
 * @param runtime - Native surface owner; never passed to Provider code.
 * @returns Narrow message, presentation, native lifecycle and file-dialog operations.
 */
export function createProviderLocalViewHost(
    providerId: string,
    runtime: ViewerRuntime,
): ProviderLocalViewHost {
    const local = runtime.localView;
    /** Checks retained ownership before a module can address the surface. */
    const owns = (): boolean => local.localProviderId === providerId;
    return {
        activeViewId: () => local.activeViewId(providerId),
        emit: (name, ...args) => local.emit(providerId, name, ...args),
        capabilities: () => (owns() ? local.getNativeCapabilities() : {}),
        recover: (id) =>
            owns() ? local.recoverNativeRenderer(id) : Promise.resolve(false),
        ready: (id) => {
            if (owns()) local.notifyNativeRendererReady(id);
        },
        present: (id, state) =>
            owns() && local.setLocalDocumentPresentation(id, state),
        selectFiles: async (options) => {
            if (!owns()) throw new Error('Local Provider is not active.');
            const result = await dialog.showOpenDialog(
                runtime.windows.requireViewerWindow(),
                {
                    title: options.title,
                    properties: ['openFile'],
                    filters: options.filters.map((filter) => ({
                        name: filter.name,
                        extensions: [...filter.extensions],
                    })),
                },
            );
            return !owns() || result.canceled ? [] : result.filePaths;
        },
    };
}
