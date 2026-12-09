/** Host-owned resource declaration retained for one registered Provider panel. */
export interface ProviderPanelSource {
    /** Identity of the installed registration; replacement invalidates old frames. */
    readonly owner: object;
    /** Provider that owns resources and operations. */
    readonly providerId: string;
    /** Full descriptor identity from the menu catalog. */
    readonly panelId: string;
    /** Loader-resolved Provider directory. */
    readonly root: string;
    /** Declared relative HTML entry. */
    readonly entry: string;
}
