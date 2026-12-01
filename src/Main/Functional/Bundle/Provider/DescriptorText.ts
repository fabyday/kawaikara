import type { ProviderLocalizedText } from '@kawaikara/site-api';
import { isProviderIdentifier } from '../../../../Common/TextValidation';
import { isRecord, isNonBlankString } from '../../../../Common/Validation';

/** Requires the shared Provider/Plugin descriptor identifier syntax without coercion. */
export function requireDescriptorId(value: string, label: string): void {
    if (typeof value !== 'string' || !isProviderIdentifier(value)) {
        throw new Error(`${label} has invalid id ${value}.`);
    }
}

/** Validates the localized text. */
export function validateLocalizedText(
    value: ProviderLocalizedText,
    label: string,
): void {
    if (typeof value === 'string') {
        if (!value.trim() || value.length > 500)
            throw new Error(`${label} is invalid.`);
        return;
    }
    if (!isRecord(value)) {
        throw new Error(`${label} is invalid.`);
    }
    const entries = Object.entries(value);
    if (
        entries.length === 0 ||
        entries.length > 20 ||
        entries.some(
            ([locale, text]) => !locale.trim() || !isNonBlankString(text, 500),
        )
    ) {
        throw new Error(`${label} is invalid.`);
    }
}
