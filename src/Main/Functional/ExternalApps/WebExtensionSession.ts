import type { WebExtensionAction } from '@kawaikara/site-api';
import { isObject } from '../../../Common/Validation';
import { isInlinePngIcon } from './ConnectionValidation';

/** One desktop-approved origin and operation scope. */
export interface Grant {
    /** Provider identity. */
    id: string;
    /** Scope fingerprint; additions invalidate previous consent. */
    key: string;
    /** Explicitly enabled operations. */
    actions: WebExtensionAction[];
    /** Provider-declared browser preference values. */
    settings: Record<string, boolean>;
}

/** Independent authorization for one browser installation/profile. */
export interface BrowserClient {
    /** The ID value. */
    id: string;
    /** The client value. */
    client: string;
    /** The instance value. */
    instance?: string;
    /** The token value. */
    token: string;
    /** The grants value. */
    grants: Grant[];
    /** Whether the revoked option is enabled. */
    revoked?: boolean;
    /** The extension value. */
    extension?: {
        /** The version value. */
        version: string;
        /** Whether the development option is enabled. */
        development: boolean;
        /** The browser value. */
        browser: string;
        /** The connection mode value. */
        connectionMode?: 'development' | 'production';
        /** The name value. */
        name?: string;
        /** The icon value. */
        icon?: string;
        /** The browser version value. */
        browserVersion?: string;
        /** The OS value. */
        os?: string;
        /** The OS version value. */
        osVersion?: string;
        /** The cpu value. */
        cpu?: string;
    };
}
/** Describes the bridge state contract. */
export interface BridgeState {
    /** The port value. */
    port: number;
    /** Whether the use development option is enabled. */
    useDevelopment?: boolean;
    /** The clients value. */
    clients: BrowserClient[];
}

/** Sanitizes optional extension presentation fields without granting authority. */
export function browserClientExtension(
    value: unknown,
    client: string,
): NonNullable<BrowserClient['extension']> {
    const details = isObject(value) ? value : {};
    return {
        connectionMode:
            details.development === true ? 'development' : 'production',
        ...Object.fromEntries(
            ['name', 'browserVersion', 'os', 'osVersion', 'cpu'].flatMap(
                (key) => {
                    const field = details[key];
                    return typeof field === 'string'
                        ? [[key, field.slice(0, 160)]]
                        : [];
                },
            ),
        ),
        ...(typeof details.icon === 'string' &&
        details.icon.length <= 13000 &&
        isInlinePngIcon(details.icon)
            ? { icon: details.icon }
            : {}),
        version:
            typeof details.version === 'string'
                ? details.version.slice(0, 64)
                : 'unknown',
        development:
            typeof details.buildDevelopment === 'boolean'
                ? details.buildDevelopment
                : details.development === true,
        browser: client.startsWith('moz-extension:') ? 'Firefox' : 'Chrome',
    };
}
