import { app } from 'electron';
import { writeFile } from 'node:fs/promises';
import type { ApplicationLifecycleManager } from '../../Manager/ApplicationLifecycleManager';
import type { ExternalOpenRequest } from '../External/ExternalOpen';
import type { InitializedApplication } from './ApplicationInitialization';
import { getKawaiDataPath } from './UserDataPaths';

/** Routes OS requests through installed Provider address and file declarations. */
export async function openExternalRequest(
    application: InitializedApplication,
    request: ExternalOpenRequest,
): Promise<boolean> {
    const { sites, viewerRuntime } = application;
    if (request.bridgeWake) {
        viewerRuntime.viewer.focusViewer();
        app.focus({ steal: true });
        return true;
    }
    if (request.localFilePath) {
        const result = await sites.dragDrop.openFiles(
            [request.localFilePath],
            () => sites.getActiveProviderId(),
            async (registration, files) => {
                await sites.ensureRuntime(registration.providerId);
                const service = viewerRuntime.viewServices.find(
                    (item) => item.providerId === registration.providerId,
                );
                return (
                    (await service?.openFiles?.(
                        registration.descriptor.action,
                        files,
                    )) ?? false
                );
            },
        );
        if (result.status !== 'opened') return false;
    } else {
        const resolved = sites.resolveAddress(request.targetUrl);
        if (!resolved) return false;
        await sites.openUrl(resolved.siteId, resolved.url);
    }
    viewerRuntime.viewer.focusViewer();
    return true;
}

/** Load the first UI/site and start services that depend on initialized managers. */
export async function postInitializeApplication(
    application: InitializedApplication,
    lifecycle: ApplicationLifecycleManager,
): Promise<void> {
    const {
        applicationLog,
        social,
        preferences,
        sites,
        updates,
        viewerRuntime,
    } = application;

    const overlayReady = viewerRuntime.viewer.loadOverlay();
    const startupRequest = lifecycle.takeStartupRequest();
    const openStartupMenu = preferences.get().openMenuOnStartup;
    if (startupRequest || openStartupMenu) await overlayReady;
    const resolvedStartupRequest =
        startupRequest && !startupRequest.bridgeWake
            ? await openExternalRequest(application, startupRequest).catch(
                  (error: unknown) => {
                      applicationLog.warn(
                          'The startup file or URL could not be opened.',
                          error,
                      );
                      return false;
                  },
              )
            : false;
    if (!resolvedStartupRequest) {
        const configuredSite = __KAWAIKARA_UPDATE_TEST_PROFILE__
            ? sites
                  .listMenuItems()
                  .find((item) =>
                      sites
                          .getRuntimeSource(item.id)
                          ?.permissions.includes('internal-view'),
                  )?.id
            : preferences.get().defaultSiteId;
        if (openStartupMenu) viewerRuntime.viewer.showOverlay();
        // Start the initial navigation while the hidden menu renderer is loading.
        const siteReady = sites.select(
            configuredSite && sites.has(configuredSite)
                ? configuredSite
                : (sites.listMenuItems()[0]?.id ??
                      preferences.get().defaultSiteId),
        );
        await Promise.all([overlayReady, siteReady]);
    }

    if (startupRequest?.bridgeWake)
        await openExternalRequest(application, startupRequest);

    lifecycle.activateExternalOpenHandler(async (request) => {
        if (!(await openExternalRequest(application, request))) {
            applicationLog.warn(
                `No installed Provider accepts external URL: ${request.targetUrl}`,
            );
            return;
        }
    });

    if (__KAWAIKARA_UPDATE_TEST_PROFILE__) {
        // The smoke runner checks this after a real ShipIt/NSIS relaunch, not just
        // the installed bundle's version or a successful download event.
        await writeFile(
            getKawaiDataPath('update-test-runtime.json'),
            JSON.stringify({
                pid: process.pid,
                version: app.getVersion(),
                execPath: process.execPath,
                stateRoot: __KAWAIKARA_UPDATE_TEST_PROFILE__.stateRoot,
                feedUrl: __KAWAIKARA_UPDATE_TEST_PROFILE__.feedUrl,
                startedAt: new Date().toISOString(),
            }),
        );
    }
    void social.start();
    void updates.checkAtStartup();
    applicationLog.info('Application startup completed.', {
        defaultSiteId: preferences.get().defaultSiteId,
        startupRequest: Boolean(resolvedStartupRequest),
    });
}
