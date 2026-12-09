import { loadBundleModule, validateProviderModules } from './BundleModules';
import { createUnavailableProvider } from './Provider/UnavailableProvider';
import {
    supportsProviderPlatform,
    validateProviderPlatforms,
} from './Provider/ProviderPlatforms';
import { isObject, isRecord } from '../../../Common/Validation';
import { isCredentialFreeHttpsUrl } from '../../../Common/UrlValidation';

import { hasWindowsDrivePrefix } from '../../../Common/TextValidation';
import { readJsonFile } from '../Files/JsonFile';
import { getLocaleMessages } from '../Localization/Locale';
import { app, net } from 'electron';
import {
    KAWAIKARA_MANIFEST_VERSION,
    KAWAIKARA_SITE_API_VERSION,
    defineBundle,
    definePlugin,
    defineProvider,
    type BundleBrowserProfileDescriptor,
    type BundleDefinition,
    type BundleLocaleDescriptor,
    type BundleManifest,
    type BundleUpdateDefinition,
    type BundleUpdateManifest,
    type BundleUpdateResolver,
    type PluginConstructor,
    type PluginDefinition,
    type PluginManifest,
    type ProviderConstructor,
    type ProviderDefinition,
    type ProviderManifest,
    type ProviderManifestDescriptors,
    type ProviderLocaleResource,
    type SitePermission,
} from '@kawaikara/site-api';
import extractZip from 'extract-zip';
import { lstat, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { AppLocale, BundleInfo } from '../../../Common/IPC';
import {
    optionalBoundedString,
    requireBoundedString,
    requireJsonObject as requireObject,
    requireSafeRelativePath,
    validateProviderLocaleDescriptor,
    validateProviderLocaleResource,
    validateStringArray,
} from './BundleValidation';

/** Defines the shared manifest name constant. */
const MANIFEST_NAME = 'manifest.json';
/** Defines the shared max archive bytes constant. */
export const MAX_ARCHIVE_BYTES = 32 * 1024 * 1024;
/** Defines the shared max extracted bytes constant. */
const MAX_EXTRACTED_BYTES = 96 * 1024 * 1024;
/** Defines the shared max archive entries constant. */
const MAX_ARCHIVE_ENTRIES = 1_024;
/** Defines the shared ID pattern constant. */
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
/** Defines the shared version pattern constant. */
const VERSION_PATTERN =
    /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
/** Defines the shared allowed permissions constant. */
const ALLOWED_PERMISSIONS = new Set<SitePermission>([
    'navigation',
    'internal-view',
    'node-modules',
    'native-modules',
    'plugin-view',
    'script-injection',
    'cookies',
    'network-interception',
    'external-browser',
    'web-extension',
]);
/** Describes the inspected plugin contract. */
export interface InspectedPlugin {
    /** The directory path value. */
    readonly directoryPath: string;
    /** The manifest value. */
    readonly manifest: PluginManifest;
}

/** Describes the inspected provider contract. */
export interface InspectedProvider {
    /** The directory path value. */
    readonly directoryPath: string;
    /** The manifest value. */
    readonly manifest: ProviderManifest;
    /** The localization value. */
    readonly localization?: ProviderLocaleResource;
    /** The plugins value. */
    readonly plugins: readonly InspectedPlugin[];
}

/** Describes the inspected bundle contract. */
export interface InspectedBundle {
    /** The root path value. */
    readonly rootPath: string;
    /** The manifest value. */
    readonly manifest: BundleManifest;
    /** The providers value. */
    readonly providers: readonly InspectedProvider[];
    /** The plugins value. */
    readonly plugins: readonly InspectedPlugin[];
    /** The permissions value. */
    readonly permissions: readonly SitePermission[];
}

/** Performs the extract archive operation. */
export async function extractArchive(
    archivePath: string,
    stagingPath: string,
): Promise<void> {
    let entryCount = 0;
    let extractedBytes = 0;
    await extractZip(archivePath, {
        dir: stagingPath,
        onEntry: (entry) => {
            validateArchiveEntryPath(entry.fileName);
            entryCount += 1;
            extractedBytes += entry.uncompressedSize;
            if (entryCount > MAX_ARCHIVE_ENTRIES) {
                throw new Error('The .kawai Bundle contains too many files.');
            }
            if (extractedBytes > MAX_EXTRACTED_BYTES) {
                throw new Error('The extracted Bundle may not exceed 96 MB.');
            }
            const mode = (entry.externalFileAttributes >> 16) & 0xffff;
            if ((mode & 0o170000) === 0o120000) {
                throw new Error(
                    '.kawai Bundles may not contain symbolic links.',
                );
            }
        },
    });
}

/** Validates the archive entry path. */
export function validateArchiveEntryPath(value: string): void {
    const message = `The .kawai Bundle contains an unsafe path: ${value}`;
    if (!value || value.includes('\\') || value.includes('\0'))
        throw new Error(message);
    if (value.startsWith('/') || hasWindowsDrivePrefix(value))
        throw new Error(message);
    const segments = value.split('/').filter(Boolean);
    if (segments.some((segment) => segment === '.' || segment === '..')) {
        throw new Error(`The .kawai Bundle contains an unsafe path: ${value}`);
    }
}

/** Finds the bundle root. */
export async function findBundleRoot(stagingPath: string): Promise<string> {
    if (await pathExists(path.join(stagingPath, MANIFEST_NAME))) {
        return stagingPath;
    }
    const entries = (
        await readdir(stagingPath, { withFileTypes: true })
    ).filter((entry) => entry.name !== '__MACOSX');
    if (entries.length !== 1 || !entries[0].isDirectory()) {
        throw new Error(
            'The .kawai Bundle must contain manifest.json at its root or in one top-level folder.',
        );
    }
    const nestedRoot = path.join(stagingPath, entries[0].name);
    if (!(await pathExists(path.join(nestedRoot, MANIFEST_NAME)))) {
        throw new Error('manifest.json is missing from the .kawai Bundle.');
    }
    return nestedRoot;
}

/** Reads the bundle manifest. */
export async function readBundleManifest(
    rootPath: string,
): Promise<BundleManifest> {
    const parsed = await readJson(path.join(rootPath, MANIFEST_NAME), 'Bundle');
    return validateBundleManifest(parsed);
}

/** Performs the inspect bundle operation. */
export async function inspectBundle(
    rootPath: string,
    manifest: BundleManifest,
): Promise<InspectedBundle> {
    if (manifest.update?.type === 'resolver') {
        await resolveOwnedEntry(
            rootPath,
            manifest.update.main,
            'Bundle update resolver',
        );
    }
    const providers: InspectedProvider[] = [];
    const providerIds = new Set<string>();
    const pluginIds = new Set<string>();

    for (const relativeDirectory of manifest.providers) {
        const directoryPath = await resolveOwnedDirectory(
            rootPath,
            relativeDirectory,
        );
        const providerManifest = validateProviderManifest(
            await readJson(path.join(directoryPath, MANIFEST_NAME), 'Provider'),
        );
        if (providerIds.has(providerManifest.id)) {
            throw new Error(`Duplicate Provider id ${providerManifest.id}.`);
        }
        providerIds.add(providerManifest.id);
        await resolveOwnedEntry(
            directoryPath,
            providerManifest.main,
            'Provider main',
        );
        const localeResource = providerManifest.descriptors.locale?.resource;
        const localization = localeResource
            ? validateProviderLocaleResource(
                  await readJson(
                      await resolveOwnedEntry(
                          directoryPath,
                          localeResource,
                          'Provider locale resource',
                      ),
                      'Provider locale resource',
                  ),
              )
            : undefined;
        const plugins: InspectedPlugin[] = [];
        for (const pluginDirectory of providerManifest.plugins ?? []) {
            const plugin = await inspectPlugin(directoryPath, pluginDirectory);
            if (pluginIds.has(plugin.manifest.id)) {
                throw new Error(`Duplicate Plugin id ${plugin.manifest.id}.`);
            }
            if (
                plugin.manifest.providerIds?.length &&
                !plugin.manifest.providerIds.includes(providerManifest.id)
            ) {
                throw new Error(
                    `Provider-owned Plugin ${plugin.manifest.id} excludes ${providerManifest.id}.`,
                );
            }
            pluginIds.add(plugin.manifest.id);
            plugins.push(plugin);
        }
        providers.push({
            directoryPath,
            manifest: providerManifest,
            localization,
            plugins,
        });
    }

    const plugins: InspectedPlugin[] = [];
    for (const relativeDirectory of manifest.plugins ?? []) {
        const plugin = await inspectPlugin(rootPath, relativeDirectory);
        if (pluginIds.has(plugin.manifest.id)) {
            throw new Error(`Duplicate Plugin id ${plugin.manifest.id}.`);
        }
        pluginIds.add(plugin.manifest.id);
        plugins.push(plugin);
    }

    const permissions = [...(manifest.permissions ?? [])];
    const grantedPermissions = new Set(permissions);
    for (const provider of providers) {
        for (const permission of provider.manifest.permissions ?? []) {
            if (!grantedPermissions.has(permission)) {
                throw new Error(
                    `Provider ${provider.manifest.id} requests ${permission}, ` +
                        'but the Bundle manifest does not grant it.',
                );
            }
        }
    }
    return {
        rootPath,
        manifest,
        providers,
        plugins,
        permissions,
    };
}

/** Performs the inspect plugin operation. */
export async function inspectPlugin(
    ownerPath: string,
    relativeDirectory: string,
): Promise<InspectedPlugin> {
    const directoryPath = await resolveOwnedDirectory(
        ownerPath,
        relativeDirectory,
    );
    const manifest = validatePluginManifest(
        await readJson(path.join(directoryPath, MANIFEST_NAME), 'Plugin'),
    );
    await resolveOwnedEntry(directoryPath, manifest.main, 'Plugin main');
    return {
        directoryPath,
        manifest,
    };
}

/** Loads the bundle definition. */
export function loadBundleDefinition(
    inspected: InspectedBundle,
): BundleDefinition {
    const providers = inspected.providers.map((provider) =>
        loadProviderDefinition(provider, inspected.rootPath),
    );
    return defineBundle({
        id: inspected.manifest.id,
        name: inspected.manifest.name,
        description: inspected.manifest.description,
        version: inspected.manifest.version,
        update: loadBundleUpdateDefinition(
            inspected.rootPath,
            inspected.manifest,
        ),
        updateUrl: inspected.manifest.updateUrl,
        apiVersion: KAWAIKARA_SITE_API_VERSION,
        permissions: inspected.manifest.permissions ?? [],
        locale: inspected.manifest.locale,
        browserProfiles: inspected.manifest.browserProfiles,
        providers,
        plugins: inspected.plugins.map((plugin) =>
            loadPluginDefinition(plugin, inspected.rootPath),
        ),
    });
}

/** Loads the bundle update definition. */
export function loadBundleUpdateDefinition(
    rootPath: string,
    manifest: BundleManifest,
): BundleUpdateDefinition | undefined {
    if (manifest.update?.type === 'archive') {
        return Object.freeze({
            type: 'archive',
            url: manifest.update.url,
        });
    }
    if (manifest.update?.type === 'resolver') {
        return Object.freeze({
            type: 'resolver',
            resolve: loadUpdateResolver(
                path.resolve(rootPath, manifest.update.main),
                rootPath,
            ),
        });
    }
    return manifest.updateUrl
        ? Object.freeze({
              type: 'archive',
              url: manifest.updateUrl,
          })
        : undefined;
}

/** Returns the bundle update definition. */
export function getBundleUpdateDefinition(
    bundle: BundleDefinition,
): BundleUpdateDefinition | undefined {
    return (
        bundle.update ??
        (bundle.updateUrl
            ? Object.freeze({ type: 'archive', url: bundle.updateUrl })
            : undefined)
    );
}

/** Loads the update resolver. */
export function loadUpdateResolver(
    entryPath: string,
    bundleRoot = path.dirname(entryPath),
): BundleUpdateResolver {
    const exported = loadBundleModule(entryPath, bundleRoot);
    if (typeof exported === 'function') return exported as BundleUpdateResolver;
    if (!isObject(exported)) {
        throw new Error('Bundle update resolver must export a function.');
    }
    const namespace = exported;
    const preferred =
        namespace.default ??
        namespace.resolveBundleUpdate ??
        namespace.resolveUpdate;
    if (typeof preferred !== 'function') {
        throw new Error(
            'Bundle update resolver must export default, resolveBundleUpdate, or resolveUpdate.',
        );
    }
    return preferred as BundleUpdateResolver;
}

/** Resolves the bundle update URL. */
export async function resolveBundleUpdateUrl(
    definition: BundleUpdateDefinition,
    currentVersion: string,
): Promise<string> {
    const value =
        definition.type === 'archive'
            ? definition.url
            : await definition.resolve({
                  currentVersion,
                  channel: __KAWAIKARA_BUILD_CHANNEL__,
                  platform: process.platform,
                  arch: process.arch,
              });
    return validateUpdateUrl(value, 'Bundle update URL')!;
}

/** Loads the provider definition. */
export function loadProviderDefinition(
    inspected: InspectedProvider,
    bundleRoot = inspected.directoryPath,
): ProviderDefinition {
    const entryPath = path.resolve(
        inspected.directoryPath,
        inspected.manifest.main,
    );
    let provider: ProviderConstructor;
    let plugins: PluginDefinition[] = [];
    if (!supportsProviderPlatform(inspected.manifest.platforms)) {
        provider = createUnavailableProvider(
            new Error(
                'This Provider does not support the current operating system.',
            ),
        );
    } else {
        try {
            provider = loadConstructor<ProviderConstructor>(
                entryPath,
                'provider',
                {
                    root: bundleRoot,
                    modules: inspected.manifest.modules,
                    permissions: inspected.manifest.permissions,
                },
            );
            plugins = inspected.plugins.map((plugin) =>
                loadPluginDefinition(plugin, bundleRoot),
            );
        } catch (error) {
            provider = createUnavailableProvider(error);
        }
    }
    return defineProvider({
        manifest: inspected.manifest,
        resourceRoot: inspected.directoryPath,
        provider,
        localization: inspected.localization,
        plugins,
    });
}

/** Loads the plugin definition. */
export function loadPluginDefinition(
    inspected: InspectedPlugin,
    bundleRoot = inspected.directoryPath,
): PluginDefinition {
    const entryPath = path.resolve(
        inspected.directoryPath,
        inspected.manifest.main,
    );
    const plugin = loadConstructor<PluginConstructor>(entryPath, 'plugin', {
        root: bundleRoot,
        permissions: [],
    });
    return definePlugin({
        manifest: inspected.manifest,
        plugin,
    });
}

/** Selects a Provider or Plugin constructor from a trusted installed Bundle entry. */
export function loadConstructor<
    T extends ProviderConstructor | PluginConstructor,
>(
    entryPath: string,
    namedExport: 'provider' | 'plugin',
    policy?: {
        /** Installed Bundle root. */ readonly root: string;
        /** Requested host modules. */ readonly modules?: readonly string[];
        /** Validated capability grants. */ readonly permissions: readonly SitePermission[];
    },
): T {
    const exported = policy
        ? loadBundleModule(
              entryPath,
              policy.root,
              policy.modules,
              policy.permissions,
          )
        : loadBundleModule(entryPath, path.dirname(entryPath));
    if (typeof exported === 'function') return exported as T;
    if (!isObject(exported)) {
        throw new Error(`${namedExport} main must export a constructor.`);
    }
    const namespace = exported;
    const preferred = namespace.default ?? namespace[namedExport];
    if (typeof preferred === 'function') return preferred as T;
    const constructors = Object.values(namespace).filter(
        (value) => typeof value === 'function',
    );
    if (constructors.length !== 1) {
        throw new Error(
            `${namedExport} main must export one constructor as default or ${namedExport}.`,
        );
    }
    return constructors[0] as T;
}

/** Validates the bundle manifest. */
export function validateBundleManifest(value: unknown): BundleManifest {
    const candidate = requireObject(value, 'Bundle manifest');
    validateManifestHeader(candidate, 'Bundle');
    const providers = validatePathArray(candidate.providers, 'providers', true);
    const plugins = validatePathArray(candidate.plugins, 'plugins', true);
    if (providers.length === 0 && plugins.length === 0) {
        throw new Error(
            'A Bundle must contain at least one Provider or Plugin.',
        );
    }
    const locale = validateLocale(candidate.locale);
    const browserProfiles = validateBrowserProfiles(candidate.browserProfiles);
    if (candidate.update !== undefined && candidate.updateUrl !== undefined) {
        throw new Error(
            'Bundle manifest must use either update or updateUrl, not both.',
        );
    }
    const update = validateBundleUpdateManifest(candidate.update);
    return Object.freeze({
        schemaVersion: KAWAIKARA_MANIFEST_VERSION,
        id: requireId(candidate.id, 'Bundle id'),
        name: requireBoundedString(candidate.name, 'Bundle name', 100),
        description: optionalBoundedString(
            candidate.description,
            'Bundle description',
            500,
        ),
        version: requireVersion(candidate.version, 'Bundle version'),
        update,
        updateUrl: validateUpdateUrl(candidate.updateUrl, 'Bundle updateUrl'),
        apiVersion: KAWAIKARA_SITE_API_VERSION,
        permissions: validatePermissions(candidate.permissions, true),
        providers,
        plugins,
        locale,
        browserProfiles,
    });
}

/** Validates the provider manifest. */
export function validateProviderManifest(value: unknown): ProviderManifest {
    const candidate = requireObject(value, 'Provider manifest');
    validateManifestHeader(candidate, 'Provider');
    return Object.freeze({
        schemaVersion: KAWAIKARA_MANIFEST_VERSION,
        id: requireId(candidate.id, 'Provider id'),
        name: requireBoundedString(candidate.name, 'Provider name', 100),
        description: optionalBoundedString(
            candidate.description,
            'Provider description',
            500,
        ),
        version: requireVersion(candidate.version, 'Provider version'),
        apiVersion: KAWAIKARA_SITE_API_VERSION,
        main: validateMain(candidate.main, 'Provider main'),
        platforms: validateProviderPlatforms(candidate.platforms),
        modules: validateProviderModules(candidate.modules),
        permissions: validatePermissions(candidate.permissions),
        descriptors: validateProviderManifestDescriptors(candidate.descriptors),
        plugins: validatePathArray(candidate.plugins, 'Provider plugins', true),
    });
}

/** Validates the provider manifest descriptors. */
export function validateProviderManifestDescriptors(
    value: unknown,
): ProviderManifestDescriptors {
    const candidate = requireObject(value, 'Provider descriptors');
    for (const forbidden of ['id', 'title', 'description', 'permissions']) {
        if (candidate[forbidden] !== undefined) {
            throw new Error(
                `Provider descriptors must not contain ${forbidden}; use the manifest field.`,
            );
        }
    }
    const allowed = new Set([
        'externalApps',
        'externalAppManifests',
        'fileDrop',
        'webExtension',
        'address',
        'menu',
        'shortcut',
        'shortFormVideo',
        'locale',
        'isolation',
        'pictureInPicture',
        'browserIdentity',
    ]);
    for (const key of Object.keys(candidate)) {
        if (!allowed.has(key)) {
            throw new Error(
                `Provider descriptors contains unknown field ${key}.`,
            );
        }
    }
    if (candidate.menu === undefined) {
        throw new Error('Provider descriptors must contain menu metadata.');
    }
    if (candidate.pictureInPicture !== undefined) {
        const pictureInPicture = candidate.pictureInPicture;
        const message =
            'Provider manifest pictureInPicture may only declare enabled; ' +
            'put selectors and page policy in @provider().';
        if (!isRecord(pictureInPicture)) throw new Error(message);
        if (Object.keys(pictureInPicture).some((key) => key !== 'enabled'))
            throw new Error(message);
        if (
            pictureInPicture.enabled !== undefined &&
            typeof pictureInPicture.enabled !== 'boolean'
        ) {
            throw new Error(message);
        }
    }
    return Object.freeze({
        ...candidate,
        locale: validateProviderLocaleDescriptor(candidate.locale),
    }) as ProviderManifestDescriptors;
}

/** Validates the plugin manifest. */
export function validatePluginManifest(value: unknown): PluginManifest {
    const candidate = requireObject(value, 'Plugin manifest');
    validateManifestHeader(candidate, 'Plugin');
    return Object.freeze({
        schemaVersion: KAWAIKARA_MANIFEST_VERSION,
        id: requireId(candidate.id, 'Plugin id'),
        name: requireBoundedString(candidate.name, 'Plugin name', 100),
        version: requireVersion(candidate.version, 'Plugin version'),
        apiVersion: KAWAIKARA_SITE_API_VERSION,
        main: validateMain(candidate.main, 'Plugin main'),
        providerIds: validateIdArray(
            candidate.providerIds,
            'Plugin providerIds',
        ),
    });
}

/** Validates the manifest header. */
export function validateManifestHeader(
    candidate: Record<string, unknown>,
    kind: string,
): void {
    if (candidate.schemaVersion !== KAWAIKARA_MANIFEST_VERSION) {
        throw new Error(`${kind} manifest schemaVersion must be 1.`);
    }
    if (candidate.apiVersion !== KAWAIKARA_SITE_API_VERSION) {
        throw new Error(
            `${kind} requires Site API ${String(candidate.apiVersion)}; this app supports 1.`,
        );
    }
}

/** Validates the main. */
export function validateMain(value: unknown, field: string): string {
    const main = requireSafeRelativePath(value, field);
    if (!/\.(?:cjs|js)$/i.test(main)) {
        throw new Error(`${field} must point to a CommonJS .cjs or .js file.`);
    }
    return main;
}

/** Validates the bundle update manifest. */
export function validateBundleUpdateManifest(
    value: unknown,
): BundleUpdateManifest | undefined {
    if (value === undefined) return undefined;
    const candidate = requireObject(value, 'Bundle update');
    if (candidate.type === 'archive') {
        return Object.freeze({
            type: 'archive',
            url: validateUpdateUrl(candidate.url, 'Bundle update URL')!,
        });
    }
    if (candidate.type === 'resolver') {
        return Object.freeze({
            type: 'resolver',
            main: validateMain(candidate.main, 'Bundle update resolver main'),
        });
    }
    throw new Error('Bundle update type must be archive or resolver.');
}

/** Validates the update URL. */
export function validateUpdateUrl(
    value: unknown,
    field = 'Bundle update URL',
): string | undefined {
    if (value === undefined) return undefined;
    const raw = requireBoundedString(value, field, 2_048);
    const url = new URL(raw);
    if (!isCredentialFreeHttpsUrl(url)) {
        throw new Error(`${field} must be a credential-free HTTPS URL.`);
    }
    return url.href;
}

/** Validates the permissions. */
export function validatePermissions(
    value: unknown,
    required = false,
): readonly SitePermission[] {
    if (value === undefined) {
        if (required) throw new Error('Provider permissions must be declared.');
        return [];
    }
    if (!Array.isArray(value))
        throw new Error('Provider permissions must be an array.');
    const permissions = value.map((permission) => {
        if (
            typeof permission !== 'string' ||
            !ALLOWED_PERMISSIONS.has(permission as SitePermission)
        ) {
            throw new Error(
                `Unknown Provider permission: ${String(permission)}`,
            );
        }
        return permission as SitePermission;
    });
    return Object.freeze([...new Set(permissions)]);
}

/** Validates the path array. */
export function validatePathArray(
    value: unknown,
    field: string,
    optional: boolean,
): readonly string[] {
    if (value === undefined && optional) return [];
    if (!Array.isArray(value) || (!optional && value.length === 0)) {
        throw new Error(
            `${field} must be ${optional ? 'an array' : 'a non-empty array'}.`,
        );
    }
    const values = value.map((item) => requireSafeRelativePath(item, field));
    if (new Set(values).size !== values.length) {
        throw new Error(`${field} contains duplicate directories.`);
    }
    return Object.freeze(values);
}

/** Validates the ID array. */
export function validateIdArray(
    value: unknown,
    field: string,
): readonly string[] {
    if (value === undefined) return [];
    if (!Array.isArray(value)) throw new Error(`${field} must be an array.`);
    const values = value.map((item) => requireId(item, field));
    return Object.freeze([...new Set(values)]);
}

/** Validates the locale. */
export function validateLocale(
    value: unknown,
): BundleLocaleDescriptor | undefined {
    if (value === undefined) return undefined;
    const candidate = requireObject(value, 'Bundle locale');
    const supportedLocales =
        candidate.supportedLocales === undefined
            ? []
            : validateStringArray(
                  candidate.supportedLocales,
                  'supportedLocales',
                  40,
              );
    const defaultLocale = optionalBoundedString(
        candidate.defaultLocale,
        'defaultLocale',
        40,
    );
    return Object.freeze({
        supportedLocales,
        defaultLocale,
    });
}

/** Validates the browser profiles. */
export function validateBrowserProfiles(
    value: unknown,
): readonly BundleBrowserProfileDescriptor[] | undefined {
    if (value === undefined) return undefined;
    if (!Array.isArray(value))
        throw new Error('browserProfiles must be an array.');
    const ids = new Set<string>();
    return Object.freeze(
        value.map((item) => {
            const candidate = requireObject(item, 'Browser profile');
            const id = requireId(candidate.id, 'Browser profile id');
            if (ids.has(id))
                throw new Error(`Duplicate browser profile id ${id}.`);
            ids.add(id);
            return Object.freeze({
                id,
                name: requireBoundedString(
                    candidate.name,
                    'Browser profile name',
                    80,
                ),
                description: optionalBoundedString(
                    candidate.description,
                    'Browser profile description',
                    300,
                ),
                persistent:
                    candidate.persistent === undefined
                        ? true
                        : requireBoolean(
                              candidate.persistent,
                              'Browser profile persistent',
                          ),
            });
        }),
    );
}

/** Reads the JSON. */
export async function readJson(
    filePath: string,
    label: string,
): Promise<unknown> {
    try {
        return await readJsonFile(filePath);
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            throw new Error(`${label} ${MANIFEST_NAME} is missing.`);
        }
        if (error instanceof SyntaxError) {
            throw new Error(`${label} ${MANIFEST_NAME} is not valid JSON.`);
        }
        throw error;
    }
}

