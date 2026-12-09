import {
    AbstractProvider,
    provider,
    type ProviderConstructor,
    type SiteContext,
} from '@kawaikara/site-api';

/**
 * Preserves a failed Provider's catalog entry so activation can display host-owned feedback.
 * @param reason - Captured module-loading failure or unsupported-platform explanation.
 * @returns A constructor with ordinary Provider metadata and a rejecting load operation.
 */
export function createUnavailableProvider(
    reason: unknown,
): ProviderConstructor {
    /** Delays the recorded failure until this Provider is selected. */
    class UnavailableProvider extends AbstractProvider {
        /** Receives the same scoped context as a working Provider. */
        constructor(context: SiteContext) {
            super(context);
        }
        /** Reports the captured failure through the normal activation lifecycle. */
        async load(): Promise<void> {
            throw reason instanceof Error ? reason : new Error(String(reason));
        }
    }
    return provider()(UnavailableProvider);
}
