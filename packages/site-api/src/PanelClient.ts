/** Host presentation values supplied to one isolated Provider menu document. */
export interface ProviderPanelContext {
    /** Effective application language. */
    readonly locale: string;
    /** User-selected theme; system follows the operating system. */
    readonly theme: 'light' | 'dark' | 'system';
    /** Host operating system for keyboard matching. */
    readonly platform: string;
}

/** Owner-scoped API for an HTML panel; no Electron channel or Provider identity is exposed. */
export interface ProviderPanelClient {
    /** Presentation snapshot for this mount; changing it remounts the document. */
    readonly context: ProviderPanelContext;
    /** Calls an operation on the panel's Provider; errors reject the promise. */
    request<T = unknown>(method: string, ...args: unknown[]): Promise<T>;
    /** Reports a panel failure through the application-owned error surface. */
    reportError(message: string): void;
    /** Rejects pending requests and releases this document's message connection. */
    dispose(): void;
}

/**
 * Connects a Provider-owned menu document to its hosting application.
 * @param target - Panel window; normally omit this argument.
 * @returns A scoped client after the host transfers a dedicated message port.
 * @remarks Call once from the document entry. The iframe cannot access the app
 * renderer or IPC. Closing/remounting the panel revokes the host-side capability.
 */
export function connectProviderPanel(
    target: Window = window,
): Promise<ProviderPanelClient> {
    return new Promise((resolve, reject) => {
        const timer = target.setTimeout(() => {
            target.removeEventListener('message', accept);
            reject(new Error('The panel host did not connect.'));
        }, 10_000);
        /** Accepts only the direct host window and one dedicated port. */
        function accept(event: MessageEvent): void {
            if (
                event.source !== target.parent ||
                event.data?.type !== 'kawaikara:panel:init' ||
                event.ports.length !== 1
            )
                return;
            target.clearTimeout(timer);
            target.removeEventListener('message', accept);
            const port = event.ports[0];
            const context = Object.freeze(
                event.data.context,
            ) as ProviderPanelContext;
            let sequence = 0;
            let disposed = false;
            const pending = new Map<
                number,
                {
                    /** Completes a matching host response. */
                    resolve: (value: unknown) => void;
                    /** Rejects a failed or retired request. */
                    reject: (error: Error) => void;
                    /** Bounds a request whose host disappears. */
                    timer: number;
                }
            >();
            /** Releases local resources; a peer closure also settles pending promises. */
            const dispose = () => {
                if (disposed) return;
                disposed = true;
                target.removeEventListener('pagehide', dispose);
                for (const item of pending.values()) {
                    target.clearTimeout(item.timer);
                    item.reject(new Error('The panel connection has closed.'));
                }
                pending.clear();
                port.close();
            };
            port.onmessage = ({ data }) => {
                if (data?.type === 'closed') return dispose();
                if (data?.type !== 'response' || !Number.isSafeInteger(data.id))
                    return;
                const item = pending.get(data.id);
                if (!item) return;
                pending.delete(data.id);
                target.clearTimeout(item.timer);
                if (data.error !== undefined)
                    item.reject(new Error(String(data.error)));
                else item.resolve(data.value);
            };
            port.onmessageerror = dispose;
            target.addEventListener('pagehide', dispose, { once: true });
            port.start();
            port.postMessage({ type: 'ready' });
            resolve({
                context,
                request<T>(method: string, ...args: unknown[]): Promise<T> {
                    if (disposed)
                        return Promise.reject(
                            new Error('The panel connection has closed.'),
                        );
                    if (pending.size >= 32)
                        return Promise.reject(
                            new Error('Too many pending panel requests.'),
                        );
                    const id = ++sequence;
                    return new Promise<T>((resolveRequest, rejectRequest) => {
                        const requestTimer = target.setTimeout(() => {
                            pending.delete(id);
                            rejectRequest(
                                new Error('The panel request timed out.'),
                            );
                        }, 30_000);
                        pending.set(id, {
                            resolve: (value) => resolveRequest(value as T),
                            reject: rejectRequest,
                            timer: requestTimer,
                        });
                        try {
                            port.postMessage({
                                type: 'request',
                                id,
                                method,
                                args,
                            });
                        } catch (error) {
                            pending.delete(id);
                            target.clearTimeout(requestTimer);
                            rejectRequest(error);
                        }
                    });
                },
                reportError(message) {
                    if (!disposed)
                        port.postMessage({
                            type: 'error',
                            message: String(message).slice(0, 4096),
                        });
                },
                dispose,
            });
        }
        target.addEventListener('message', accept);
    });
}
