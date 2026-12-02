/**
 * A resource registration whose dispose() releases owned listeners, timers or
 * other handles. Implementations should tolerate repeated disposal.
 */
export interface Disposable {
    /**
     * Release resources owned by this registration. The concrete registration defines
     * whether release is synchronous and whether errors propagate.
     */
    dispose(): void;
}

/**
 * Owns a set of disposable resources. clear() releases current entries while
 * allowing reuse; dispose() permanently closes the store and makes later additions
 * dispose immediately.
 */
export class DisposableStore implements Disposable {
    /** The items value. */
    private readonly items = new Set<Disposable>();
    /** The disposed value. */
    private disposed = false;

    /**
     * Track a resource and return the same object. Adding after store disposal
     * releases it immediately. The Set deduplicates object identity; disposal errors
     * propagate to the caller.
     */
    add<T extends Disposable>(item: T): T {
        if (this.disposed) {
            item.dispose();
            return item;
        }

        this.items.add(item);
        return item;
    }

    /**
     * Dispose entries in insertion order, removing each attempted entry even if it
     * throws. A disposal exception stops this pass and propagates; remaining entries
     * stay tracked. The store remains open for reuse.
     */
    clear(): void {
        for (const item of this.items) {
            try {
                item.dispose();
            } finally {
                this.items.delete(item);
            }
        }
    }

    /**
     * Permanently mark this store disposed, then clear its resources. Repeated calls
     * return immediately. If a child throws, later children are not retried by another
     * dispose(); handle child cleanup failures where the resources are implemented.
     */
    dispose(): void {
        if (this.disposed) {
            return;
        }

        this.disposed = true;
        this.clear();
    }
}
