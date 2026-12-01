import { isRecord } from '../../../Common/Validation';
import {
    isResourceIdentifier,
    hasWindowsDrivePrefix,
} from '../../../Common/TextValidation';
import type {
    ProviderLocaleResource,
    SiteLocaleDescriptor,
} from '@kawaikara/site-api';
import path from 'node:path';

const LOCALE_DESCRIPTOR_FIELDS = new Set([
    'resource',
    'supportedLocales',
    'defaultLocale',
]);
const UNSAFE_PATH_SEGMENTS = new Set(['', '.', '..']);

/** Validates the provider locale descriptor. */
export function validateProviderLocaleDescriptor(
    value: unknown,
): SiteLocaleDescriptor | undefined {
    if (value === undefined) return undefined;
    const candidate = requireJsonObject(value, 'Provider locale descriptor');
    for (const key of Object.keys(candidate)) {
        if (!LOCALE_DESCRIPTOR_FIELDS.has(key)) {
            throw new Error(
                `Provider locale descriptor contains unknown field ${key}.`,
            );
        }
    }
    const resource =
        candidate.resource === undefined
            ? undefined
            : requireSafeRelativePath(
                  candidate.resource,
                  'Provider locale resource',
              );
    if (resource && !resource.toLowerCase().endsWith('.json')) {
        throw new Error('Provider locale resource must be a JSON file.');
    }
    return Object.freeze({
        resource,
        supportedLocales:
            candidate.supportedLocales === undefined
                ? []
                : validateStringArray(
                      candidate.supportedLocales,
                      'Provider supportedLocales',
                      40,
                  ),
        defaultLocale: optionalBoundedString(
            candidate.defaultLocale,
            'Provider defaultLocale',
            40,
        ),
    });
}

/** Validates the provider locale resource. */
export function validateProviderLocaleResource(
    value: unknown,
): ProviderLocaleResource {
    const candidate = requireJsonObject(value, 'Provider locale resource');
    const locales = Object.entries(candidate);
    if (locales.length === 0 || locales.length > 40) {
        throw new Error(
            'Provider locale resource must contain 1 to 40 locales.',
        );
    }
    return Object.freeze(
        Object.fromEntries(
            locales.map(([locale, messages]) => {
                if (!locale.trim() || locale.length > 40) {
                    throw new Error(
                        `Provider locale resource has invalid locale ${locale}.`,
                    );
                }
                return [locale, validateLocaleMessages(locale, messages)];
            }),
        ),
    );
}

function validateLocaleMessages(
    locale: string,
    value: unknown,
): Readonly<Record<string, string>> {
    const messages = Object.entries(
        requireJsonObject(value, `Provider locale ${locale}`),
    );
    if (messages.length === 0 || messages.length > 500) {
        throw new Error(
            `Provider locale ${locale} must contain 1 to 500 messages.`,
        );
    }
    return Object.freeze(
        Object.fromEntries(
            messages.map(([key, text]) => {
                if (!isResourceIdentifier(key)) {
                    throw new Error(
                        `Provider locale ${locale} has invalid message key ${key}.`,
                    );
                }
                return [
                    key,
                    requireBoundedString(
                        text,
                        `Provider locale message ${locale}.${key}`,
                        2_000,
                    ),
                ];
            }),
        ),
    );
}

/** Performs the require JSON object operation. */
export function requireJsonObject(
    value: unknown,
    label: string,
): Record<string, unknown> {
    if (!isRecord(value)) {
        throw new Error(`${label} must be a JSON object.`);
    }
    return value;
}

/** Validates the string array. */
export function validateStringArray(
    value: unknown,
    field: string,
    maxLength: number,
): readonly string[] {
    if (!Array.isArray(value)) throw new Error(`${field} must be an array.`);
    return Object.freeze(
        value.map((item) => requireBoundedString(item, field, maxLength)),
    );
}

/** Performs the require bounded string operation. */
export function requireBoundedString(
    value: unknown,
    field: string,
    maxLength: number,
): string {
    if (typeof value !== 'string')
        throw new Error(`${field} must be a string.`);
    const normalized = value.trim();
    if (!normalized || normalized.length > maxLength) {
        throw new Error(`${field} is empty or too long.`);
    }
    return normalized;
}

/** Performs the optional bounded string operation. */
export function optionalBoundedString(
    value: unknown,
    field: string,
    maxLength: number,
): string | undefined {
    return value === undefined
        ? undefined
        : requireBoundedString(value, field, maxLength);
}

/** Performs the require safe relative path operation. */
export function requireSafeRelativePath(value: unknown, field: string): string {
    const normalized = requireBoundedString(value, field, 300);
    const usesNonRelativeSyntax =
        normalized.includes('\\') ||
        path.posix.isAbsolute(normalized) ||
        hasWindowsDrivePrefix(normalized);
    if (usesNonRelativeSyntax) {
        throw new Error(`${field} must be a safe relative path.`);
    }
    if (
        normalized
            .split('/')
            .some((segment) => UNSAFE_PATH_SEGMENTS.has(segment))
    ) {
        throw new Error(`${field} must be a safe relative path.`);
    }
    return normalized;
}
