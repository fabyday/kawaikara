import { useEffect, useRef, useState } from 'react';
import type { ProviderPanelContext } from '@kawaikara/site-api';

/** Isolates a Provider HTML document while the app owns its layout and connection lifetime. */
export function ProviderDocumentPanel({
    providerId,
    panelId,
    title,
    locale,
    theme,
    refreshKey,
    onError,
}: {
    /** Installed owner selected by the menu. */
    readonly providerId: string;
    /** Full declared panel identity. */
    readonly panelId: string;
    /** Localized accessible frame name. */
    readonly title: string;
    /** Effective app language. */
    readonly locale: string;
    /** Current app appearance preference. */
    readonly theme: ProviderPanelContext['theme'];
    /** Reopening refreshes the Provider-owned content. */
    readonly refreshKey: number;
    /** Reports document loading and runtime failures through the host. */
    readonly onError: (message: string) => void;
}) {
    const [document, setDocument] = useState<{
        url: string;
        token: string;
        platform: string;
    }>();
    const [failed, setFailed] = useState(false);
    const frame = useRef<HTMLIFrameElement>(null);
    const connect = useRef<() => void>(() => {});
    useEffect(() => {
        let live = true;
        let token: string | undefined;
        let port: MessagePort | undefined;
        let deadline: number | undefined;
        let connected = false;
        setDocument(undefined);
        setFailed(false);
        /** Fails the surface without rendering Provider error HTML in the app. */
        const fail = (error: unknown) => {
            if (!live) return;
            setFailed(true);
            onError(error instanceof Error ? error.message : String(error));
            if (deadline !== undefined) window.clearTimeout(deadline);
            port?.postMessage({ type: 'closed' });
            port?.close();
            if (token)
                void window.kawaikara.providerPanels
                    .close(token)
                    .catch(() => {});
        };
        void window.kawaikara.providerPanels
            .open(providerId, panelId)
            .then((opened) => {
                if (!live) {
                    void window.kawaikara.providerPanels
                        .close(opened.token)
                        .catch(() => {});
                    return;
                }
                token = opened.token;
                connect.current = () => {
                    // Navigation replaces the peer document. Never transfer the capability again.
                    if (connected) {
                        fail(new Error('The panel document navigated away.'));
                        return;
                    }
                    connected = true;
                    const channel = new MessageChannel();
                    port = channel.port1;
                    let pending = 0;
                    port.onmessage = async ({ data }) => {
                        if (!live || !data || typeof data !== 'object') return;
                        if (data.type === 'ready') {
                            if (deadline !== undefined)
                                window.clearTimeout(deadline);
                            return;
                        }
                        if (
                            data.type === 'error' &&
                            typeof data.message === 'string'
                        ) {
                            onError(data.message.slice(0, 4096));
                            return;
                        }
                        if (
                            data.type !== 'request' ||
                            !Number.isSafeInteger(data.id) ||
                            pending >= 32
                        )
                            return;
                        pending++;
                        try {
                            const value =
                                await window.kawaikara.providerPanels.request(
                                    opened.token,
                                    data.method,
                                    data.args,
                                );
                            if (live)
                                port?.postMessage({
                                    type: 'response',
                                    id: data.id,
                                    value,
                                });
                        } catch (error) {
                            if (live)
                                port?.postMessage({
                                    type: 'response',
                                    id: data.id,
                                    error:
                                        error instanceof Error
                                            ? error.message
                                            : String(error),
                                });
                        } finally {
                            pending--;
                        }
                    };
                    port.start();
                    frame.current?.contentWindow?.postMessage(
                        {
                            type: 'kawaikara:panel:init',
                            context: {
                                locale,
                                theme,
                                platform: opened.platform,
                            },
                        },
                        '*',
                        [channel.port2],
                    );
                };
                deadline = window.setTimeout(
                    () => fail(new Error('The Provider panel did not start.')),
                    10_000,
                );
                setDocument(opened);
            })
            .catch(fail);
        return () => {
            live = false;
            connect.current = () => {};
            if (deadline !== undefined) window.clearTimeout(deadline);
            port?.postMessage({ type: 'closed' });
            port?.close();
            if (token)
                void window.kawaikara.providerPanels
                    .close(token)
                    .catch(() => {});
        };
    }, [providerId, panelId, locale, theme, refreshKey, onError]);

    if (failed)
        return (
            <div className="plugin-view-unsupported" role="alert">
                {title}
            </div>
        );
    if (!document)
        return (
            <div className="plugin-view-unsupported" aria-busy="true">
                {title}
            </div>
        );
    return (
        <iframe
            ref={frame}
            key={document.token}
            className="plugin-view-frame"
            sandbox="allow-scripts"
            src={document.url}
            title={title}
            onLoad={() => connect.current()}
        />
    );
}
