import { ProviderPanels } from '../ProviderView/ProviderPanels';
import { resolveAppLocale } from '../Localization/Locale';
import { validateProviderMessage } from '../ProviderView/ProviderMessage';
import { app } from 'electron';
import path from 'node:path';
import { PROVIDER_VIEW_CHANNELS } from '../../../Common/ProviderViewChannels';
import { IPC_CHANNELS } from '../../../Common/IPC';
import type { ViewerRuntime } from '../Viewer/ViewerRuntime';
import type { ProviderManager } from '../../Manager/ProviderManager';
import type { PreferenceManager } from '../../Manager/PreferenceManager';
import type { ProviderViewServices } from '../ProviderView/ProviderViewServices';
import { isSurfaceIpcSender } from './SurfaceIpcSender';
import { registerIpcBindings, type DisposeIpc } from './IpcBindings';

/**
 * Connects local Provider documents to their bounded message operations.
 * @param options - Current host surfaces, activation authority, preferences and installed adapters.
 * @returns Disposal of the shared request and file-drop endpoints.
 * @remarks IPC identities are never accepted in payloads. Local documents call only
 * their live owner; menu documents use separately scoped, revocable panel connections.
 */
export function connectProviderViewIpc({
    viewerRuntime,
    sites,
    preferences,
    services,
    resolveService,
}: {
    /** Live surfaces are re-read for every call. */ readonly viewerRuntime: ViewerRuntime;
    /** Active Provider lifecycle and fallback message dispatch. */ readonly sites: ProviderManager;
    /** Shared UI preferences read through host operations. */ readonly preferences: PreferenceManager;
    /** Trusted domain adapters installed by application composition. */ readonly services: readonly ProviderViewServices[];
    /** Initializes a declared owner on first panel, file or document request. */
    readonly resolveService?: (
        id: string,
    ) => Promise<ProviderViewServices | undefined>;
}): DisposeIpc {
    const overlayDocument = path.resolve(__dirname, '../renderer/index.html');
    const panels = new ProviderPanels(
        (event) =>
            isSurfaceIpcSender(
                event,
                viewerRuntime.viewer.overlaySurface?.webContents,
                overlayDocument,
            ),
        (providerId, panelId) => sites.getPanelSource(providerId, panelId),
        async (source, viewId, method, args) => {
            await resolveService?.(source.providerId);
            if (
                sites.getPanelSource(source.providerId, source.panelId)
                    ?.owner !== source.owner
            )
                throw new Error('The Provider panel has retired.');
            const service = services.find(
                (item) => item.providerId === source.providerId,
            );
            const operation =
                service && Object.hasOwn(service.methods, method)
                    ? service.methods[method]
                    : undefined;
            if (operation) {
                if (
                    operation.audience !== 'both' &&
                    operation.audience !== 'panel'
                )
                    throw new Error(
                        'This operation is not available to panels.',
                    );
                return operation.run({ viewId, audience: 'panel' }, ...args);
            }
            return sites.handleViewRequest(source.providerId, method, args);
        },
    );
    return registerIpcBindings<string>((ipc) => {
        ipc.addCleanup(() => panels.dispose());
        ipc.handle(
            PROVIDER_VIEW_CHANNELS.panelOpen,
            (event, providerId, panelId) =>
                panels.open(event, providerId, panelId),
        );
        ipc.handle(
            PROVIDER_VIEW_CHANNELS.panelRequest,
            (event, token, method, args) =>
                panels.request(event, token, method, args),
        );
        ipc.handle(PROVIDER_VIEW_CHANNELS.panelClose, (event, token) =>
            panels.close(event, token),
        );

        ipc.handle(
            PROVIDER_VIEW_CHANNELS.request,
            async (event, method: unknown, args: unknown, target?: unknown) => {
                if (
                    typeof method !== 'string' ||
                    !/^[a-zA-Z][a-zA-Z0-9.:-]{0,159}$/.test(method) ||
                    !Array.isArray(args) ||
                    args.length > 32
                )
                    throw new TypeError('Invalid Provider operation.');
                validateProviderMessage(args);
                const local = viewerRuntime.localView;
                const providerId = local.localProviderId;
                const document = local.localDocument;
                const contents = local.localView?.webContents;
                /** Revalidates authority after asynchronous domain work completes. */
                const authorized = (): boolean =>
                    Boolean(
                        target === undefined &&
                            providerId &&
                            document &&
                            local.localProviderId === providerId &&
                            local.localDocument === document &&
                            local.localView?.webContents === contents &&
                            isSurfaceIpcSender(event, contents, document),
                    );
                if (!providerId || !authorized())
                    throw new Error('IPC sender is not authorized.');
                const caller = {
                    viewId: event.sender.id,
                    audience: 'provider' as const,
                };
                let result: unknown;
                if (method.startsWith('host.')) {
                    switch (method) {
                        case 'host.locale':
                            result = resolveAppLocale(
                                preferences.get().appLocale,
                                app.getLocale(),
                            );
                            break;
                        case 'host.settings':
                            result =
                                preferences.get().providerSettings[
                                    providerId
                                ] ?? {};
                            break;
                        case 'host.isFullScreen':
                            result = viewerRuntime.viewer.isAppFullScreen();
                            break;
                        case 'host.exitFullScreen':
                            result = viewerRuntime.windows.exitAppFullScreen();
                            break;
                        case 'host.togglePictureInPicture':
                            result =
                                await viewerRuntime.pip.togglePictureInPicture();
                            break;
                        default:
                            throw new Error('Unknown host operation.');
                    }
                } else {
                    await resolveService?.(providerId);
                    if (!authorized())
                        throw new Error('The Provider view has changed.');
                    const service = services.find(
                        (item) => item.providerId === providerId,
                    );
                    const operation =
                        service && Object.hasOwn(service.methods, method)
                            ? service.methods[method]
                            : undefined;
                    if (operation) {
                        if (
                            (operation.audience ?? 'provider') !==
                                caller.audience &&
                            operation.audience !== 'both'
                        )
                            throw new Error(
                                'This caller cannot use the Provider operation.',
                            );
                        result = await operation.run(caller, ...args);
                    } else {
                        result = await sites.handleViewRequest(
                            providerId,
                            method,
                            args,
                        );
                    }
                }
                if (!authorized())
                    throw new Error('The Provider view has changed.');
                validateProviderMessage(result, 16_777_216);
                return result;
            },
        );
        ipc.handle(IPC_CHANNELS.dragDrop.openFiles, (event, paths: unknown) => {
            const local = viewerRuntime.localView;
            if (
                !isSurfaceIpcSender(
                    event,
                    viewerRuntime.viewer.overlaySurface?.webContents,
                    overlayDocument,
                ) &&
                !isSurfaceIpcSender(
                    event,
                    viewerRuntime.site.siteView?.webContents,
                ) &&
                !(
                    local.localDocument &&
                    isSurfaceIpcSender(
                        event,
                        local.localView?.webContents,
                        local.localDocument,
                    )
                )
            )
                throw new Error('IPC sender is not authorized.');
            return sites.dragDrop.openFiles(
                paths,
                () => sites.getActiveProviderId(),
                async (registration, files) => {
                    await resolveService?.(registration.providerId);
                    const service = services.find(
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
        });
    });
}
