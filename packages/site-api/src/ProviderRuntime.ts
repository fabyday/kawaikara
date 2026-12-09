import type { ProviderSettings } from './Provider';
import type { ProviderLocalViewHost } from './LocalView';
import type { ProviderNativeDeclaration } from './NativeRuntime';
import type { ProviderViewRegistration } from './ProviderViewRegistration';

/** Optional owner-scoped services that outlive a single viewer activation. */
export interface ProviderRuntime
    extends Omit<ProviderViewRegistration, 'providerId'> {
    /** Native implementation; honored only with explicit native-modules and internal-view grants. */
    readonly native?: ProviderNativeDeclaration;
    /** Notification before showing this owner's retained document. */
    onPresent?(existing: boolean): void;
    /** Releases resources when the installed Provider is removed, replaced or the app closes. */
    dispose?(): void | Promise<void>;
}

/** Generic host capabilities passed to a Provider's declared runtime factory. */
export interface ProviderRuntimeContext {
    /** Validated installed owner; never chosen by a renderer request. */
    readonly providerId: string;
    /** Application presentation values, without other Providers' settings. */
    readonly application: {
        /** Reads current language, appearance and accelerator overrides. */
        get(): {
            /** Selected app language, or system. */ readonly locale: string;
            /** Effective app theme preference. */ readonly theme:
                | 'dark'
                | 'light';
            /** Configured accelerator overrides. */ readonly shortcuts: Readonly<
                Record<string, string>
            >;
        };
        /** Current operating-system locale. */
        systemLocale(): string;
        /** Dismisses the menu before an owner-controlled operation. */
        hideMenu(): void;
    };
    /** Reads and updates only this Provider's namespaced settings. */
    readonly settings: {
        /** Detached current values. */ get(): ProviderSettings;
        /** Merges a validated patch into this owner's values. */ update(
            patch: ProviderSettings,
        ): Promise<void>;
    };
    /** Owner data directory and opt-in legacy migration, requiring node-modules permission. */
    readonly storage: {
        /** Host-created directory belonging to this installed identity. */ readonly directory: string;
        /** Copies a legacy root file only when the destination does not exist. */ importLegacyFile(
            filename: string,
        ): Promise<void>;
        /** Reads selected obsolete preference keys retained for Provider-owned migration. */ readLegacyPreferences(
            keys: readonly string[],
        ): Readonly<Record<string, unknown>>;
    };
    /** Generic filesystem presentation facilities, requiring node-modules permission. */
    readonly files: {
        /** Queries standard operating-system directories. */
        standardDirectories(): readonly {
            /** Stable directory kind; the Provider owns labels. */ kind:
                | 'home'
                | 'desktop'
                | 'downloads'
                | 'videos'
                | 'documents';
            /** Absolute OS path. */ path: string;
        }[];
        /** Requests a bounded OS thumbnail; no Electron image object crosses the boundary. */
        thumbnail(
            path: string,
            width: number,
            height: number,
        ): Promise<string | undefined>;
    };
    /** Local surface capabilities; internal-view permission is checked on every call. */
    readonly localView: ProviderLocalViewHost;
    /** Checks whether this Provider owns the active viewer. */
    isActive(): boolean;
    /** Activates only this Provider. */
    activate(): Promise<void>;
}
