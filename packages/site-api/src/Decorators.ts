import type {
    ProviderConstructor,
    ProviderDecoratorMetadata,
    ProviderMetadata,
} from './Provider';
import type { PluginConstructor, PluginMetadata } from './Plugin';

/** Defines the shared provider metadata constant. */
const PROVIDER_METADATA = Symbol.for('@kawaikara/site-api/provider-metadata');
/** Defines the shared plugin metadata constant. */
const PLUGIN_METADATA = Symbol.for('@kawaikara/site-api/plugin-metadata');

/**
 * Mark a Provider constructor with a frozen copy of runtime metadata. Returns the
 * same constructor; it does not instantiate the Provider or grant manifest
 * permissions. The metadata property is non-writable and non-configurable.
 */
export function provider(metadata: ProviderDecoratorMetadata = {}) {
    return <T extends ProviderConstructor>(target: T): T => {
        Object.defineProperty(target, PROVIDER_METADATA, {
            configurable: false,
            enumerable: false,
            writable: false,
            value: Object.freeze({ ...metadata }),
        });

        return target;
    };
}

/**
 * Read the constructor metadata installed by @provider, or undefined when no
 * marker is found. Returns the stored object, not a mutable copy or
 * manifest-merged definition.
 */
export function getProviderMetadata(
    target: ProviderConstructor,
): ProviderDecoratorMetadata | undefined {
    return (target as unknown as Record<symbol, ProviderDecoratorMetadata>)[
        PROVIDER_METADATA
    ];
}

/**
 * Mark a Plugin constructor with immutable metadata and copied providerIds/panels
 * arrays. Throws for a blank Plugin id. Returns the same constructor without
 * activating it; the id must match the owning Plugin manifest.
 */
export function plugin(metadata: PluginMetadata) {
    return <T extends PluginConstructor>(target: T): T => {
        if (!metadata.id.trim()) {
            throw new Error('A plugin must have a non-empty id.');
        }

        Object.defineProperty(target, PLUGIN_METADATA, {
            configurable: false,
            enumerable: false,
            writable: false,
            value: Object.freeze({
                ...metadata,
                providerIds: metadata.providerIds
                    ? Object.freeze([...metadata.providerIds])
                    : undefined,
                panels: metadata.panels
                    ? Object.freeze([...metadata.panels])
                    : undefined,
            }),
        });

        return target;
    };
}

/**
 * Read the constructor metadata installed by @plugin, or undefined when no marker
 * is found. This lookup does not validate the manifest or activate the Plugin.
 */
export function getPluginMetadata(
    target: PluginConstructor,
): PluginMetadata | undefined {
    return (target as unknown as Record<symbol, PluginMetadata>)[
        PLUGIN_METADATA
    ];
}
