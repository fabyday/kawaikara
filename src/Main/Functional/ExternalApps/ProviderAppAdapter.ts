import { isIntegrationProtocol } from './ConnectionValidation';
import type { ExternalAppIntegration } from '@kawaikara/site-api';
import type { ExternalAppAdapter } from './ExternalAppAdapter';
import type { DevelopmentConnection } from './DevelopmentConnection';
import type { ExternalAppCallbackServer } from './ExternalAppCallbackServer';
import {
    findExternalApplication,
    launchExternalApplication,
    type InstalledExternalApplication,
} from '../../Platform/ExternalApplication';
import { validateExternalAppDescriptor } from './ExternalAppPermissions';

const RESERVED_PROTOCOLS = new Set([
    'http',
    'https',
    'file',
    'data',
    'javascript',
    'mailto',
    'tel',
    'ftp',
    'ssh',
    'smb',
]);

/** Validates the data boundary before any Provider integration is registered. */
export function validateExternalAppIntegration(
    integration: ExternalAppIntegration,
): void {
    validateExternalAppDescriptor(integration.descriptor);
    const message = 'Invalid external application integration.';
    if (
        !isIntegrationProtocol(integration.protocol) ||
        RESERVED_PROTOCOLS.has(integration.protocol)
    ) {
        throw new TypeError(message);
    }
    if (typeof integration.createLaunchUrl !== 'function')
        throw new TypeError(message);
    if (
        integration.onEvent !== undefined &&
        typeof integration.onEvent !== 'function'
    )
        throw new TypeError(message);
}

/**
 * Supplies native transport to a Bundle-owned protocol adapter.
 * @param integration - Validated Provider code and its app-owned declaration.
 * @param callbacks - Shared authenticated resource/event transport.
 * @param development - Optional isolated development handoff; never falls back to native launch.
 * @returns Generic registry adapter whose actions and event semantics remain Provider-owned.
 */
export function createProviderAppAdapter(
    integration: ExternalAppIntegration,
    callbacks: ExternalAppCallbackServer,
    development?: DevelopmentConnection,
): ExternalAppAdapter {
    validateExternalAppIntegration(integration);
    const descriptor = validateExternalAppDescriptor(integration.descriptor);
    const protocol = integration.protocol;
    const createLaunchUrl = integration.createLaunchUrl.bind(integration);
    const onEvent = integration.onEvent?.bind(integration);
    /** Resolves only the connection mode selected for this host. */
    const discover = async (): Promise<
        InstalledExternalApplication | undefined
    > => {
        if (!development)
            return findExternalApplication(descriptor.id, protocol);
        return development.online(descriptor.id) ? {} : undefined;
    };
    return {
        descriptor,
        discover,
        /** Checks grants immediately before dispatch and while a development handoff is pending. */
        async execute(request, host) {
            const installed = await discover();
            if (!installed)
                return {
                    accepted: false,
                    code: 'unavailable',
                    recoverable: true,
                };
            const action = descriptor.actions.find(
                (item) => item.id === request.action,
            );
            /** Performs the active operation. */
            const active = () =>
                host.isActive() &&
                !!action &&
                action.permissions.every((id) => host.hasPermission(id));
            if (!active())
                return {
                    accepted: false,
                    code: 'permission-denied',
                    recoverable: true,
                };
            const callback = await callbacks.createRequest({
                host,
                onEvent: onEvent
                    ? (value, id) => {
                          if (!host.isActive())
                              throw new Error(
                                  'External app invocation is no longer active.',
                              );
                          return onEvent(value, id);
                      }
                    : undefined,
            });
            try {
                const value = createLaunchUrl(request, {
                    callback,
                    getUrl: (id) => host.getUrl(id),
                    hasPermission: (id) => host.hasPermission(id),
                });
                if (typeof value !== 'string' || value.length > 32768)
                    throw new TypeError('Invalid external app URL.');
                const url = new URL(value);
                if (
                    url.protocol !== `${protocol}:` ||
                    url.username ||
                    url.password
                )
                    throw new TypeError('External app protocol mismatch.');
                if (!active())
                    throw new Error('External app permission was revoked.');
                if (development)
                    await development.launch(
                        descriptor.id,
                        url.toString(),
                        active,
                    );
                else
                    await launchExternalApplication(
                        url.toString(),
                        installed.path,
                    );
                return {
                    accepted: true,
                    requestId: callback.requestId,
                };
            } catch (error) {
                callbacks.cancel(callback.requestId);
                throw error;
            }
        },
    };
}
