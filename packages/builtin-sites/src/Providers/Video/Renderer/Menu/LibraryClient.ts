import type { ProviderViewClient } from '@kawaikara/site-api';
import type { VideoLibraryApi } from '../../Shared/Contracts';

/** Built-in menu facade over the same scoped Provider operations as its local document. */
export function createVideoLibraryClient(
    client: Pick<ProviderViewClient, 'request'>,
): VideoLibraryApi {
    return {
        getSnapshot: () => client.request('librarySnapshot'),
        listDirectory: (path) => client.request('listDirectory', path),
        openPath: (path) => client.request('openPath', path),
        searchDirectory: (directory, query) =>
            client.request('searchDirectory', directory, query),
        setFolderPinned: (path, pinned) =>
            client.request('pinFolder', path, pinned),
        removeFolder: (path) => client.request('removeFolder', path),
        openItem: (path) => client.request('openLibraryItem', path),
        getThumbnail: (path) => client.request('thumbnail', path),
    };
}
