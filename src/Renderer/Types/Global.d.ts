import type { KawaikaraRendererApi } from '../../Common/IPC';
import type { ProviderViewClient } from '@kawaikara/site-api';

/** Groups the global declarations. */
declare global {
    /** Describes the window contract. */
    interface Window {
        /** The Kawaikara value. */
        kawaikara: KawaikaraRendererApi;
        /** The Kawaikara video value. */
        kawaikaraProvider: ProviderViewClient;
    }
}

export {};
