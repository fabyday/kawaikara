import {
    hasHttpsScheme,
    isProviderIdentifier,
} from '../../../Common/TextValidation';
import { isFiniteNumber, isRecord } from '../../../Common/Validation';
import type {
    PreferenceState,
    ProviderSettingValue,
} from '../../../Common/IPC';

/** Restores bounded Provider settings, discarding invalid values and empty providers. */
export function validateProviderSettings(
    value: unknown,
): PreferenceState['providerSettings'] {
    if (!isRecord(value)) return {};
    const providers: Record<string, Record<string, ProviderSettingValue>> = {};
    for (const [providerId, rawSettings] of Object.entries(value).slice(
        0,
        200,
    )) {
        if (!isProviderIdentifier(providerId) || !isRecord(rawSettings))
            continue;
        const settings: Record<string, ProviderSettingValue> = {};
        for (const [key, rawValue] of Object.entries(rawSettings).slice(
            0,
            100,
        )) {
            if (!isProviderIdentifier(key)) continue;
            const setting = normalizeSettingValue(rawValue);
            if (setting !== undefined) {
                settings[key] = setting;
            }
        }
        if (Object.keys(settings).length > 0) {
            providers[providerId] = settings;
        }
    }
    return providers;
}

function normalizeSettingValue(
    value: unknown,
): ProviderSettingValue | undefined {
    switch (typeof value) {
        case 'boolean':
        case 'string':
            return value;
        case 'number':
            return isFiniteNumber(value) ? value : undefined;
        case 'object':
            if (value === null) return null;
            if (Array.isArray(value)) return normalizeSettingList(value);
            return undefined;
        default:
            return undefined;
    }
}

function normalizeSettingList(value: readonly unknown[]): ProviderSettingValue {
    const seen = new Set<string>();
    return value
        .flatMap((item) => {
            if (!isRecord(item)) return [];
            const id = typeof item.id === 'string' ? item.id.trim() : '';
            const label =
                typeof item.label === 'string' ? item.label.trim() : '';
            const description =
                typeof item.description === 'string'
                    ? item.description.trim().slice(0, 160)
                    : undefined;
            const imageUrl =
                typeof item.imageUrl === 'string' &&
                hasHttpsScheme(item.imageUrl)
                    ? item.imageUrl.slice(0, 2_048)
                    : undefined;
            if (!id || id.length > 256 || seen.has(id)) return [];
            seen.add(id);
            return [
                {
                    id,
                    label: (label || id).slice(0, 160),
                    description,
                    imageUrl,
                },
            ];
        })
        .slice(0, 500);
}
