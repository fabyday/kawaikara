import type {
    ProviderViewRegistration,
    ProviderNativeDeclaration,
    SitePermission,
} from '@kawaikara/site-api';
export type { ProviderViewCall, ProviderViewMethod } from '@kawaikara/site-api';
/** Host-approved runtime registration; native code requires an explicit grant. */
export interface ProviderViewServices extends ProviderViewRegistration {
    /** Loader-owned directory for resolving declared native dependencies. */
    readonly resourceRoot?: string;
    /** Permissions verified against the installed Provider and Bundle. */
    readonly permissions?: readonly SitePermission[];
    /** Provider-specific preparation before showing its retained document. */
    readonly onPresent?: (existing: boolean) => void;
    /** Module-owned runtime, absent for ordinary sandboxed HTML. */
    readonly native?: ProviderNativeDeclaration;
}
