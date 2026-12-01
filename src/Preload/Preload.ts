import { contextBridge, ipcRenderer } from 'electron';
import {
    IPC_CHANNELS,
    type ApplicationLinkId,
    type ApplicationInfo,
    type ApplicationDataActionResult,
    type ApplicationLogDocument,
    type ApplicationLogDeleteResult,
    type ApplicationLogExportResult,
    type ApplicationLogFileReference,
    type ApplicationLogFileSummary,
    type ApplicationLogGroupSummary,
    type ApplicationLogImportResult,
    type ApplicationLogImportSelection,
    type ApplicationLogRepository,
    type ApplicationUpdateCheckResult,
    type ApplicationUpdatePanelState,
    type AppLocale,
    type AppTheme,
    type BundleInfo,
    type BundleInstallResult,
    type BundleRemoveResult,
    type BundleUpdateResult,
    type DeveloperYouTubeStatus,
    type DevelopmentBundleAttachResult,
    type DevelopmentState,
    type DevToolsMode,
    type DisplayInfo,
    type KawaikaraRendererApi,
    type OverlayView,
    type PictureInPictureResult,
    type PreferencePatch,
    type PreferenceState,
    type PreferenceUpdateOptions,
    type BundleRuntimeInfo,
    type SiteMenuItem,
    type RendererMessages,
    type VideoDirectoryEntry,
    type VideoDirectoryListing,
    type VideoLibrarySnapshot,
    type VideoPathOpenResult,
} from '../Common/IPC';
import { installDragDropTarget } from './DragDrop';
import { installEditableFocusReporter } from './EditableFocus';

installDragDropTarget();
installEditableFocusReporter();

