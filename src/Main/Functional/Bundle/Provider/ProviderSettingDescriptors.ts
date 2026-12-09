import { isBoundedArray, isObject } from '../../../../Common/Validation';
import type {
    ProviderMetadata,
    ProviderSettingCategoryDescriptor,
    ProviderSettingDescriptor,
} from '@kawaikara/site-api';
import { requireDescriptorId, validateLocalizedText } from './DescriptorText';

const SETTING_TYPES: ReadonlySet<unknown> = new Set([
    'boolean',
    'item-list',
    'select',
    'number',
]);

/** Validates declarations in source order and indexes types for short-form capability references. */
export function validateProviderSettingDescriptors(
    metadata: ProviderMetadata,
): Map<string, ProviderSettingDescriptor['type']> {
    const settingTypes = new Map<string, ProviderSettingDescriptor['type']>();
    if (
        metadata.settings?.categories !== undefined &&
        !Array.isArray(metadata.settings.categories)
    ) {
        throw new Error(
            `Provider ${metadata.id} has invalid setting categories.`,
        );
    }
    const categories: readonly ProviderSettingCategoryDescriptor[] =
        metadata.settings?.categories ?? [];
    if (categories.length > 32) {
        throw new Error(
            `Provider ${metadata.id} declares too many setting categories.`,
        );
    }
    const categoryIds = new Set<string>();
    for (const category of categories) {
        if (!isObject(category) || typeof category.id !== 'string') {
            throw new Error(
                `Provider ${metadata.id} has an invalid setting category.`,
            );
        }
        if (!isBoundedArray(category.settings, 64)) {
            throw new Error(
                `Provider ${metadata.id} has an invalid setting category.`,
            );
        }
        requireDescriptorId(category.id, `${metadata.id} setting category`);
        if (categoryIds.has(category.id)) {
            throw new Error(
                `Provider ${metadata.id} repeats setting category ${category.id}.`,
            );
        }
        categoryIds.add(category.id);
        validateLocalizedText(
            category.title,
            `${metadata.id} setting category title`,
        );
        if (category.description) {
            validateLocalizedText(
                category.description,
                `${metadata.id} setting category description`,
            );
        }
        for (const setting of category.settings) {
            validateSettingDescriptor(metadata.id, setting, settingTypes);
            settingTypes.set(setting.key, setting.type);
        }
    }

    for (const category of categories)
        for (const setting of category.settings) {
            const condition = setting.enabledWhen;
            if (
                condition &&
                (!isObject(condition) ||
                    !settingTypes.has(condition.key) ||
                    condition.key === setting.key ||
                    !['boolean', 'number', 'string'].includes(
                        typeof condition.equals,
                    ))
            )
                throw new Error(
                    `Provider ${metadata.id} has an invalid setting condition.`,
                );
        }
    return settingTypes;
}

function validateSettingDescriptor(
    providerId: string,
    setting: ProviderSettingDescriptor,
    settingTypes: ReadonlyMap<string, ProviderSettingDescriptor['type']>,
): void {
    if (!isObject(setting) || typeof setting.key !== 'string') {
        throw new Error(`Provider ${providerId} has an invalid setting.`);
    }
    const key = setting.key;
    requireDescriptorId(key, `${providerId} setting`);
    if (settingTypes.has(setting.key)) {
        throw new Error(`Provider ${providerId} repeats setting key ${key}.`);
    }
    if (!SETTING_TYPES.has(setting.type)) {
        throw new Error(
            `Provider ${providerId} uses an unsupported setting control.`,
        );
    }
    if (
        setting.type === 'boolean' &&
        typeof setting.defaultValue !== 'boolean'
    ) {
        throw new Error(
            `Provider ${providerId} setting ${key} needs a boolean default.`,
        );
    }
    if (
        setting.type !== 'item-list' &&
        setting.reloadOnChange !== undefined &&
        typeof setting.reloadOnChange !== 'boolean'
    ) {
        throw new Error(
            `Provider ${providerId} setting ${key} needs a boolean reloadOnChange.`,
        );
    }
    validateLocalizedText(setting.title, `${providerId} setting title`);
    if (setting.type === 'select') validateSelectOptions(providerId, setting);
    if (setting.type === 'number') {
        if (
            ![setting.min, setting.max, setting.defaultValue].every(
                Number.isFinite,
            ) ||
            setting.min > setting.max ||
            setting.defaultValue < setting.min ||
            setting.defaultValue > setting.max ||
            (setting.step !== undefined &&
                (!Number.isFinite(setting.step) || setting.step <= 0))
        )
            throw new Error(
                `Provider ${providerId} has an invalid numeric setting.`,
            );
        if (setting.unit)
            validateLocalizedText(setting.unit, `${providerId} setting unit`);
    }
    if (setting.description) {
        validateLocalizedText(
            setting.description,
            `${providerId} setting description`,
        );
    }
    if (setting.type === 'item-list' && setting.emptyText) {
        validateLocalizedText(
            setting.emptyText,
            `${providerId} empty-list text`,
        );
    }
}

function validateSelectOptions(
    providerId: string,
    setting: ProviderSettingDescriptor & {
        /** Discriminant selected by the caller before reading options. */ type: 'select';
    },
): void {
    if (
        setting.presentation !== undefined &&
        !['select', 'radio'].includes(setting.presentation)
    )
        throw new Error(
            `Provider ${providerId} has an invalid select presentation.`,
        );
    if (!isBoundedArray(setting.options, 64, 1)) {
        throw new Error(
            `Provider ${providerId} has an invalid select setting.`,
        );
    }
    if (
        !setting.options.some(
            (option) => option.value === setting.defaultValue,
        ) ||
        new Set(setting.options.map((option) => option.value)).size !==
            setting.options.length
    ) {
        throw new Error(
            `Provider ${providerId} has an invalid select setting.`,
        );
    }
    for (const option of setting.options) {
        if (option.description)
            validateLocalizedText(
                option.description,
                `${providerId} option description`,
            );
        requireDescriptorId(option.value, `${providerId} select option`);
        validateLocalizedText(
            option.label,
            `${providerId} select option label`,
        );
    }
}
