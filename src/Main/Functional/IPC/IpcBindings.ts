import { ipcMain, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import type { IpcChannel } from '../../../Common/IPC';

/** Releases one group of IPC handlers, events, and subscriptions. */
export type DisposeIpc = () => void;

/** Registration scope that keeps cleanup alongside the resource it owns. */
export interface IpcBindings<Channel extends string = IpcChannel> {
    /** Registers a request handler and records its matching removal. */
    handle(
        channel: Channel,
        listener: Parameters<typeof ipcMain.handle>[1],
    ): void;
    /** Registers an event listener and records that exact listener for removal. */
    on(channel: Channel, listener: Parameters<typeof ipcMain.on>[1]): void;
    /** Owns another subscription or timer created by this group. */
    addCleanup(dispose: DisposeIpc): void;
}

/** Releases all resources in reverse order, even if one cleanup fails. */
export function disposeIpcBindings(disposers: DisposeIpc[]): void {
    const failures: unknown[] = [];
    for (const dispose of disposers.splice(0).reverse()) {
        try {
            dispose();
        } catch (error) {
            failures.push(error);
        }
    }
    if (failures.length)
        throw new AggregateError(failures, 'IPC cleanup failed.');
}

/**
 * Registers one feature atomically and returns an idempotent cleanup function.
 * @param register - Installs the feature's handlers and subscriptions.
 * @param authorize - Optional host policy checked for every incoming request/event.
 * Denied requests reject; denied fire-and-forget events are ignored without mutation.
 * @returns Idempotent disposer for the exact registered handlers and wrappers.
 */
export function registerIpcBindings<Channel extends string = IpcChannel>(
    register: (ipc: IpcBindings<Channel>) => void,
    authorize?: (
        event: IpcMainEvent | IpcMainInvokeEvent,
        channel: Channel,
    ) => boolean,
): DisposeIpc {
    const disposers: DisposeIpc[] = [];
    try {
        register({
            /** Removes a handler only after its registration succeeds. */
            handle(channel, listener) {
                ipcMain.handle(channel, (event, ...args) => {
                    if (authorize && !authorize(event, channel))
                        throw new Error('IPC sender is not authorized.');
                    return listener(event, ...args);
                });
                disposers.push(() => ipcMain.removeHandler(channel));
            },
            /** Tracks the exact listener without affecting other subscribers. */
            on(channel, listener) {
                /** Ignores unauthorized events before feature code can run. */
                const guarded: typeof listener = (event, ...args) => {
                    if (!authorize || authorize(event, channel))
                        listener(event, ...args);
                };
                ipcMain.on(channel, guarded);
                disposers.push(() => ipcMain.off(channel, guarded));
            },
            /** Adds feature-owned resources to the same cleanup scope. */
            addCleanup(dispose) {
                disposers.push(dispose);
            },
        });
    } catch (error) {
        try {
            disposeIpcBindings(disposers);
        } catch (cleanupError) {
            throw new AggregateError(
                [error, cleanupError],
                'IPC registration and rollback failed.',
            );
        }
        throw error;
    }
    return () => disposeIpcBindings(disposers);
}
