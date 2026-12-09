import type { SiteLogger } from './SiteContext';

/** Vendor service whose native window attachment is mediated by the host. */
export interface NativeSurfaceService<T> {
    /** Attaches only the live surface assigned to this Provider. */
    attachWindow(surface: T): void;
    /** Releases the previously assigned surface. */
    detachWindow(surface: T): Promise<void>;
}

/** Capabilities granted to an explicitly approved native Provider runtime. */
export interface ProviderNativeContext {
    /** Operating system of the host process. */ readonly platform:
        | 'aix'
        | 'android'
        | 'darwin'
        | 'freebsd'
        | 'haiku'
        | 'linux'
        | 'openbsd'
        | 'sunos'
        | 'win32'
        | 'cygwin'
        | 'netbsd';
    /** Architecture of the host process. */ readonly arch: string;
    /** Whether Chromium GPU acceleration is enabled. */ readonly gpuAccelerationEnabled: boolean;
    /** Provider-scoped diagnostics. */ readonly logger: Pick<
        SiteLogger,
        'warn' | 'error'
    >;
    /** Finds a declared dependency's asset in development or in packaged resources. */
    resolveAsset(
        module: string,
        relativePath: string,
        packagedPath: string,
    ): string;
    /** Loads only a dependency package listed in this approved native declaration. */
    loadModule<T = unknown>(name: string): T;
    /** Reads an explicitly named native module environment option. */
    environment(name: string): string | undefined;
    /** Identifies the current surface without exposing Electron to Provider code. */
    currentViewId(): number | undefined;
    /** Native surfaces cannot be recreated during a PiP transition. */
    isPictureInPicture(): boolean;
    /** Recreates the current surface with this runtime's latest preferences. */
    replaceView(viewId: number): Promise<boolean>;
    /** Attaches a declared vendor service; the returned function releases exactly that attachment. */
    attachService<T>(
        viewId: number,
        service: NativeSurfaceService<T>,
    ): () => Promise<void>;
}

/** Optional native lifecycle implemented by a Provider's declared module. */
export interface ProviderNativeRuntime {
    /** Renderer feature restrictions selected by the runtime. */
    readonly rendererPreferences?: {
        /** Features to disable during recovery. */ disableBlinkFeatures?: string;
    };
    /** Reports module-specific, serializable capability data to its Provider. */
    getCapabilities(): unknown;
    /** Attaches a live, host-authorized document surface. */ attach(
        viewId: number,
    ): void;
    /** Releases resources attached to the specified surface. */ detach(
        viewId: number,
    ): Promise<void>;
    /** Forgets initialization work for a destroyed surface. */ forget(
        viewId: number,
    ): void;
    /** Starts any module-owned initialization checks after document load. */ watch(
        viewId: number,
    ): void;
    /** Records successful renderer initialization. */ markReady(
        viewId: number,
    ): void;
    /** Requests module-specific recovery for the current surface. */ recover(
        viewId: number,
    ): Promise<boolean>;
    /** Cancels pending initialization checks. */ clearWatchdog(): void;
    /** Releases all native resources before shutdown or owner replacement. */ dispose(): Promise<void>;
}

/** Declaration validated and granted by the host, never by a renderer request. */
export interface ProviderNativeDeclaration {
    /** Explicit dependency packages used by this native implementation. */ readonly modules: readonly string[];
    /** Optional dependency preload export; resolved by the host from a declared module. */
    readonly preload?: {
        /** Dependency subpath. */ module: string;
        /** Exported setup function. */ export: string;
    };
    /** Instantiates the runtime after native permission and module declarations are checked. */
    create(context: ProviderNativeContext): ProviderNativeRuntime;
}