/** Resolves the owned directory. */
export async function resolveOwnedDirectory(
    ownerPath: string,
    relativePath: string,
): Promise<string> {
    const resolvedOwner = await realpath(ownerPath);
    const candidate = path.resolve(resolvedOwner, relativePath);
    if (!isPathInside(resolvedOwner, candidate)) {
        throw new Error(
            `Directory ${relativePath} resolves outside its owner.`,
        );
    }
    const resolved = await realpath(candidate);
    if (!isPathInside(resolvedOwner, resolved)) {
        throw new Error(
            `Directory ${relativePath} resolves outside its owner.`,
        );
    }
    if (!(await lstat(resolved)).isDirectory()) {
        throw new Error(`${relativePath} is not a directory.`);
    }
    return resolved;
}

/** Resolves the owned entry. */
export async function resolveOwnedEntry(
    ownerPath: string,
    relativePath: string,
    label: string,
): Promise<string> {
    const resolvedOwner = await realpath(ownerPath);
    const candidate = path.resolve(resolvedOwner, relativePath);
    if (!isPathInside(resolvedOwner, candidate)) {
        throw new Error(`${label} resolves outside its directory.`);
    }
    const resolved = await realpath(candidate);
    if (
        !isPathInside(resolvedOwner, resolved) ||
        !(await lstat(resolved)).isFile()
    ) {
        throw new Error(`${label} is not a regular file inside its directory.`);
    }
    return resolved;
}

