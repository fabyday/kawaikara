import type {
    ProviderConstructor,
    ProviderRuntime,
    ProviderRuntimeContext,
    SitePermission,
} from '@kawaikara/site-api';
import type { ProviderViewServices } from './ProviderViewServices';
import { approvedNativeDeclaration } from './NativeRuntimeHost';

/** Immutable authority captured from one installed Provider registration. */
export interface ProviderRuntimeSource {
    /** Changes on uninstall/replacement, even when the ID stays the same. */ readonly owner: object;
    /** Validated installed identity. */ readonly providerId: string;
    /** Intersection of Provider and Bundle grants. */ readonly permissions: readonly SitePermission[];
    /** Loader-owned directory used to resolve declared native dependencies. */ readonly resourceRoot?: string;
    /** Factory declared by the loaded Provider constructor. */
    readonly create: NonNullable<ProviderConstructor['createRuntime']>;
}
/** One initialization, including its cancellation and asynchronous cleanup ownership. */
interface RuntimeEntry {
    /** Installed source for this attempt. */ readonly source: ProviderRuntimeSource;
    /** Initialization shared by simultaneous panel/view/file requests. */ pending: Promise<ProviderViewServices>;
    /** Prevents late completion from publishing a retired runtime. */ retired: boolean;
    /** Published host registration, absent while initialization is in progress. */ service?: ProviderViewServices;
    /** Provider-owned cleanup invoked only once. */ runtime?: ProviderRuntime;
}

/**
 * Owns declared Provider runtimes, independent of application composition and concrete features.
 * @remarks Initialization is coalesced per registration. Replacement/removal revokes
 * capabilities before awaiting cleanup; a retired factory cannot publish late services.
 */
export class ProviderRuntimes {
    /** Installed entries, including pending factories. */
    private readonly entries = new Map<string, RuntimeEntry>();
    /** Serializes replacement behind the previous surface and resource teardown. */
    private readonly retiring = new Map<string, Promise<void>>();
    /** Rejects new work after application teardown. */
    private disposed = false;
    /** Supplies registry metadata, host capabilities and the synchronous surface catalog. */
    constructor(
        /** Reads current registration authority. */
        private readonly lookup: (
            id: string,
        ) => ProviderRuntimeSource | undefined,
        /** Builds only owner-scoped public capabilities. */
        private readonly context: (
            source: ProviderRuntimeSource,
            assertLive: () => void,
            assertReady: () => void,
        ) => Promise<ProviderRuntimeContext>,
        /** Live native surfaces read this catalog synchronously after initialization. */
        private readonly services: ProviderViewServices[],
        /** Invalidates a retained local document before retiring its implementation. */
        private readonly detach: (id: string) => Promise<void> = async () => {},
    ) {}

