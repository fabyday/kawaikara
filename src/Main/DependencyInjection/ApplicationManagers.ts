import { ProviderRuntimes } from '../Functional/ProviderView/ProviderRuntimes';
import { createProviderRuntimeContext } from '../Functional/ProviderView/ProviderRuntimeContext';
import { ExternalAppCallbackServer } from '../Functional/ExternalApps/ExternalAppCallbackServer';
import { useDevelopmentExternalApps } from '../Functional/ExternalApps/ConnectionMode';
import type { DevelopmentConnection } from '../Functional/ExternalApps/DevelopmentConnection';
import { readExternalAppCookies } from '../Functional/ExternalApps/ExternalAppCookies';
import path from 'node:path';
import { app } from 'electron';
import { ExternalAppPermissions } from '../Functional/ExternalApps/ExternalAppPermissions';
import { ExternalAppManager } from '../Manager/ExternalAppManager';
import { createApplicationShortcuts } from '../Functional/Shortcut/ApplicationShortcuts';
import {
    createViewerRuntime,
    type ViewerRuntime,
} from '../Functional/Viewer/ViewerRuntime';
import type { PictureInPictureManagerFactory } from '../Functional/Window/WindowRuntime';
import { ApplicationDataManager } from '../Manager/ApplicationDataManager';
import { BundleDevelopmentManager } from '../Manager/BundleDevelopmentManager';
import { BundleManager } from '../Manager/BundleManager';
import { ExternalBrowserManager } from '../Manager/ExternalBrowserManager';
import { IpcManager } from '../Manager/IPCManager';
import { LoggingManager } from '../Manager/LoggingManager';
import { PreferenceManager } from '../Manager/PreferenceManager';
import { ProviderManager } from '../Manager/ProviderManager';
import type { ShortcutManager } from '../Manager/ShortcutManager';
import { SocialManager } from '../Manager/SocialManager';
import { UnifiedPictureInPictureManager } from '../Manager/UnifiedPictureInPictureManager';
import { UpdateManager } from '../Manager/UpdateManager';
import { createManagerToken, ManagerContainer } from './ManagerContainer';

/** Defines the shared manager tokens constant. */
export const MANAGER_TOKENS = {
    bundles: createManagerToken<BundleManager>('BundleManager'),
    data: createManagerToken<ApplicationDataManager>('ApplicationDataManager'),
    development: createManagerToken<BundleDevelopmentManager>(
        'BundleDevelopmentManager',
    ),
    /** Shared social integrations and View-facing actions. */
    social: createManagerToken<SocialManager>('SocialManager'),
    /** Generic registry; app-specific adapters are wired here, never inside the manager. */
    externalApps: createManagerToken<ExternalAppManager>('ExternalAppManager'),
    /** Running development peers; production never starts this transport. */
    developmentConnection: createManagerToken<DevelopmentConnection>(
        'DevelopmentConnection',
    ),
    externalBrowser: createManagerToken<ExternalBrowserManager>(
        'ExternalBrowserManager',
    ),
    ipc: createManagerToken<IpcManager>('IpcManager'),
    logging: createManagerToken<LoggingManager>('LoggingManager'),
    pictureInPictureFactory: createManagerToken<PictureInPictureManagerFactory>(
        'PictureInPictureManagerFactory',
    ),
    preferences: createManagerToken<PreferenceManager>('PreferenceManager'),
    shortcuts: createManagerToken<ShortcutManager>('ShortcutManager'),
    sites: createManagerToken<ProviderManager>('ProviderManager'),
    updates: createManagerToken<UpdateManager>('UpdateManager'),
    providerRuntimes: createManagerToken<ProviderRuntimes>('ProviderRuntimes'),
    viewerRuntime: createManagerToken<ViewerRuntime>('ViewerRuntime'),
} as const;

/** Describes the application manager options contract. */
export interface ApplicationManagerOptions {
    /** The bundle directory path value. */
    readonly bundleDirectoryPath: string;
    /** The development state file path value. */
    readonly developmentStateFilePath: string;
    /** The logging value. */
    readonly logging: LoggingManager;
    /** The preference file path value. */
    readonly preferenceFilePath: string;
    /** Base directory for owner-scoped Provider data. */
    readonly dataDirectory: string;
}