/** Validates the extracted tree. */
export async function validateExtractedTree(rootPath: string): Promise<void> {
    let entries = 0;
    let bytes = 0;
    /** Performs the visit operation. */
    const visit = async (directoryPath: string): Promise<void> => {
        for (const entry of await readdir(directoryPath, {
            withFileTypes: true,
        })) {
            const entryPath = path.join(directoryPath, entry.name);
            const entryStat = await lstat(entryPath);
            entries += 1;
            if (entries > MAX_ARCHIVE_ENTRIES) {
                throw new Error('The Bundle contains too many files.');
            }
            if (entryStat.isSymbolicLink()) {
                throw new Error('Bundles may not contain symbolic links.');
            }
            if (entryStat.isDirectory()) {
                await visit(entryPath);
            } else if (entryStat.isFile()) {
                bytes += entryStat.size;
                if (bytes > MAX_EXTRACTED_BYTES) {
                    throw new Error(
                        'The installed Bundle may not exceed 96 MB.',
                    );
                }
            } else {
                throw new Error(
                    'Bundles may contain only regular files and folders.',
                );
            }
        }
    };
    await visit(rootPath);
}

/** Creates the bundle info. */
export function createBundleInfo(
    bundle: BundleDefinition,
    source: BundleInfo['source'],
    status: BundleInfo['status'],
    permissions: readonly SitePermission[] = collectBundlePermissions(bundle),
): BundleInfo {
    return {
        id: bundle.id,
        name: bundle.name ?? bundle.id,
        description: bundle.description,
        version: bundle.version,
        updatable: Boolean(bundle.update ?? bundle.updateUrl),
        updateUrl: bundle.updateUrl,
        kind: 'bundle',
        source,
        status,
        providerCount: bundle.providers.length,
        pluginCount:
            bundle.plugins.length +
            bundle.providers.reduce(
                (total, provider) => total + provider.plugins.length,
                0,
            ),
        permissions,
    };
}

