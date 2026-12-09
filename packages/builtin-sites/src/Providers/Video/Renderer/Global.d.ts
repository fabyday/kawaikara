import type { ProviderViewClient } from '@kawaikara/site-api';
/** Public host capabilities available to Provider documents. */
declare global {
    /** Local document global scope. */
    interface Window {
        /** Host-scoped public client; no application IPC surface is exposed. */
        readonly kawaikaraProvider: ProviderViewClient;
    }
}
export {};
