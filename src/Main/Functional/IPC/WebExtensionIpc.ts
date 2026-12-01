import { IPC_CHANNELS } from '../../../Common/IPC';
import { requireSettingsSender } from './SettingsSender';
import type { WebExtensionManager } from '../../Manager/WebExtensionManager';
import { registerIpcBindings, type DisposeIpc } from './IpcBindings';

/** Dependencies used by webextension IPC only. */
interface WebExtensionIpcDependencies {
    /** Resolves the optional bridge when a request arrives. */
    readonly getWebExtension: () => WebExtensionManager | undefined;
}

/** Connects webextension requests and events to their application services. */
export function connectWebExtensionIpc({
    getWebExtension,
}: WebExtensionIpcDependencies): DisposeIpc {
    return registerIpcBindings((ipc) => {
        ipc.handle(
            IPC_CHANNELS.application.webExtensionConnection,
            async (event, operation: unknown, requestId: unknown) => {
                requireSettingsSender(event);
                const webExtension = getWebExtension();
                if (!webExtension)
                    throw new Error('Browser bridge is unavailable.');
                switch (operation) {
                    case 'connect': {
                        await webExtension.useExtension();
                        break;
                    }
                    case 'connect-development': {
                        await webExtension.useExtension(undefined, true);
                        break;
                    }
                    case 'connect-development-custom': {
                        await webExtension.chooseBrowser(true);
                        break;
                    }
                    case 'connect-development-browser': {
                        if (typeof requestId !== 'string')
                            throw new Error('Invalid browser ID.');

                        await webExtension.useExtension(requestId, true);
                        break;
                    }
                    case 'connect-custom': {
                        await webExtension.chooseBrowser();
                        break;
                    }
                    case 'browsers': {
                        return {
                            ...webExtension.status(),
                            browsers: await webExtension.browsers(),
                        };
                    }
                    case 'connect-browser': {
                        if (typeof requestId !== 'string')
                            throw new Error('Invalid browser ID.');

                        await webExtension.useExtension(requestId);
                        break;
                    }
                    case 'revoke-client': {
                        if (
                            typeof requestId !== 'string' ||
                            !webExtension
                                .status()
                                .connections.some((c) => c.id === requestId)
                        )
                            throw new Error('Invalid connection ID.');

                        await webExtension.revoke(requestId);
                        break;
                    }
                    case 'copy': {
                        await webExtension.copyConnectionCode();
                        break;
                    }
                    case 'revoke': {
                        await webExtension.revoke();
                        break;
                    }
                    case 'development-on':
                    case 'development-off': {
                        await webExtension.setDevelopment(
                            operation === 'development-on',
                        );
                        break;
                    }
                    case 'approve':
                    case 'deny': {
                        if (typeof requestId !== 'string')
                            throw new Error('Invalid approval ID.');

                        webExtension.decide(requestId, operation === 'approve');
                        break;
                    }
                    default: {
                        if (operation !== 'status')
                            throw new Error(
                                'Unknown browser connection operation.',
                            );
                    }
                }
                return webExtension.status();
            },
        );
    });
}