/** Creates the inspected info. */
export function createInspectedInfo(
    bundle: InspectedBundle,
    status: BundleInfo['status'],
    source: BundleInfo['source'],
): BundleInfo {
    return {
        id: bundle.manifest.id,
        name: bundle.manifest.name,
        description: bundle.manifest.description,
        version: bundle.manifest.version,
        updatable: Boolean(bundle.manifest.update ?? bundle.manifest.updateUrl),
        updateUrl: bundle.manifest.updateUrl,
        kind: 'bundle',
        source,
        status,
        providerCount: bundle.providers.length,
        pluginCount:
            bundle.plugins.length +
            bundle.providers.reduce(
                (total, provider) => total + provider.plugins.length,
                0,
            ),
        permissions: bundle.permissions,
    };
}

/** Collects the bundle permissions. */
export function collectBundlePermissions(
    bundle: BundleDefinition,
): readonly SitePermission[] {
    return [...bundle.permissions];
}

/** Performs the require ID operation. */
export function requireId(value: unknown, field: string): string {
    const id = requireBoundedString(value, field, 128);
    if (!ID_PATTERN.test(id)) {
        throw new Error(`${field} ${id} contains unsupported characters.`);
    }
    return id;
}

/** Performs the require version operation. */
export function requireVersion(value: unknown, field: string): string {
    const version = requireBoundedString(value, field, 80);
    if (!VERSION_PATTERN.test(version)) {
        throw new Error(`${field} ${version} is not valid SemVer.`);
    }
    return version;
}

