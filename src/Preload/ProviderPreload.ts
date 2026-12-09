import { contextBridge, ipcRenderer } from 'electron';
import type { ProviderViewClient } from '@kawaikara/site-api';
import { PROVIDER_VIEW_CHANNELS } from '../Common/ProviderViewChannels';
import { IPC_CHANNELS } from '../Common/IPC';
import { installDragDropTarget } from './DragDrop';
import { installEditableFocusReporter } from './EditableFocus';

installDragDropTarget();
installEditableFocusReporter(true);

/** Local documents receive named operations, never raw transport or a caller-selected identity. */
const client: ProviderViewClient = {
    platform: process.platform,
    request: (method, ...args) =>
        ipcRenderer.invoke(PROVIDER_VIEW_CHANNELS.request, method, args),
    on: (name, listener) => {
        /** Strips the privileged Electron event before delivering feature data. */
        const receive = (
            _event: Electron.IpcRendererEvent,
            eventName: unknown,
            ...args: unknown[]
        ) => {
            if (eventName === name) listener(...args);
        };
        /** Adapts the existing application fullscreen notification to the shared view event. */
        const fullscreen = (
            _event: Electron.IpcRendererEvent,
            active: boolean,
        ) => listener(active);
        ipcRenderer.on(PROVIDER_VIEW_CHANNELS.event, receive);
        if (name === 'fullScreenChanged')
            ipcRenderer.on(
                IPC_CHANNELS.application.fullScreenChanged,
                fullscreen,
            );
        return () => {
            ipcRenderer.off(PROVIDER_VIEW_CHANNELS.event, receive);
            if (name === 'fullScreenChanged')
                ipcRenderer.off(
                    IPC_CHANNELS.application.fullScreenChanged,
                    fullscreen,
                );
        };
    },
};
contextBridge.exposeInMainWorld('kawaikaraProvider', Object.freeze(client));