/** Stores the API value. */
const api: KawaikaraRendererApi = {
    /** Public app lookup and actions from the trusted application frame. */
    appDistribution: {
        /** Previews a manifest without installing or registering its app. */
        preview: (url, expectedId) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.appDistribution,
                'preview',
                url,
                expectedId,
            ),
        /** Performs an explicit action against a Main-owned preview. */
        act: (token, action) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.appDistribution,
                action,
                token,
            ),
    },
    /** Fixed presentation API; no arbitrary window options cross the bridge. */
    logViewer: {
        /** Passes a fixed command to the owning Main manager. */
        command: (command) =>
            ipcRenderer.invoke(IPC_CHANNELS.logViewer.command, command),
        /** Subscribes with an explicit cleanup for renderer teardown. */
        onStateChanged: (handler) => {
            /** Omits Electron's event from the context bridge callback. */
            const listener = (
                _event: Electron.IpcRendererEvent,
                state: Parameters<typeof handler>[0],
            ) => handler(state);
            ipcRenderer.on(IPC_CHANNELS.logViewer.stateChanged, listener);
            return () => {
                ipcRenderer.removeListener(
                    IPC_CHANNELS.logViewer.stateChanged,
                    listener,
                );
            };
        },
        /** Receives native close requests using the existing dialog close policy. */
        onRequestClose: (handler) => {
            /** Omits Electron's event from the context bridge callback. */
            const listener = () => handler();
            ipcRenderer.on(IPC_CHANNELS.logViewer.requestClose, listener);
            return () => {
                ipcRenderer.removeListener(
                    IPC_CHANNELS.logViewer.requestClose,
                    listener,
                );
            };
        },
    },
    /** Routes social actions to the shared Main manager. */
    social: {
        /** Opens only registered project/community links. */
        openLink: (id: ApplicationLinkId) =>
            ipcRenderer.invoke(IPC_CHANNELS.social.openLink, id),
        /** Returns cached developer live status. */
        getDeveloperYouTubeStatus: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.social.developerYouTubeStatus,
            ) as Promise<DeveloperYouTubeStatus>,
    },
    /** The application value. */
    application: {
        /** Settings-only connection management; no browser credentials reach Renderer. */
        externalApps: (operation, id, grants) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.externalApps,
                operation,
                id,
                grants,
            ),
        /** Browser bridge connection management, separate from native app grants. */
        webExtensionConnection: (operation, requestId) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.webExtensionConnection,
                operation,
                requestId,
            ),
        /** Opens the Windows default app picker through Main's fixed channel policy. */
        openDefaultVideoAppSettings: (locale: AppLocale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.openDefaultVideoAppSettings,
                locale,
            ),
        /** The get info value. */
        getInfo: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.info,
            ) as Promise<ApplicationInfo>,
        /** The get messages value. */
        getMessages: (locale?: AppLocale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.messages,
                locale,
            ) as Promise<RendererMessages>,
        /** The list displays value. */
        listDisplays: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.listDisplays,
            ) as Promise<DisplayInfo[]>,
        /** The open dev tools value. */
        openDevTools: (mode: DevToolsMode) =>
            ipcRenderer.invoke(IPC_CHANNELS.application.openDevTools, mode),
        /** The open log directory value. */
        openLogDirectory: () =>
            ipcRenderer.invoke(IPC_CHANNELS.application.openLogDirectory),
        /** The open log repository directory value. */
        openLogRepositoryDirectory: (
            repository: ApplicationLogRepository,
            groupId?: string,
        ) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.openLogRepositoryDirectory,
                repository,
                groupId,
            ),
        /** The list log groups value. */
        listLogGroups: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.listLogGroups,
            ) as Promise<ApplicationLogGroupSummary[]>,
        /** The list log files value. */
        listLogFiles: (
            repository: ApplicationLogRepository,
            groupId?: string,
        ) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.listLogFiles,
                repository,
                groupId,
            ) as Promise<ApplicationLogFileSummary[]>,
        /** The read log file value. */
        readLogFile: (
            repository: ApplicationLogRepository,
            fileName: string,
            groupId?: string,
        ) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.readLogFile,
                repository,
                fileName,
                groupId,
            ) as Promise<ApplicationLogDocument>,
        /** The export log files value. */
        exportLogFiles: (files: readonly ApplicationLogFileReference[]) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.exportLogFiles,
                files,
            ) as Promise<ApplicationLogExportResult>,
        /** The delete log files value. */
        deleteLogFiles: (files: readonly ApplicationLogFileReference[]) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.deleteLogFiles,
                files,
            ) as Promise<ApplicationLogDeleteResult>,
        /** The select log import files value. */
        selectLogImportFiles: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.selectLogImportFiles,
            ) as Promise<ApplicationLogImportSelection>,
        /** The import log files value. */
        importLogFiles: (token: string, alias: string) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.importLogFiles,
                token,
                alias,
            ) as Promise<ApplicationLogImportResult>,
        /** The cancel log import value. */
        cancelLogImport: (token: string) =>
            ipcRenderer.invoke(IPC_CHANNELS.application.cancelLogImport, token),
        /** The check for updates value. */
        checkForUpdates: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.checkForUpdates,
            ) as Promise<ApplicationUpdateCheckResult>,
        /** The get update state value. */
        getUpdateState: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.getUpdateState,
            ) as Promise<ApplicationUpdatePanelState | undefined>,
        /** The download update value. */
        downloadUpdate: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.downloadUpdate,
            ) as Promise<ApplicationUpdatePanelState>,
        /** The install update value. */
        installUpdate: () =>
            ipcRenderer.invoke(IPC_CHANNELS.application.installUpdate),
        /** The copy text value. */
        copyText: (value) =>
            ipcRenderer.invoke(IPC_CHANNELS.application.copyText, value),
        /** The on update state changed value. */
        onUpdateStateChanged: (handler) => {
            /** Performs the listener operation. */
            const listener = (
                _event: Electron.IpcRendererEvent,
                state: unknown,
            ) => handler(state as ApplicationUpdatePanelState);
            ipcRenderer.on(
                IPC_CHANNELS.application.updateStateChanged,
                listener,
            );
            return () =>
                ipcRenderer.off(
                    IPC_CHANNELS.application.updateStateChanged,
                    listener,
                );
        },
        /** Whether the full screen option is enabled. */
        isFullScreen: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.isFullScreen,
            ) as Promise<boolean>,
        /** The exit full screen value. */
        exitFullScreen: () =>
            ipcRenderer.invoke(IPC_CHANNELS.application.exitFullScreen),
    },
    /** The bundles value. */
    bundles: {
        /** The runtime value. */
        runtime: () =>
            ipcRenderer.invoke(IPC_CHANNELS.bundles.runtime) as Promise<
                BundleRuntimeInfo[]
            >,
        /** The list value. */
        list: () =>
            ipcRenderer.invoke(IPC_CHANNELS.bundles.list) as Promise<
                BundleInfo[]
            >,
        /** The install value. */
        install: (locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.bundles.install,
                locale,
            ) as Promise<BundleInstallResult>,
        /** The update value. */
        update: (id, locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.bundles.update,
                id,
                locale,
            ) as Promise<BundleUpdateResult>,
        /** The remove value. */
        remove: (id, locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.bundles.remove,
                id,
                locale,
            ) as Promise<BundleRemoveResult>,
    },
    /** The development value. */
    development: {
        /** The get state value. */
        getState: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.development.state,
            ) as Promise<DevelopmentState>,
        /** The attach value. */
        attach: (locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.development.attach,
                locale,
            ) as Promise<DevelopmentBundleAttachResult>,
        /** The rebuild value. */
        rebuild: (projectId) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.development.rebuild,
                projectId,
            ) as Promise<DevelopmentState>,
        /** The set hot reload value. */
        setHotReload: (projectId, enabled) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.development.setHotReload,
                projectId,
                enabled,
            ) as Promise<DevelopmentState>,
        /** The detach value. */
        detach: (projectId) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.development.detach,
                projectId,
            ) as Promise<DevelopmentState>,
        /** The get vs code configuration value. */
        getVsCodeConfiguration: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.development.vscodeConfiguration,
            ) as Promise<string>,
        /** The on state changed value. */
        onStateChanged: (handler) => {
            /** Performs the listener operation. */
            const listener = (
                _event: Electron.IpcRendererEvent,
                state: unknown,
            ) => handler(state as DevelopmentState);
            ipcRenderer.on(IPC_CHANNELS.development.stateChanged, listener);
            return () =>
                ipcRenderer.off(
                    IPC_CHANNELS.development.stateChanged,
                    listener,
                );
        },
    },
    /** The sites value. */
    sites: {
        /** The list value. */
        list: () =>
            ipcRenderer.invoke(IPC_CHANNELS.sites.list) as Promise<
                SiteMenuItem[]
            >,
        /** The current address value. */
        currentAddress: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.sites.currentAddress,
            ) as Promise<string>,
        /** The navigation state value. */
        navigationState: () =>
            ipcRenderer.invoke(IPC_CHANNELS.sites.navigationState),
        /** The go back value. */
        goBack: () =>
            ipcRenderer.invoke(IPC_CHANNELS.sites.goBack) as Promise<boolean>,
        /** The go forward value. */
        goForward: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.sites.goForward,
            ) as Promise<boolean>,
        /** The open value. */
        open: (id) => ipcRenderer.invoke(IPC_CHANNELS.sites.open, id),
        /** The open address value. */
        openAddress: (value) =>
            ipcRenderer.invoke(IPC_CHANNELS.sites.openAddress, value),
    },
    /** The video library value. */
    videoLibrary: {
        /** The get snapshot value. */
        getSnapshot: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.video.librarySnapshot,
            ) as Promise<VideoLibrarySnapshot>,
        /** The list directory value. */
        listDirectory: (directory) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.video.listDirectory,
                directory,
            ) as Promise<VideoDirectoryListing>,
        /** The open path value. */
        openPath: (targetPath) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.video.openPath,
                targetPath,
            ) as Promise<VideoPathOpenResult>,
        /** The search directory value. */
        searchDirectory: (directory, query) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.video.searchDirectory,
                directory,
                query,
            ) as Promise<VideoDirectoryEntry[]>,
        /** The set folder pinned value. */
        setFolderPinned: (directory, pinned) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.video.pinFolder,
                directory,
                pinned,
            ) as Promise<VideoLibrarySnapshot>,
        /** The remove folder value. */
        removeFolder: (directory) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.video.removeFolder,
                directory,
            ) as Promise<VideoLibrarySnapshot>,
        /** The open item value. */
        openItem: (targetPath) =>
            ipcRenderer.invoke(IPC_CHANNELS.video.openLibraryItem, targetPath),
        /** The get thumbnail value. */
        getThumbnail: (targetPath) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.video.thumbnail,
                targetPath,
            ) as Promise<string | undefined>,
    },
    /** Provider-owned action dispatch from the trusted setup overlay. */
    providerActions: {
        /** Keeps the original Provider identity on retries. */
        request: (url, providerId) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.providerActions.request,
                url,
                providerId,
            ),
    },
    /** Presentation events from Main and overlay dismissal. */
    overlay: {
        /** The close value. */
        close: (expectedView) =>
            ipcRenderer.invoke(IPC_CHANNELS.overlay.close, expectedView),
        /** The set view value. */
        setView: (view: OverlayView) =>
            ipcRenderer.invoke(IPC_CHANNELS.overlay.setView, view),
        /** The on show menu value. */
        onShowMenu: (handler) => {
            /** Performs the listener operation. */
            const listener = () => handler();
            ipcRenderer.on(IPC_CHANNELS.overlay.showMenu, listener);
            return () =>
                ipcRenderer.off(IPC_CHANNELS.overlay.showMenu, listener);
        },
        /** The on show preferences value. */
        onShowPreferences: (handler) => {
            /** Performs the listener operation. */
            const listener = () => handler();
            ipcRenderer.on(IPC_CHANNELS.overlay.showPreferences, listener);
            return () =>
                ipcRenderer.off(IPC_CHANNELS.overlay.showPreferences, listener);
        },
        /** The on show update value. */
        onShowUpdate: (handler) => {
            /** Performs the listener operation. */
            const listener = (
                _event: Electron.IpcRendererEvent,
                state: unknown,
            ) => handler(state as ApplicationUpdatePanelState);
            ipcRenderer.on(IPC_CHANNELS.overlay.showUpdate, listener);
            return () =>
                ipcRenderer.off(IPC_CHANNELS.overlay.showUpdate, listener);
        },
        /** Delivers only Main-authored external-app setup requests. */
        onShowExternalAppApproval: (handler) => {
            /** Does not expose Electron event objects to Renderer callbacks. */
            const listener = () => handler();
            ipcRenderer.on(
                IPC_CHANNELS.overlay.showExternalAppApproval,
                listener,
            );
            return () =>
                ipcRenderer.off(
                    IPC_CHANNELS.overlay.showExternalAppApproval,
                    listener,
                );
        },
        /** Delivers Main-owned setup requests. */
        onShowExternalApp: (handler) => {
            /** Forwards a Main setup event; removed on unsubscribe. */
            const listener = (
                _event: Electron.IpcRendererEvent,
                request: import('../Common/ExternalAppResources').ExternalAppSetupRequest,
            ) => handler(request);
            ipcRenderer.on(IPC_CHANNELS.overlay.showExternalApp, listener);
            return () =>
                ipcRenderer.off(IPC_CHANNELS.overlay.showExternalApp, listener);
        },
        /** The on request close value. */
        onRequestClose: (handler) => {
            /** Performs the listener operation. */
            const listener = (
                _event: Electron.IpcRendererEvent,
                reason: unknown,
            ) => handler(reason === 'toggle' ? 'toggle' : 'back');
            ipcRenderer.on(IPC_CHANNELS.overlay.requestClose, listener);
            return () =>
                ipcRenderer.off(IPC_CHANNELS.overlay.requestClose, listener);
        },
        /** The on hidden value. */
        onHidden: (handler) => {
            /** Performs the listener operation. */
            const listener = () => handler();
            ipcRenderer.on(IPC_CHANNELS.overlay.hidden, listener);
            return () => ipcRenderer.off(IPC_CHANNELS.overlay.hidden, listener);
        },
    },
    /** The media value. */
    media: {
        /** The toggle picture in picture value. */
        togglePictureInPicture: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.media.togglePictureInPicture,
            ) as Promise<PictureInPictureResult>,
        /** The toggle game picture in picture value. */
        toggleGamePictureInPicture: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.media.toggleGamePictureInPicture,
            ) as Promise<PictureInPictureResult>,
        /** The on picture in picture changed value. */
        onPictureInPictureChanged: (
            handler: (result: PictureInPictureResult) => void,
        ) => {
            /** Performs the listener operation. */
            const listener = (
                _event: Electron.IpcRendererEvent,
                result: unknown,
            ) => {
                handler(result as PictureInPictureResult);
            };
            ipcRenderer.on(
                IPC_CHANNELS.media.pictureInPictureChanged,
                listener,
            );
            return () =>
                ipcRenderer.off(
                    IPC_CHANNELS.media.pictureInPictureChanged,
                    listener,
                );
        },
    },
    /** The preferences value. */
    preferences: {
        /** The get value. */
        get: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.preferences.get,
            ) as Promise<PreferenceState>,
        /** The preview theme value. */
        previewTheme: (theme: AppTheme) =>
            ipcRenderer.invoke(IPC_CHANNELS.preferences.previewTheme, theme),
        /** The update value. */
        update: (patch: PreferencePatch, options?: PreferenceUpdateOptions) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.preferences.update,
                patch,
                options,
            ) as Promise<PreferenceState>,
    },
    /** The data value. */
    data: {
        /** Opens the app data directory picker. */
        selectLocation: (locale: AppLocale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.data.selectLocation,
                locale,
            ) as Promise<string | undefined>,
        /** Changes only the next-launch profile root after Main confirms. */
        changeLocation: (directory: string, locale: AppLocale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.data.changeLocation,
                directory,
                locale,
            ) as Promise<ApplicationDataActionResult>,
        /** The clear browser profile value. */
        clearBrowserProfile: (profileId, locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.data.clearBrowserProfile,
                profileId,
                locale,
            ) as Promise<ApplicationDataActionResult>,
        /** The clear isolated site value. */
        clearIsolatedSite: (siteId, locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.data.clearIsolatedSite,
                siteId,
                locale,
            ) as Promise<ApplicationDataActionResult>,
        /** The clear all browser profiles value. */
        clearAllBrowserProfiles: (locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.data.clearAllBrowserProfiles,
                locale,
            ) as Promise<ApplicationDataActionResult>,
        /** The clear application cache value. */
        clearApplicationCache: (locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.data.clearApplicationCache,
                locale,
            ) as Promise<ApplicationDataActionResult>,
        /** The reset application value. */
        resetApplication: (locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.data.resetApplication,
                locale,
            ) as Promise<ApplicationDataActionResult>,
    },
};

contextBridge.exposeInMainWorld('kawaikara', Object.freeze(api));
