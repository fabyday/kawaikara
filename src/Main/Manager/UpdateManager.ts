import { app, BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import {
    toUpdaterChannel,
    UPDATE_REPOSITORIES,
} from '../../Common/BuildConfig';
import type {
    ApplicationUpdateCheckResult,
    ApplicationUpdatePanelState,
    ApplicationUpdateProgress,
    PreferenceState,
} from '../../Common/IPC';
import {
    normalizeReleaseNotes,
    normalizeUpdateProgress,
    type ApplicationUpdateSignal,
} from '../Functional/Update/ApplicationUpdates';
import { resolveLocalUpdateFeed } from '../Functional/Update/LocalUpdateFeed';
import { type UpdateInstallLifecycle } from '../Functional/Update/UpdateInstallation';
import { type ViewerRuntime } from '../Functional/Viewer/ViewerRuntime';
import {
    configureUpdateInstaller,
    prepareNativeUpdate,
    shouldInstallUpdateSilently,
} from '../Platform/Updates';
import type { LoggingManager } from './LoggingManager';

/** Defines the shared check timeout ms constant. */
const CHECK_TIMEOUT_MS = 60_000;
/** Give the renderer time to paint a readable restart notice before installer handoff. */
const RESTART_NOTICE_MS = 1_200;

/** Coordinates update behavior. */
export class UpdateManager {
    /** The update log value. */
    private readonly updateLog: ReturnType<LoggingManager['getLogger']>;
    /** The preferences value. */
    private preferences?: PreferenceState;
    /** The check request value. */
    private checkRequest?: Promise<ApplicationUpdateCheckResult>;
    /** The download request value. */
    private downloadRequest?: Promise<ApplicationUpdatePanelState>;
    /** The current state value. */
    private currentState?: ApplicationUpdatePanelState;
    /** The installing update value. */
    private installingUpdate = false;
    /** The pending preparation request, distinct from a committed installer handoff. */
    private installRequest?: Promise<void>;
    /** Retains a verified download so a recoverable installation failure need not redownload it. */
    private downloadedState?: ApplicationUpdatePanelState;
    /** Whether Squirrel has finished staging the current download. */
    private nativeUpdateReady = false;
    /** Reversible application-specific install preparation. */
    private installLifecycle?: UpdateInstallLifecycle;

    /** Creates an instance of UpdateManager. */
    constructor(
        /** The Windows value. */
        private readonly viewerRuntime: Pick<ViewerRuntime, 'viewer'>,
        logging: LoggingManager,
    ) {
        this.updateLog = logging.getLogger('updates');
        autoUpdater.logger = logging.updaterLogger;
        autoUpdater.autoDownload = false;
        autoUpdater.autoInstallOnAppQuit = false;
        configureUpdateInstaller(autoUpdater, process.execPath, this.updateLog);
        // Late native/proxy errors can arrive outside a check/download Promise.
        // Keep a permanent observer so EventEmitter never throws an unhandled error.
        autoUpdater.on('error', (reason: Error) => {
            this.updateLog.error('Updater error.', {
                message: reason.message,
                code: getUpdaterErrorCode(reason),
            });
        });
    }

    /** Connects reversible shutdown preparation after the other managers are initialized. */
    setInstallLifecycle(lifecycle: UpdateInstallLifecycle): void {
        this.installLifecycle = lifecycle;
    }

    /** Performs the configure operation. */
    configure(preferences: PreferenceState): void {
        this.preferences = preferences;
        this.applyBuildChannel();
    }

    /** Applies the build channel. */
    private applyBuildChannel(): void {
        const localFeed = resolveLocalUpdateFeed(
            __KAWAIKARA_UPDATE_TEST_PROFILE__?.feedUrl ??
                process.env.KAWAIKARA_LOCAL_UPDATE_URL,
        );
        if (localFeed) {
            autoUpdater.setFeedURL({
                provider: 'generic',
                url: localFeed,
                channel: toUpdaterChannel(__KAWAIKARA_BUILD_CHANNEL__),
                useMultipleRangeRequest: false,
            });
            this.updateLog.info(
                `Using local ${__KAWAIKARA_BUILD_CHANNEL__} update feed: ${localFeed}`,
            );
        } else {
            const repository = UPDATE_REPOSITORIES[__KAWAIKARA_BUILD_CHANNEL__];
            autoUpdater.setFeedURL({
                provider: 'github',
                owner: repository.owner,
                repo: repository.repo,
                channel: toUpdaterChannel(__KAWAIKARA_BUILD_CHANNEL__),
            });
        }
        autoUpdater.channel = toUpdaterChannel(__KAWAIKARA_BUILD_CHANNEL__);
        autoUpdater.allowPrerelease = __KAWAIKARA_BUILD_CHANNEL__ !== 'stable';
        // A package can only advance inside the repository/channel it was built
        // for. Cross-channel upgrades and downgrades are intentionally disabled.
        autoUpdater.allowDowngrade = false;
    }

    /** Performs the check at startup operation. */
    async checkAtStartup(): Promise<void> {
        if (this.preferences?.automaticUpdates !== true) return;
        await this.checkForUpdatesInternal('automatic');
    }

    /** Performs the check for updates operation. */
    checkForUpdates(): Promise<ApplicationUpdateCheckResult> {
        return this.checkForUpdatesInternal('manual');
    }

    /** Returns the state. */
    getState(): ApplicationUpdatePanelState | undefined {
        return this.currentState;
    }

    /** Determines whether the installing condition applies. */
    isInstalling(): boolean {
        return this.installingUpdate;
    }

    /** Starts the user-approved download, installation and restart as one operation. */
    async downloadUpdate(): Promise<ApplicationUpdatePanelState> {
        if (this.downloadRequest) return this.downloadRequest;
        const state = this.currentState;
        if (!state || state.phase !== 'available') {
            throw new Error('No checked update is ready to download.');
        }

        const manual = { ...state, origin: 'manual' as const };
        const cached = this.downloadedState;
        const request =
            cached && cached.latestVersion === state.latestVersion
                ? this.completeDownload({ ...cached, origin: 'manual' })
                : this.performDownload(manual);
        this.downloadRequest = request;
        try {
            return await request;
        } finally {
            if (this.downloadRequest === request)
                this.downloadRequest = undefined;
        }
    }

    /** Installs the update. */
    async installUpdate(): Promise<void> {
        if (this.installRequest) return this.installRequest;
        const state = this.currentState;
        const retryable =
            state?.phase === 'error' && state.canRetryInstall === true;
        if (
            this.installingUpdate ||
            (!retryable && state?.phase !== 'downloaded') ||
            !this.downloadedState
        )
            return;
        const request = this.performInstallation(this.downloadedState);
        this.installRequest = request;
        try {
            await request;
        } finally {
            if (this.installRequest === request)
                this.installRequest = undefined;
        }
    }

    /** Validates native staging before any application resources are released. */
    private async performInstallation(
        downloaded: ApplicationUpdatePanelState,
    ): Promise<void> {
        // Both automatic and user-triggered in-app updates have already obtained
        // consent in our overlay. Only a directly opened installer shows the wizard.
        const isSilent = shouldInstallUpdateSilently();
        this.updateLog.info('Starting application update installation.', {
            currentVersion: downloaded.currentVersion,
            targetVersion: downloaded.latestVersion,
            channel: downloaded.channel,
            platform: process.platform,
            isSilent,
        });
        this.updateState({ ...downloaded, phase: 'preparing' });
        let preparationStarted = false;
        let failed = false;
        /** Recovers once, even when an emitted error is followed by a thrown error. */
        const fail = async (reason: unknown) => {
            if (failed) return;
            failed = true;
            this.installingUpdate = false;
            autoUpdater.off('error', onInstallError);
            const error =
                reason instanceof Error ? reason.message : String(reason);
            this.updateLog.error('Update installer failed to start.', error);
            if (preparationStarted) {
                await this.installLifecycle
                    ?.recover()
                    .catch((recoveryError: unknown) => {
                        this.updateLog.error(
                            'Update failure recovery failed.',
                            recoveryError,
                        );
                    });
            }
            this.presentState({
                ...downloaded,
                phase: 'error',
                errorStage: 'install',
                errorCode: getUpdaterErrorCode(reason),
                error,
                canRetryInstall:
                    getUpdaterErrorCode(reason) !==
                    'ERR_UPDATER_INVALID_SIGNATURE',
            });
        };
        /** Handles asynchronous installer startup errors without leaving the app disposed. */
        const onInstallError = (reason: Error) => {
            if (this.installingUpdate) void fail(reason);
        };
        try {
            if (!this.nativeUpdateReady) {
                await prepareNativeUpdate();
                this.nativeUpdateReady = true;
            }
            preparationStarted = true;
            await this.installLifecycle?.prepare();
            this.updateState({ ...downloaded, phase: 'installing' });
            // Keep the overlay alive briefly; immediate quit often prevents this state
            // from ever being painted. This only runs after the user/automatic policy
            // has committed to the complete download/install/restart operation.
            await new Promise<void>((resolve) =>
                setTimeout(resolve, RESTART_NOTICE_MS),
            );
            autoUpdater.on('error', onInstallError);
            this.installingUpdate = true;
            // Only now may before-quit bypass ordinary app.exit teardown, allowing
            // Squirrel/NSIS to finish their own quit/relaunch negotiation.
            autoUpdater.quitAndInstall(isSilent, true);
        } catch (reason) {
            await fail(reason);
        }
    }

    /** Performs the check for updates internal operation. */
    private async checkForUpdatesInternal(
        origin: ApplicationUpdatePanelState['origin'],
    ): Promise<ApplicationUpdateCheckResult> {
        if (
            this.installRequest ||
            this.installingUpdate ||
            this.downloadRequest ||
            this.currentState?.phase === 'downloading'
        ) {
            throw new Error(
                'An update is already downloading or being installed.',
            );
        }
        if (this.checkRequest) {
            if (this.currentState?.origin === 'manual') {
                this.viewerRuntime.viewer.showUpdateOverlay(this.currentState);
            }
            return this.checkRequest;
        }
        const request = this.performCheck(origin);
        this.checkRequest = request;
        try {
            return await request;
        } finally {
            if (this.checkRequest === request) this.checkRequest = undefined;
            this.applyBuildChannel();
        }
    }

    /** Performs the perform check operation. */
    private async performCheck(
        origin: ApplicationUpdatePanelState['origin'],
    ): Promise<ApplicationUpdateCheckResult> {
        const currentVersion = app.getVersion();
        const checkingState: ApplicationUpdatePanelState = {
            phase: 'checking',
            origin,
            channel: __KAWAIKARA_BUILD_CHANNEL__,
            currentVersion,
        };
        if (origin === 'manual') {
            this.presentState(checkingState);
        } else {
            // Automatic startup checks are deliberately invisible. The update
            // overlay appears only after a newer release has actually been found.
            this.currentState = checkingState;
        }

        if (!app.isPackaged || !__KAWAIKARA_DISTRIBUTION_BUILD__) {
            const unsupported: ApplicationUpdatePanelState = {
                phase: 'unsupported',
                origin,
                channel: __KAWAIKARA_BUILD_CHANNEL__,
                currentVersion,
            };
            this.finishCheckState(unsupported);
            return {
                /** The status value. */
                status: 'unsupported',
                /** The channel value. */
                channel: __KAWAIKARA_BUILD_CHANNEL__,
                /** The current version value. */
                currentVersion,
            };
        }

        this.applyBuildChannel();

        try {
            const signal = await this.waitForUpdateSignal();
            const checkedState: ApplicationUpdatePanelState = {
                phase: signal.available ? 'available' : 'up-to-date',
                origin,
                channel: __KAWAIKARA_BUILD_CHANNEL__,
                currentVersion,
                latestVersion: signal.version,
                releaseNotes: signal.releaseNotes,
            };

            if (
                signal.available &&
                origin === 'automatic' &&
                this.preferences?.automaticUpdates === true
            ) {
                this.currentState = checkedState;
                await this.performDownload(checkedState, true);
            } else {
                this.finishCheckState(checkedState);
            }

            return {
                /** The status value. */
                status: signal.available ? 'update-available' : 'up-to-date',
                /** The channel value. */
                channel: __KAWAIKARA_BUILD_CHANNEL__,
                /** The current version value. */
                currentVersion,
                /** The latest version value. */
                latestVersion: signal.version,
            };
        } catch (reason) {
            const error =
                reason instanceof Error ? reason.message : String(reason);
            this.updateLog.error('Update check failed.', error);
            const failedState: ApplicationUpdatePanelState = {
                phase: 'error',
                origin,
                channel: __KAWAIKARA_BUILD_CHANNEL__,
                currentVersion,
                error,
                errorStage: 'check',
                errorCode: getUpdaterErrorCode(reason),
            };
            this.finishCheckState(failedState);
            return {
                /** The status value. */
                status: 'error',
                /** The channel value. */
                channel: __KAWAIKARA_BUILD_CHANNEL__,
                /** The current version value. */
                currentVersion,
                /** The error value. */
                error,
            };
        }
    }

    /** Waits for the for update signal. */
    private waitForUpdateSignal(): Promise<ApplicationUpdateSignal> {
        return new Promise<ApplicationUpdateSignal>((resolve, reject) => {
            let settled = false;
            /** Performs the finish operation. */
            const finish = (callback: () => void) => {
                if (settled) return;
                settled = true;
                cleanup();
                callback();
            };
            /** Handles the available. */
            const onAvailable = (info: {
                version: string;
                releaseNotes?: unknown;
            }) =>
                finish(() =>
                    resolve({
                        available: true,
                        version: info.version,
                        releaseNotes: normalizeReleaseNotes(info.releaseNotes),
                    }),
                );
            /** Handles the not available. */
            const onNotAvailable = (info: { version: string }) =>
                finish(() =>
                    resolve({ available: false, version: info.version }),
                );
            /** Handles the error. */
            const onError = (error: Error) => finish(() => reject(error));
            const timer = setTimeout(
                () =>
                    finish(() => reject(new Error('Update check timed out.'))),
                CHECK_TIMEOUT_MS,
            );
            /** Performs the cleanup operation. */
            const cleanup = () => {
                clearTimeout(timer);
                autoUpdater.off('update-available', onAvailable);
                autoUpdater.off('update-not-available', onNotAvailable);
                autoUpdater.off('error', onError);
            };

            autoUpdater.once('update-available', onAvailable);
            autoUpdater.once('update-not-available', onNotAvailable);
            autoUpdater.once('error', onError);
            void autoUpdater
                .checkForUpdates()
                .then((result) => {
                    if (!result) {
                        finish(() =>
                            reject(new Error('The updater is not available.')),
                        );
                    }
                })
                .catch((error: unknown) => {
                    finish(() => reject(error));
                });
        });
    }

    /** Performs the perform download operation. */
    private async performDownload(
        available: ApplicationUpdatePanelState,
        presentAutomatically = false,
    ): Promise<ApplicationUpdatePanelState> {
        this.downloadedState = undefined;
        const downloading: ApplicationUpdatePanelState = {
            ...available,
            phase: 'downloading',
            progress: {
                percent: 0,
                bytesPerSecond: 0,
                transferred: 0,
                total: 0,
            },
        };
        if (presentAutomatically) {
            this.presentState(downloading);
        } else {
            this.updateState(downloading);
        }

        /** Handles the progress. */
        const onProgress = (progress: ApplicationUpdateProgress) => {
            for (const window of BrowserWindow.getAllWindows()) {
                window.setProgressBar(progress.percent / 100);
            }
            this.updateState({
                ...available,
                phase: 'downloading',
                progress: normalizeUpdateProgress(progress),
            });
        };
        autoUpdater.on('download-progress', onProgress);

        try {
            await autoUpdater.downloadUpdate();
            this.nativeUpdateReady = false;
            const total = this.currentState?.progress?.total ?? 0;
            const downloaded: ApplicationUpdatePanelState = {
                ...available,
                phase: 'downloaded',
                progress: {
                    percent: 100,
                    bytesPerSecond: 0,
                    transferred: total,
                    total,
                },
            };
            return await this.completeDownload(downloaded);
        } catch (reason) {
            const error =
                reason instanceof Error ? reason.message : String(reason);
            this.updateLog.error('Update download failed.', error);
            const failed: ApplicationUpdatePanelState = {
                ...available,
                phase: 'error',
                error,
                errorStage: 'download',
                errorCode: getUpdaterErrorCode(reason),
            };
            this.updateState(failed);
            return failed;
        } finally {
            autoUpdater.off('download-progress', onProgress);
            for (const window of BrowserWindow.getAllWindows()) {
                window.setProgressBar(-1);
            }
        }
    }

    /** Continues a verified download without asking for a second installation approval. */
    private async completeDownload(
        downloaded: ApplicationUpdatePanelState,
    ): Promise<ApplicationUpdatePanelState> {
        this.downloadedState = downloaded;
        if (
            downloaded.origin === 'automatic' &&
            this.preferences?.automaticUpdates !== true
        ) {
            // Opting out while downloading prevents a restart. Keep the verified file
            // available for a later explicit Update action instead of redownloading it.
            const available: ApplicationUpdatePanelState = {
                ...downloaded,
                phase: 'available',
                origin: 'manual',
                progress: undefined,
            };
            this.presentState(available);
            return available;
        }
        this.updateState(downloaded);
        await this.installUpdate();
        return this.currentState!;
    }

    /** Performs the present state operation. */
    private presentState(state: ApplicationUpdatePanelState): void {
        this.currentState = state;
        this.recordTestState(state);
        this.viewerRuntime.viewer.showUpdateOverlay(state);
    }

    /** Updates the state. */
    private updateState(state: ApplicationUpdatePanelState): void {
        this.currentState = state;
        this.recordTestState(state);
        this.viewerRuntime.viewer.updateUpdateOverlay(state);
    }

    /** Exposes test-only phase diagnostics without adding a production IPC/debug endpoint. */
    private recordTestState(state: ApplicationUpdatePanelState): void {
        if (!__KAWAIKARA_UPDATE_TEST_PROFILE__) return;
        try {
            writeFileSync(
                path.join(
                    __KAWAIKARA_UPDATE_TEST_PROFILE__.stateRoot,
                    'KawaiData/update-test-status.json',
                ),
                JSON.stringify({
                    ...state,
                    pid: process.pid,
                    updatedAt: new Date().toISOString(),
                }),
            );
        } catch (reason) {
            this.updateLog.error(
                'Could not write local update-test diagnostics.',
                reason,
            );
        }
    }

    /** Performs the finish check state operation. */
    private finishCheckState(state: ApplicationUpdatePanelState): void {
        if (state.origin === 'manual') {
            this.updateState(state);
            return;
        }
        // No update (or a startup check failure) must not steal focus with an
        // update panel. Keep the result available for diagnostics only.
        this.currentState = state;
    }
}

/** Returns the updater's machine-readable error code when present. */
function getUpdaterErrorCode(reason: unknown): string | undefined {
    if (!reason || typeof reason !== 'object') return undefined;
    if ('code' in reason && typeof reason.code === 'string') return reason.code;
    // Electron's Squirrel error event exposes only the localized message, not
    // NSError's domain/code. Recognize its explicit code-signature failure so
    // the panel doesn't offer a doomed cached-install retry on macOS either.
    if (
        'message' in reason &&
        typeof reason.message === 'string' &&
        isCodeSignatureFailure(reason.message)
    ) {
        return 'ERR_UPDATER_INVALID_SIGNATURE';
    }
    return undefined;
}

/** Recognizes updater errors caused by application signature validation. */
function isCodeSignatureFailure(value: string): boolean {
    return /code signature.*(?:did not pass validation|could not|invalid)|failed to satisfy specified code requirement/i.test(
        value,
    );
}
