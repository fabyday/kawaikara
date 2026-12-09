/** Public page-world transport shared by the SDK and its host implementation. */
export const SITE_PAGE_API_EVENTS = {
    /** Synchronous DOM-only requests; this channel grants no main-process authority. */
    request: 'kawaikara:site-page:pip-request',
    /** Native presentation transition notifications in the owning document. */
    transition: 'kawaikara:picture-in-picture-transition',
} as const;

/** Presentation transition observed inside the Provider's page. */
export interface SitePagePictureInPictureTransition {
    /** Beginning or completion of a native presentation transition. */
    readonly phase: 'start' | 'end';
    /** Selected media element when supplied by the host. */
    readonly video?: HTMLVideoElement;
}

/** DOM-only capabilities available to serialized Provider and Plugin injections. */
export interface SitePageApi {
    /** Coordinates page layout with the host's current PiP presentation. */
    readonly pictureInPicture: {
        /** Returns the currently presented element, or undefined outside PiP. */
        getVideo(): HTMLVideoElement | undefined;
        /** Temporarily releases presentation layout for site-controlled navigation. */
        releaseLayoutForNavigation(): void;
        /** Reapplies presentation layout after site-controlled navigation. */
        restoreLayoutAfterNavigation(): void;
        /** Subscribes in this document; dispose the returned function on Plugin cleanup. */
        onTransition(
            listener: (transition: SitePagePictureInPictureTransition) => void,
        ): () => void;
    };
}

/** Creates a self-contained page client without reading host-private state. */
function connectSitePageApi(events: typeof SITE_PAGE_API_EVENTS): SitePageApi {
    /** Sends a bounded DOM operation to the active presentation, if any. */
    const request = (
        operation: 'video' | 'release' | 'restore',
    ): HTMLVideoElement | undefined => {
        const detail: {
            operation: typeof operation;
            video?: HTMLVideoElement;
        } = { operation };
        document.dispatchEvent(new CustomEvent(events.request, { detail }));
        return detail.video instanceof HTMLVideoElement
            ? detail.video
            : undefined;
    };
    return {
        pictureInPicture: {
            getVideo: () => request('video'),
            releaseLayoutForNavigation: () => {
                request('release');
            },
            restoreLayoutAfterNavigation: () => {
                request('restore');
            },
            onTransition: (listener) => {
                /** Validates page-visible notifications before exposing the public contract. */
                const receive = (event: Event) => {
                    if (
                        !(event instanceof CustomEvent) ||
                        !['start', 'end'].includes(event.detail?.phase)
                    )
                        return;
                    listener({
                        phase: event.detail.phase,
                        video:
                            event.detail.video instanceof HTMLVideoElement
                                ? event.detail.video
                                : undefined,
                    });
                };
                document.addEventListener(events.transition, receive, true);
                return () =>
                    document.removeEventListener(
                        events.transition,
                        receive,
                        true,
                    );
            },
        },
    };
}

/**
 * Serializes a Provider injection with the public page API as its second argument.
 * @param entryPoint - Self-contained page function; imported closures are not captured.
 * @param options - JSON-serializable Provider-owned options.
 * @returns JavaScript for page.register or page.execute; nothing executes in the caller.
 * @remarks The API operates only on page DOM. It neither grants IPC authority nor
 * bypasses script-injection permission. Dispose transition subscriptions on unload.
 */
export function serializePageInjectionWithApi<T>(
    entryPoint: (options: T, api: SitePageApi) => unknown,
    options: T,
): string {
    return `(${entryPoint.toString()})(${JSON.stringify(options)},(${connectSitePageApi.toString()})(${JSON.stringify(SITE_PAGE_API_EVENTS)}));`;
}
