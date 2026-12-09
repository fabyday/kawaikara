/** Renderer-facing message client installed by the host preload for a local Provider. */
export interface ProviderViewClient {
    /** Host operating system for platform-specific DOM keyboard conventions. */
    readonly platform: string;
    /** Calls an operation on this document's Provider; no channel or owner id is supplied. */
    request<T = unknown>(method: string, ...args: unknown[]): Promise<T>;
    /** Observes a host/Provider event until the returned unsubscribe function is called. */
    on(name: string, listener: (...args: unknown[]) => void): () => void;
}

/** Caller information created by the host after verifying its live surface. */
export interface ProviderViewCall {
    /** Opaque view identity assigned by the host, never supplied by the renderer. */
    readonly viewId: number;
    /** The owning Provider document or its isolated menu panel. */
    readonly audience: 'provider' | 'panel';
}

/** One operation supplied by a trusted runtime adapter, independent of IPC transport. */
export interface ProviderViewMethod {
    /** Which UI may use this operation; default is the Provider document. Both allows the document and its panel. */
    readonly audience?: 'provider' | 'panel' | 'both';
    /** Executes the domain operation after host authorization. */
    readonly run: (caller: ProviderViewCall, ...args: unknown[]) => unknown;
}

/** Named operations declared by a Provider and registered by the host. */
export interface ProviderViewRegistration {
    /** Owner identity, used to prevent cross-Provider calls. */
    readonly providerId: string;
    /** Explicitly named operations; arbitrary object property traversal is forbidden. */
    readonly methods: Readonly<Record<string, ProviderViewMethod>>;
    /** Optional file-drop implementation called only after host file validation. */
    readonly openFiles?: (
        action: string,
        paths: readonly string[],
    ) => Promise<boolean>;
}
