import { ShortcutKey } from '@kawaikara/site-api';
import { getVideoMessages } from '../../Shared/Messages';
import type { ProviderViewClient } from '@kawaikara/site-api';
import { createVideoLibraryClient } from './LibraryClient';
import { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';
import type { VideoLibraryMessages } from '../../Shared/Environment';
import type {
    VideoLibraryFolder,
    VideoLibrarySnapshot,
} from '../../Shared/Contracts';
import { VideoThumbnail } from '../Components/VideoThumbnail';

/** Describes the video library menu panel props contract. */
interface VideoLibraryMenuPanelProps {
    /** Client scoped to this Provider by the host. */
    readonly client: Pick<ProviderViewClient, 'request'>;
    /** The labels value. */
    readonly labels: VideoLibraryMessages;
    /** The refresh key value. */
    readonly refreshKey: number;
    /** Callback used to handle on error. */
    readonly onError: (message: string) => void;
}

/** Describes the folder context menu contract. */
interface FolderContextMenu {
    /** The folder value. */
    readonly folder: VideoLibraryFolder;
    /** The x value. */
    readonly x: number;
    /** The y value. */
    readonly y: number;
}

/** Performs the video library menu panel operation. */
function VideoLibraryPanelContent({
    labels,
    client,
    refreshKey,
    onError,
}: VideoLibraryMenuPanelProps) {
    const videoLibraryClient = useMemo(
        () => createVideoLibraryClient(client),
        [client],
    );
    const [snapshot, setSnapshot] = useState<VideoLibrarySnapshot>();
    const [loading, setLoading] = useState(true);
    const [contextMenu, setContextMenu] = useState<FolderContextMenu>();
    const [openingPath, setOpeningPath] = useState<string>();
    const reduceMotion = useReducedMotion();

    useEffect(() => {
        let active = true;
        setLoading(true);
        void videoLibraryClient
            .getSnapshot()
            .then((next) => {
                if (active) setSnapshot(next);
            })
            .catch((reason: unknown) => {
                if (active) onError(getErrorMessage(reason));
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [onError, refreshKey]);

    useEffect(() => {
        if (!contextMenu) return;
        /** Closes the operation. */
        const close = () => setContextMenu(undefined);
        /** Handles the key down. */
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === ShortcutKey.Escape) close();
        };
        window.addEventListener('pointerdown', close);
        window.addEventListener('blur', close);
        window.addEventListener('keydown', handleKeyDown, true);
        return () => {
            window.removeEventListener('pointerdown', close);
            window.removeEventListener('blur', close);
            window.removeEventListener('keydown', handleKeyDown, true);
        };
    }, [contextMenu]);

    /** Opens the item. */
    const openItem = async (path: string) => {
        if (openingPath) return;
        setContextMenu(undefined);
        setOpeningPath(path);
        if (!reduceMotion) {
            await new Promise((resolve) => window.setTimeout(resolve, 170));
        }
        void videoLibraryClient.openItem(path).catch((reason: unknown) => {
            setOpeningPath(undefined);
            onError(getErrorMessage(reason));
        });
    };

    /** Updates the folder. */
    const updateFolder = async (
        folder: VideoLibraryFolder,
        action: 'pin' | 'remove',
    ) => {
        setContextMenu(undefined);
        try {
            const next =
                action === 'pin'
                    ? await videoLibraryClient.setFolderPinned(
                          folder.path,
                          !folder.pinned,
                      )
                    : await videoLibraryClient.removeFolder(folder.path);
            setSnapshot(next);
        } catch (reason) {
            onError(getErrorMessage(reason));
        }
    };

    const folders = [...(snapshot?.recentFolders ?? [])].sort(
        (left, right) => Number(right.pinned) - Number(left.pinned),
    );

    return (
        <>
            <motion.aside
                animate={{
                    opacity: openingPath ? 0 : 1,
                    x: openingPath ? 18 : 0,
                }}
                className="video-library-menu-panel"
                aria-label={labels.title}
                transition={{
                    duration: reduceMotion ? 0 : 0.17,
                    ease: 'easeOut',
                }}>
                <header className="video-library-menu-header">
                    <div>
                        <span>{labels.eyebrow}</span>
                        <h2>{labels.title}</h2>
                        <p>{labels.description}</p>
                    </div>
                    {loading ? (
                        <div className="video-library-menu-loading" />
                    ) : null}
                </header>

                <div className="video-library-menu-content">
                    <RecentFolderSection
                        labels={labels}
                        folders={folders}
                        openingPath={openingPath}
                        openItem={openItem}
                        setContextMenu={setContextMenu}
                    />

                    <RecentVideoSection
                        loadThumbnail={videoLibraryClient.getThumbnail}
                        labels={labels}
                        snapshot={snapshot}
                        openingPath={openingPath}
                        openItem={openItem}
                    />
                </div>
            </motion.aside>

            {contextMenu
                ? createPortal(
                      <div
                          className="kawai-theme-dark video-folder-context-menu"
                          role="menu"
                          style={{ left: contextMenu.x, top: contextMenu.y }}
                          onPointerDown={(event) => event.stopPropagation()}>
                          <button
                              role="menuitem"
                              type="button"
                              onClick={() =>
                                  void updateFolder(contextMenu.folder, 'pin')
                              }>
                              {contextMenu.folder.pinned
                                  ? labels.unpin
                                  : labels.pin}
                          </button>
                          <button
                              className="is-danger"
                              role="menuitem"
                              type="button"
                              onClick={() =>
                                  void updateFolder(
                                      contextMenu.folder,
                                      'remove',
                                  )
                              }>
                              {labels.remove}
                          </button>
                      </div>,
                      document.body,
                  )
                : null}
        </>
    );
}

function EmptyState({
    title,
    description,
}: {
    /** The title value. */
    readonly title: string;
    /** The description value. */
    readonly description: string;
}) {
    return (
        <div className="video-library-menu-empty">
            <strong>{title}</strong>
            <p>{description}</p>
        </div>
    );
}

/** Formats the stored date. */
function formatStoredDate(value: string): string {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    return date.toISOString().slice(0, 10);
}

/** Returns the error message. */
function getErrorMessage(reason: unknown): string {
    return reason instanceof Error ? reason.message : String(reason ?? '');
}

/** A recent folder with pin state and context-menu handling. */
function RecentFolderCard({
    labels,
    folder,
    openingPath,
    openItem,
    setContextMenu,
}: Pick<VideoLibraryMenuPanelProps, 'labels'> & {
    /** folder supplied by the owning composition. */
    readonly folder: VideoLibraryFolder;
    /** openingPath supplied by the owning composition. */
    readonly openingPath: string | undefined;
    /** openItem supplied by the owning composition. */
    readonly openItem: (path: string) => Promise<void>;
    /** setContextMenu supplied by the owning composition. */
    readonly setContextMenu: (menu: FolderContextMenu | undefined) => void;
}) {
    return (
        <button
            className="video-library-folder-card"
            title={folder.path}
            type="button"
            disabled={openingPath !== undefined}
            onClick={() => void openItem(folder.path)}
            onContextMenu={(event) => {
                event.preventDefault();
                event.currentTarget.blur();
                setContextMenu({
                    folder,
                    x: Math.max(
                        8,
                        Math.min(event.clientX, window.innerWidth - 188),
                    ),
                    y: Math.max(
                        8,
                        Math.min(event.clientY, window.innerHeight - 101),
                    ),
                });
            }}>
            <span className="video-library-card-icon" aria-hidden="true">
                ▰
            </span>
            <span className="video-library-card-copy">
                <strong>{folder.name}</strong>
                <small>{folder.path}</small>
            </span>
            {folder.pinned ? (
                <span className="video-library-pin" title={labels.pinned}>
                    ◆
                </span>
            ) : null}
        </button>
    );
}

/** A recent video thumbnail that opens playback directly. */
function RecentVideoCard({
    loadThumbnail,
    video,
    openingPath,
    openItem,
}: {
    /** Host-scoped thumbnail lookup. */
    readonly loadThumbnail: (path: string) => Promise<string | undefined>;
    /** video supplied by the owning composition. */
    readonly video: VideoLibrarySnapshot['recentVideos'][number];
    /** openingPath supplied by the owning composition. */
    readonly openingPath: string | undefined;
    /** openItem supplied by the owning composition. */
    readonly openItem: (path: string) => Promise<void>;
}) {
    return (
        <button
            title={video.path}
            type="button"
            disabled={openingPath !== undefined}
            onClick={() => void openItem(video.path)}>
            <VideoThumbnail
                className="video-library-menu-thumbnail"
                loadThumbnail={loadThumbnail}
                path={video.path}
            />
            <span className="video-library-card-copy">
                <strong>{video.name}</strong>
                <small>{video.directory}</small>
            </span>
            <time>{formatStoredDate(video.lastOpenedAt)}</time>
        </button>
    );
}

/** Composes the recent folder collection and its empty state. */
function RecentFolderSection({
    labels,
    folders,
    openingPath,
    openItem,
    setContextMenu,
}: Pick<VideoLibraryMenuPanelProps, 'labels'> & {
    /** folders supplied by the owning composition. */
    readonly folders: VideoLibraryFolder[];
    /** openingPath supplied by the owning composition. */
    readonly openingPath: string | undefined;
    /** openItem supplied by the owning composition. */
    readonly openItem: (path: string) => Promise<void>;
    /** setContextMenu supplied by the owning composition. */
    readonly setContextMenu: (menu: FolderContextMenu | undefined) => void;
}) {
    return (
        <section>
            <div className="video-library-section-heading">
                <h3>{labels.folders}</h3>
                <span>{folders.length}</span>
            </div>
            {folders.length > 0 ? (
                <div className="video-library-folder-grid">
                    {folders.map((folder) => (
                        <RecentFolderCard
                            key={folder.path}
                            labels={labels}
                            folder={folder}
                            openingPath={openingPath}
                            openItem={openItem}
                            setContextMenu={setContextMenu}
                        />
                    ))}
                </div>
            ) : (
                <EmptyState
                    title={labels.noFolders}
                    description={labels.noFoldersHelp}
                />
            )}
        </section>
    );
}

/** Composes the recent video collection and its empty state. */
function RecentVideoSection({
    loadThumbnail,
    labels,
    snapshot,
    openingPath,
    openItem,
}: Pick<VideoLibraryMenuPanelProps, 'labels'> & {
    /** Host-scoped thumbnail lookup. */ readonly loadThumbnail: (
        path: string,
    ) => Promise<string | undefined>;
    /** snapshot supplied by the owning composition. */
    readonly snapshot: VideoLibrarySnapshot | undefined;
    /** openingPath supplied by the owning composition. */
    readonly openingPath: string | undefined;
    /** openItem supplied by the owning composition. */
    readonly openItem: (path: string) => Promise<void>;
}) {
    return (
        <section>
            <div className="video-library-section-heading">
                <h3>{labels.videos}</h3>
                <span>{snapshot?.recentVideos.length ?? 0}</span>
            </div>
            {snapshot?.recentVideos.length ? (
                <div className="video-library-video-list">
                    {snapshot.recentVideos.map((video) => (
                        <RecentVideoCard
                            loadThumbnail={loadThumbnail}
                            key={video.path}
                            video={video}
                            openingPath={openingPath}
                            openItem={openItem}
                        />
                    ))}
                </div>
            ) : (
                <EmptyState
                    title={labels.noVideos}
                    description={labels.noVideosHelp}
                />
            )}
        </section>
    );
}

/** Selects the Provider-owned catalog before rendering its library panel. */
export function VideoLibraryMenuPanel({
    locale,
    ...props
}: Omit<VideoLibraryMenuPanelProps, 'labels'> & {
    /** Effective host language; message schemas remain private to the Provider. */
    readonly locale: string;
}) {
    return (
        <VideoLibraryPanelContent
            {...props}
            labels={getVideoMessages(locale).videoLibrary}
        />
    );
}