/** Creates the application manager container. */
export function createApplicationManagerContainer(
    options: ApplicationManagerOptions,
): ManagerContainer {
    const developmentExternalApps =
        __KAWAIKARA_EXTERNAL_APP_TESTING__ &&
        useDevelopmentExternalApps(
            app.isPackaged,
            process.env.KAWAIKARA_EXTERNAL_APP_MODE,
        );
    const managers = new ManagerContainer();

    managers
        .registerValue(MANAGER_TOKENS.logging, options.logging)
        .registerSingleton(
            MANAGER_TOKENS.preferences,
            () => new PreferenceManager(options.preferenceFilePath),
        )
        .registerSingleton(
            MANAGER_TOKENS.providerRuntimes,
            (resolver) =>
                new ProviderRuntimes(
                    (id) =>
                        resolver
                            .resolve(MANAGER_TOKENS.sites)
                            .getRuntimeSource(id),
                    (source, assertLive, assertReady) =>
                        createProviderRuntimeContext(
                            source,
                            {
                                dataDirectory: options.dataDirectory,
                                preferences: resolver.resolve(
                                    MANAGER_TOKENS.preferences,
                                ),
                                sites: resolver.resolve(MANAGER_TOKENS.sites),
                                viewer: resolver.resolve(
                                    MANAGER_TOKENS.viewerRuntime,
                                ),
                            },
                            assertLive,
                            assertReady,
                        ),
                    resolver.resolve(MANAGER_TOKENS.viewerRuntime).viewServices,
                    async (id) => {
                        const viewer = resolver.resolve(
                            MANAGER_TOKENS.viewerRuntime,
                        );
                        if (
                            viewer.localView.localProviderId === id &&
                            viewer.pip.localDocumentPictureInPicture
                        )
                            await viewer.pip.exitPictureInPictureForTransition(
                                false,
                            );
                        await viewer.localView.retireProvider(id);
                    },
                ),
        )
        .registerSingleton(
            MANAGER_TOKENS.externalBrowser,
            () => new ExternalBrowserManager(),
        )
        .registerValue(
            MANAGER_TOKENS.pictureInPictureFactory,
            (...args) => new UnifiedPictureInPictureManager(...args),
        )
        .registerSingleton(MANAGER_TOKENS.viewerRuntime, (resolver) =>
            createViewerRuntime(
                resolver.resolve(MANAGER_TOKENS.externalBrowser),
                resolver.resolve(MANAGER_TOKENS.pictureInPictureFactory),
                resolver.resolve(MANAGER_TOKENS.logging),
            ),
        )
        .registerSingleton(MANAGER_TOKENS.sites, (resolver) => {
            const viewerRuntime = resolver.resolve(
                MANAGER_TOKENS.viewerRuntime,
            );
            const preferences = resolver.resolve(MANAGER_TOKENS.preferences);
            return new ProviderManager(
                (runtime, permissions) =>
                    viewerRuntime.site.createSiteContext(runtime, permissions),
                () => preferences.get(),
                () => viewerRuntime.site.getCurrentSiteAddress(),
                (state) => viewerRuntime.viewer.notifySiteTransition(state),
                resolver.resolve(MANAGER_TOKENS.externalApps),
                readExternalAppCookies,
            );
        })
        .registerSingleton(
            MANAGER_TOKENS.bundles,
            (resolver) =>
                new BundleManager(
                    resolver.resolve(MANAGER_TOKENS.sites),
                    options.bundleDirectoryPath,
                ),
        )
        .registerSingleton(
            MANAGER_TOKENS.development,
            (resolver) =>
                new BundleDevelopmentManager(
                    resolver.resolve(MANAGER_TOKENS.bundles),
                    options.developmentStateFilePath,
                    resolver.resolve(MANAGER_TOKENS.logging),
                ),
        )
        .registerSingleton(
            MANAGER_TOKENS.data,
            (resolver) =>
                new ApplicationDataManager(
                    resolver.resolve(MANAGER_TOKENS.sites),
                ),
        )
        .registerSingleton(MANAGER_TOKENS.shortcuts, (resolver) =>
            createApplicationShortcuts(
                resolver.resolve(MANAGER_TOKENS.sites),
                resolver.resolve(MANAGER_TOKENS.viewerRuntime),
                resolver.resolve(MANAGER_TOKENS.preferences),
            ),
        )
        .registerSingleton(MANAGER_TOKENS.developmentConnection, () => {
            if (__KAWAIKARA_EXTERNAL_APP_TESTING__) {
                const { createDevelopmentConnection } =
                    require('../Functional/ExternalApps/DevelopmentConnectionFactory') as typeof import('../Functional/ExternalApps/DevelopmentConnectionFactory');
                return createDevelopmentConnection(
                    path.dirname(options.preferenceFilePath),
                );
            }
            throw new Error(
                'External app test transport is not available in this build.',
            );
        })
        .registerSingleton(
            MANAGER_TOKENS.externalApps,
            (resolver) =>
                new ExternalAppManager(
                    [],
                    new ExternalAppPermissions(
                        path.join(
                            path.dirname(options.preferenceFilePath),
                            __KAWAIKARA_EXTERNAL_APP_TESTING__ &&
                                developmentExternalApps
                                ? 'external-apps-development.json'
                                : 'external-apps.json',
                        ),
                        () => {
                            resolver
                                .resolve(MANAGER_TOKENS.viewerRuntime)
                                .viewer.showExternalAppApproval();
                            app.focus({ steal: true });
                        },
                    ),
                    developmentExternalApps
                        ? resolver.resolve(MANAGER_TOKENS.developmentConnection)
                        : undefined,
                    new ExternalAppCallbackServer(
                        resolver
                            .resolve(MANAGER_TOKENS.logging)
                            .getLogger('externalApps'),
                    ),
                ),
        )
        .registerSingleton(
            MANAGER_TOKENS.updates,
            (resolver) =>
                new UpdateManager(
                    resolver.resolve(MANAGER_TOKENS.viewerRuntime),
                    resolver.resolve(MANAGER_TOKENS.logging),
                ),
        )
        .registerSingleton(
            MANAGER_TOKENS.social,
            (resolver) =>
                new SocialManager(
                    () =>
                        resolver.resolve(MANAGER_TOKENS.preferences).get()
                            .appLocale,
                ),
        )
        .registerSingleton(
            MANAGER_TOKENS.ipc,
            (resolver) =>
                new IpcManager(
                    resolver.resolve(MANAGER_TOKENS.bundles),
                    resolver.resolve(MANAGER_TOKENS.sites),
                    resolver.resolve(MANAGER_TOKENS.viewerRuntime),
                    resolver.resolve(MANAGER_TOKENS.preferences),
                    resolver.resolve(MANAGER_TOKENS.social),
                    resolver.resolve(MANAGER_TOKENS.updates),
                    resolver.resolve(MANAGER_TOKENS.shortcuts),
                    resolver.resolve(MANAGER_TOKENS.logging),
                    resolver.resolve(MANAGER_TOKENS.data),
                    resolver.resolve(MANAGER_TOKENS.development),
                    resolver.resolve(MANAGER_TOKENS.externalApps),
                ),
        );

    return managers;
}