/** Performs the compare sem ver operation. */
export function compareSemVer(left: string, right: string): number {
    /** Parses the operation. */
    const parse = (
        value: string,
    ): {
        readonly core: readonly number[];
        readonly prerelease: readonly string[];
    } => {
        const [withoutBuild] = value.split('+', 1);
        const separator = withoutBuild.indexOf('-');
        const core = (
            separator < 0 ? withoutBuild : withoutBuild.slice(0, separator)
        )
            .split('.')
            .map(Number);
        const prerelease =
            separator < 0 ? [] : withoutBuild.slice(separator + 1).split('.');
        return { core, prerelease };
    };
    const leftVersion = parse(left);
    const rightVersion = parse(right);
    for (let index = 0; index < 3; index += 1) {
        const difference = leftVersion.core[index] - rightVersion.core[index];
        if (difference) return Math.sign(difference);
    }
    if (!leftVersion.prerelease.length || !rightVersion.prerelease.length) {
        return (
            Number(!leftVersion.prerelease.length) -
            Number(!rightVersion.prerelease.length)
        );
    }
    const length = Math.max(
        leftVersion.prerelease.length,
        rightVersion.prerelease.length,
    );
    for (let index = 0; index < length; index += 1) {
        const leftPart = leftVersion.prerelease[index];
        const rightPart = rightVersion.prerelease[index];
        if (leftPart === undefined) return -1;
        if (rightPart === undefined) return 1;
        if (leftPart === rightPart) continue;
        const leftNumeric = isNumericVersionIdentifier(leftPart);
        const rightNumeric = isNumericVersionIdentifier(rightPart);
        if (leftNumeric && rightNumeric) {
            return Math.sign(Number(leftPart) - Number(rightPart));
        }
        if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
        return leftPart.localeCompare(rightPart);
    }
    return 0;
}

