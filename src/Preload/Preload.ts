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
        getInfo: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.info,
            ) as Promise<ApplicationInfo>,
        getMessages: (locale?: AppLocale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.messages,
                locale,
            ) as Promise<RendererMessages>,
        listDisplays: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.listDisplays,
            ) as Promise<DisplayInfo[]>,
        openDevTools: (mode: DevToolsMode) =>
            ipcRenderer.invoke(IPC_CHANNELS.application.openDevTools, mode),
        openLogDirectory: () =>
            ipcRenderer.invoke(IPC_CHANNELS.application.openLogDirectory),
        openLogRepositoryDirectory: (
            repository: ApplicationLogRepository,
            groupId?: string,
        ) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.openLogRepositoryDirectory,
                repository,
                groupId,
            ),
        listLogGroups: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.listLogGroups,
            ) as Promise<ApplicationLogGroupSummary[]>,
        listLogFiles: (
            repository: ApplicationLogRepository,
            groupId?: string,
        ) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.listLogFiles,
                repository,
                groupId,
            ) as Promise<ApplicationLogFileSummary[]>,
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
        exportLogFiles: (files: readonly ApplicationLogFileReference[]) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.exportLogFiles,
                files,
            ) as Promise<ApplicationLogExportResult>,
        deleteLogFiles: (files: readonly ApplicationLogFileReference[]) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.deleteLogFiles,
                files,
            ) as Promise<ApplicationLogDeleteResult>,
        selectLogImportFiles: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.selectLogImportFiles,
            ) as Promise<ApplicationLogImportSelection>,
        importLogFiles: (token: string, alias: string) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.importLogFiles,
                token,
                alias,
            ) as Promise<ApplicationLogImportResult>,
        cancelLogImport: (token: string) =>
            ipcRenderer.invoke(IPC_CHANNELS.application.cancelLogImport, token),
        checkForUpdates: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.checkForUpdates,
            ) as Promise<ApplicationUpdateCheckResult>,
        getUpdateState: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.getUpdateState,
            ) as Promise<ApplicationUpdatePanelState | undefined>,
        downloadUpdate: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.application.downloadUpdate,
            ) as Promise<ApplicationUpdatePanelState>,
        installUpdate: () =>
            ipcRenderer.invoke(IPC_CHANNELS.application.installUpdate),
        copyText: (value) =>
            ipcRenderer.invoke(IPC_CHANNELS.application.copyText, value),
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
        exitFullScreen: () =>
            ipcRenderer.invoke(IPC_CHANNELS.application.exitFullScreen),
    },
    bundles: {
        runtime: () =>
            ipcRenderer.invoke(IPC_CHANNELS.bundles.runtime) as Promise<
                BundleRuntimeInfo[]
            >,
        list: () =>
            ipcRenderer.invoke(IPC_CHANNELS.bundles.list) as Promise<
                BundleInfo[]
            >,
        install: (locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.bundles.install,
                locale,
            ) as Promise<BundleInstallResult>,
        update: (id, locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.bundles.update,
                id,
                locale,
            ) as Promise<BundleUpdateResult>,
        remove: (id, locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.bundles.remove,
                id,
                locale,
            ) as Promise<BundleRemoveResult>,
    },
    development: {
        getState: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.development.state,
            ) as Promise<DevelopmentState>,
        attach: (locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.development.attach,
                locale,
            ) as Promise<DevelopmentBundleAttachResult>,
        rebuild: (projectId) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.development.rebuild,
                projectId,
            ) as Promise<DevelopmentState>,
        setHotReload: (projectId, enabled) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.development.setHotReload,
                projectId,
                enabled,
            ) as Promise<DevelopmentState>,
        detach: (projectId) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.development.detach,
                projectId,
            ) as Promise<DevelopmentState>,
        getVsCodeConfiguration: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.development.vscodeConfiguration,
            ) as Promise<string>,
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
    sites: {
        list: () =>
            ipcRenderer.invoke(IPC_CHANNELS.sites.list) as Promise<
                SiteMenuItem[]
            >,
        currentAddress: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.sites.currentAddress,
            ) as Promise<string>,
        navigationState: () =>
            ipcRenderer.invoke(IPC_CHANNELS.sites.navigationState),
        goBack: () =>
            ipcRenderer.invoke(IPC_CHANNELS.sites.goBack) as Promise<boolean>,
        goForward: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.sites.goForward,
            ) as Promise<boolean>,
        open: (id) => ipcRenderer.invoke(IPC_CHANNELS.sites.open, id),
        openAddress: (value) =>
            ipcRenderer.invoke(IPC_CHANNELS.sites.openAddress, value),
    },
    videoLibrary: {
        getSnapshot: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.video.librarySnapshot,
            ) as Promise<VideoLibrarySnapshot>,
        listDirectory: (directory) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.video.listDirectory,
                directory,
            ) as Promise<VideoDirectoryListing>,
        openPath: (targetPath) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.video.openPath,
                targetPath,
            ) as Promise<VideoPathOpenResult>,
        searchDirectory: (directory, query) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.video.searchDirectory,
                directory,
                query,
            ) as Promise<VideoDirectoryEntry[]>,
        setFolderPinned: (directory, pinned) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.video.pinFolder,
                directory,
                pinned,
            ) as Promise<VideoLibrarySnapshot>,
        removeFolder: (directory) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.video.removeFolder,
                directory,
            ) as Promise<VideoLibrarySnapshot>,
        openItem: (targetPath) =>
            ipcRenderer.invoke(IPC_CHANNELS.video.openLibraryItem, targetPath),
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
        close: (expectedView) =>
            ipcRenderer.invoke(IPC_CHANNELS.overlay.close, expectedView),
        setView: (view: OverlayView) =>
            ipcRenderer.invoke(IPC_CHANNELS.overlay.setView, view),
        onShowMenu: (handler) => {
            /** Performs the listener operation. */
            const listener = () => handler();
            ipcRenderer.on(IPC_CHANNELS.overlay.showMenu, listener);
            return () =>
                ipcRenderer.off(IPC_CHANNELS.overlay.showMenu, listener);
        },
        onShowPreferences: (handler) => {
            /** Performs the listener operation. */
            const listener = () => handler();
            ipcRenderer.on(IPC_CHANNELS.overlay.showPreferences, listener);
            return () =>
                ipcRenderer.off(IPC_CHANNELS.overlay.showPreferences, listener);
        },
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
        onHidden: (handler) => {
            /** Performs the listener operation. */
            const listener = () => handler();
            ipcRenderer.on(IPC_CHANNELS.overlay.hidden, listener);
            return () => ipcRenderer.off(IPC_CHANNELS.overlay.hidden, listener);
        },
    },
    media: {
        togglePictureInPicture: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.media.togglePictureInPicture,
            ) as Promise<PictureInPictureResult>,
        toggleGamePictureInPicture: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.media.toggleGamePictureInPicture,
            ) as Promise<PictureInPictureResult>,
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
    preferences: {
        get: () =>
            ipcRenderer.invoke(
                IPC_CHANNELS.preferences.get,
            ) as Promise<PreferenceState>,
        previewTheme: (theme: AppTheme) =>
            ipcRenderer.invoke(IPC_CHANNELS.preferences.previewTheme, theme),
        update: (patch: PreferencePatch, options?: PreferenceUpdateOptions) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.preferences.update,
                patch,
                options,
            ) as Promise<PreferenceState>,
    },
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
        clearBrowserProfile: (profileId, locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.data.clearBrowserProfile,
                profileId,
                locale,
            ) as Promise<ApplicationDataActionResult>,
        clearIsolatedSite: (siteId, locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.data.clearIsolatedSite,
                siteId,
                locale,
            ) as Promise<ApplicationDataActionResult>,
        clearAllBrowserProfiles: (locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.data.clearAllBrowserProfiles,
                locale,
            ) as Promise<ApplicationDataActionResult>,
        clearApplicationCache: (locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.data.clearApplicationCache,
                locale,
            ) as Promise<ApplicationDataActionResult>,
        resetApplication: (locale) =>
            ipcRenderer.invoke(
                IPC_CHANNELS.data.resetApplication,
                locale,
            ) as Promise<ApplicationDataActionResult>,
    },
};

contextBridge.exposeInMainWorld('kawaikara', Object.freeze(api));
