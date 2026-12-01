import { isProviderIdentifier } from '../../../Common/TextValidation';
import { isBoundedArray, isBoundedString } from '../../../Common/Validation';
import { isCredentialFreeHttpsUrl } from '../../../Common/UrlValidation';
import { createHash } from 'node:crypto';
import type { ExternalAppDescriptor } from '@kawaikara/site-api';

const PERMISSION_KINDS = new Set(['resource.url', 'cookies.read']);

/**
 * Validates and snapshots app declarations before displaying or persisting their authority.
 * @param value - App-owned data descriptor; executable adapter code is not loaded here.
 * @returns A detached declaration with unique bounded identities and exact HTTPS scopes.
 * @throws Unsupported schema/host operations, wildcard origins and undeclared action requirements.
 */
export function validateExternalAppDescriptor(
    value: ExternalAppDescriptor,
): ExternalAppDescriptor {
    const descriptor = structuredClone(value);
    if (
        descriptor.schemaVersion !== 1 ||
        !isDescriptorIdentifier(descriptor.id)
    ) {
        throw new Error('Invalid external app descriptor.');
    }
    if (!isBoundedString(descriptor.name, 200) || !descriptor.name) {
        throw new Error('Invalid external app descriptor.');
    }
    if (!isDescriptorIdentifier(descriptor.revision))
        throw new Error('Invalid external app descriptor.');
    if (
        !Array.isArray(descriptor.permissions) ||
        !Array.isArray(descriptor.actions)
    ) {
        throw new Error('Invalid external app descriptor.');
    }
    if (descriptor.permissions.length > 64 || descriptor.actions.length > 128) {
        throw new Error('Invalid external app descriptor.');
    }
    const permissions = new Set<string>();
    for (const permission of descriptor.permissions) {
        if (
            !isDescriptorIdentifier(permission.id) ||
            permissions.has(permission.id)
        ) {
            throw new Error('Invalid external app permission.');
        }
        if (
            !PERMISSION_KINDS.has(permission.kind) ||
            !isBoundedArray(permission.origins, 64, 1)
        ) {
            throw new Error('Invalid external app permission.');
        }
        for (const origin of permission.origins) {
            const url = new URL(origin);
            if (
                !isCredentialFreeHttpsUrl(url) ||
                url.hostname.includes('*') ||
                url.origin !== origin
            )
                throw new Error(
                    'External app permissions require exact HTTPS origins.',
                );
        }
        permissions.add(permission.id);
    }
    const actions = new Set<string>();
    for (const action of descriptor.actions) {
        if (!isDescriptorIdentifier(action.id) || actions.has(action.id))
            throw new Error('Invalid external app action.');
        if (
            !Array.isArray(action.permissions) ||
            action.permissions.some((id: string) => !permissions.has(id))
        ) {
            throw new Error('Invalid external app action.');
        }
        actions.add(action.id);
    }
    return descriptor;
}

/** Binds grants to the complete declaration, including optional permissions and action requirements. */
export function externalAppFingerprint(
    descriptor: ExternalAppDescriptor,
): string {
    return createHash('sha256')
        .update(JSON.stringify(descriptor))
        .digest('hex');
}

function isDescriptorIdentifier(value: unknown): value is string {
    return typeof value === 'string' && isProviderIdentifier(value);
}