/** Performs the require boolean operation. */
export function requireBoolean(value: unknown, field: string): boolean {
    if (typeof value !== 'boolean')
        throw new Error(`${field} must be a boolean.`);
    return value;
}

/** Determines whether the path inside condition applies. */
export function isPathInside(rootPath: string, candidatePath: string): boolean {
    const relative = path.relative(rootPath, candidatePath);
    return (
        relative !== '' &&
        !relative.startsWith('..') &&
        !path.isAbsolute(relative)
    );
}

/** Performs the path exists operation. */
export async function pathExists(value: string): Promise<boolean> {
    try {
        await lstat(value);
        return true;
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
        throw error;
    }
}

/** Performs the download bundle archive operation. */
export async function downloadBundleArchive(
    url: string,
    destinationPath: string,
): Promise<void> {
    const response = await net.fetch(validateUpdateUrl(url)!, {
        redirect: 'follow',
    });
    const finalUrl = validateUpdateUrl(response.url);
    if (!finalUrl || !response.ok) {
        throw new Error(
            `Bundle update download failed with HTTP ${String(response.status)}.`,
        );
    }
    const declaredSize = Number(response.headers.get('content-length') ?? 0);
    if (Number.isFinite(declaredSize) && declaredSize > MAX_ARCHIVE_BYTES) {
        throw new Error('The Bundle update archive may not exceed 32 MB.');
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > MAX_ARCHIVE_BYTES) {
        throw new Error('The Bundle update archive may not exceed 32 MB.');
    }
    await writeFile(destinationPath, bytes, { flag: 'wx' });
}