    /** Initializes only declared services; normal URL Providers need no runtime. */
    async ensure(id: string): Promise<ProviderViewServices | undefined> {
        if (this.disposed) throw new Error('Provider runtimes have closed.');
        const retirement = this.retiring.get(id);
        if (retirement) {
            await retirement;
            return this.ensure(id);
        }
        const source = this.lookup(id);
        const current = this.entries.get(id);
        if (
            current &&
            !current.retired &&
            current.source.owner === source?.owner
        )
            return current.pending;
        if (current) {
            await this.release(id);
            return this.ensure(id);
        }
        if (!source) return undefined;
        const entry: RuntimeEntry = {
            source,
            retired: false,
            pending: undefined!,
        };
        this.entries.set(id, entry);
        /** Every capability and published operation rechecks the installed owner. */
        const assertLive = () => {
            if (
                this.disposed ||
                entry.retired ||
                this.entries.get(id) !== entry ||
                this.lookup(id)?.owner !== source.owner
            )
                throw new Error('The Provider runtime has retired.');
        };
        entry.pending = Promise.resolve()
            .then(async () => {
                const context = await this.context(source, assertLive, () => {
                    assertLive();
                    if (!entry.service)
                        throw new Error(
                            'Activate the viewer only after runtime initialization.',
                        );
                });
                assertLive();
                const runtime = await source.create(context);
                entry.runtime = runtime;
                assertLive();
                if (
                    !runtime ||
                    typeof runtime !== 'object' ||
                    !runtime.methods ||
                    typeof runtime.methods !== 'object'
                )
                    throw new TypeError(
                        'Provider runtime methods are required.',
                    );
                const methods: ProviderViewServices['methods'] =
                    Object.fromEntries(
                        Object.entries(runtime.methods).map(
                            ([name, operation]) => {
                                if (
                                    !/^[a-zA-Z][a-zA-Z0-9.:-]{0,159}$/.test(
                                        name,
                                    ) ||
                                    typeof operation?.run !== 'function' ||
                                    (operation.audience !== undefined &&
                                        !['provider', 'panel', 'both'].includes(
                                            operation.audience,
                                        ))
                                )
                                    throw new TypeError(
                                        'Invalid Provider runtime operation.',
                                    );
                                return [
                                    name,
                                    {
                                        ...operation,
                                        /** Keeps asynchronous domain work bound to its original registration. */
                                        run: async (
                                            ...args: Parameters<
                                                typeof operation.run
                                            >
                                        ) => {
                                            assertLive();
                                            const result = await operation.run(
                                                ...args,
                                            );
                                            assertLive();
                                            return result;
                                        },
                                    },
                                ];
                            },
                        ),
                    );
                const service: ProviderViewServices = {
                    providerId: id,
                    permissions: source.permissions,
                    methods,
                    resourceRoot: source.resourceRoot,
                    native: runtime.native,
                    onPresent: (existing) => {
                        assertLive();
                        runtime.onPresent?.(existing);
                    },
                    openFiles: runtime.openFiles
                        ? async (action, paths) => {
                              assertLive();
                              const result = await runtime.openFiles!(
                                  action,
                                  paths,
                              );
                              assertLive();
                              return result;
                          }
                        : undefined,
                };
                approvedNativeDeclaration(service);
                assertLive();
                entry.service = service;
                this.services.push(service);
                return service;
            })
            .catch(async (error) => {
                entry.retired = true;
                const runtime = entry.runtime;
                entry.runtime = undefined;
                try {
                    await runtime?.dispose?.();
                } catch (cleanupError) {
                    throw new AggregateError(
                        [error, cleanupError],
                        'Provider initialization and cleanup failed.',
                    );
                } finally {
                    if (this.entries.get(id) === entry) this.entries.delete(id);
                }
                throw error;
            });
        return entry.pending;
    }

    /** Revokes access immediately, then releases the retained surface and Provider resources. */
    async release(id: string): Promise<void> {
        const retirement = this.retiring.get(id);
        if (retirement) return retirement;
        const entry = this.entries.get(id);
        if (!entry) return;
        entry.retired = true;
        this.entries.delete(id);
        if (entry.service) {
            const index = this.services.indexOf(entry.service);
            if (index >= 0) this.services.splice(index, 1);
        }
        const pending = Promise.resolve()
            .then(async () => {
                const failures: unknown[] = [];
                try {
                    await this.detach(id);
                } catch (error) {
                    failures.push(error);
                }
                await entry.pending.catch(() => undefined);
                const runtime = entry.runtime;
                entry.runtime = undefined;
                try {
                    await runtime?.dispose?.();
                } catch (error) {
                    failures.push(error);
                }
                if (failures.length)
                    throw new AggregateError(
                        failures,
                        'Provider retirement failed.',
                    );
            })
            .finally(() => {
                this.retiring.delete(id);
            });
        this.retiring.set(id, pending);
        return pending;
    }

    /** Stops all factories and drains cleanup without leaving other owners running after one failure. */
    async dispose(): Promise<void> {
        this.disposed = true;
        const results = await Promise.allSettled(
            [...new Set([...this.entries.keys(), ...this.retiring.keys()])].map(
                (id) => this.release(id),
            ),
        );
        const errors = results.flatMap((result) =>
            result.status === 'rejected' ? [result.reason] : [],
        );
        if (errors.length)
            throw new AggregateError(
                errors,
                'Provider runtime cleanup failed.',
            );
    }
}
