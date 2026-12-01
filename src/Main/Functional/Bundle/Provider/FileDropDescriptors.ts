import { isLiteralFileExtension } from '../../../../Common/TextValidation';
import type { ProviderMetadata } from '@kawaikara/site-api';
import { isRecord } from '../../../../Common/Validation';

/** Requires a bounded, nonempty list of distinct literal file extensions. */
function isFileExtensionList(value: unknown): boolean {
    if (!Array.isArray(value) || value.length === 0 || value.length > 100)
        return false;
    if (new Set(value).size !== value.length) return false;
    return value.every(
        (extension) =>
            typeof extension === 'string' && isLiteralFileExtension(extension),
    );
}

/** Restricts file-drop declarations to supported routing fields and the local video action. */
function isFileDropDeclaration(value: unknown): boolean {
    if (!isRecord(value)) return false;
    const hasSupportedFields = Object.keys(value).every((key) =>
        ['scope', 'extensions', 'action'].includes(key),
    );
    const opensLocalVideo =
        ['global', 'local'].includes(value.scope as string) &&
        value.action === 'open-local-video';
    return (
        hasSupportedFields &&
        opensLocalVideo &&
        isFileExtensionList(value.extensions)
    );
}

/** Rejects malformed or unsupported file-drop capabilities before Bundle commit. */
export function validateFileDropDescriptor(metadata: ProviderMetadata): void {
    if (metadata.fileDrop === undefined) return;
    if (
        !isFileDropDeclaration(metadata.fileDrop) ||
        !metadata.permissions?.includes('internal-view')
    ) {
        throw new Error(
            `Provider ${metadata.id} has invalid file-drop metadata or permissions.`,
        );
    }
}
