/** Dimensions and readiness published by a local document for native presentation. */
export interface LocalViewPresentation {
    /** Whether content is ready for detached presentation. */ readonly ready: boolean;
    /** Intrinsic content width. */ readonly width: number;
    /** Intrinsic content height. */ readonly height: number;
}

/** Owner-scoped facilities for a local Provider's runtime operations. */
export interface ProviderLocalViewHost {
    /** Current live document identity, absent when another Provider is active. */
    activeViewId(): number | undefined;
    /** Sends a named event only to this Provider's retained document. */
    emit(name: string, ...args: unknown[]): boolean;
    /** Native module data; its shape belongs to that Provider. */
    capabilities(): unknown;
    /** Requests module-defined recovery for the caller's surface. */
    recover(viewId: number): Promise<boolean>;
    /** Completes native initialization for the caller's surface. */
    ready(viewId: number): void;
    /** Validates and stores presentation dimensions for the live document. */
    present(viewId: number, state: unknown): boolean;
    /** Opens a host-owned file dialog with Provider-supplied copy and filters. */
    selectFiles(options: {
        /** Dialog title. */ title: string;
        /** File type filters. */ filters: readonly {
            /** Localized type name. */ name: string;
            /** Extensions without dots. */ extensions: readonly string[];
        }[];
    }): Promise<readonly string[]>;
}