/** Performs the to error message operation. */
export function toErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

/** Returns the install copy. */
export function getInstallCopy(locale: AppLocale): {
    /** The choose title value. */
    readonly chooseTitle: string;
    /** The confirm title value. */
    readonly confirmTitle: string;
    /** The confirm message value. */
    readonly confirmMessage: string;
    /** The confirm detail value. */
    readonly confirmDetail: string;
    /** The permissions heading value. */
    readonly permissionsHeading: string;
    /** The no permissions value. */
    readonly noPermissions: string;
    /** The deny value. */
    readonly deny: string;
    /** Whether the allow and install option is enabled. */
    readonly allowAndInstall: string;
} {
    return getLocaleMessages(locale, app.getLocale()).bundle.install;
}

/** Returns the bundle action copy. */
export function getBundleActionCopy(locale: AppLocale): {
    /** The update title value. */
    readonly updateTitle: string;
    /** The update message value. */
    readonly updateMessage: string;
    /** The remove title value. */
    readonly removeTitle: string;
    /** The remove message value. */
    readonly removeMessage: string;
    /** The restart detail value. */
    readonly restartDetail: string;
    /** Whether the cancel option is enabled. */
    readonly cancel: string;
    /** The update value. */
    readonly update: string;
    /** The remove value. */
    readonly remove: string;
} {
    return getLocaleMessages(locale, app.getLocale()).bundle.action;
}

/** Recognizes numeric prerelease identifiers for semantic-version ordering. */
function isNumericVersionIdentifier(value: string): boolean {
    return /^\d+$/.test(value);
}
