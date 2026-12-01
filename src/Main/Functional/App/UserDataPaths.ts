import path from 'node:path';
import { copyFile, mkdir } from 'node:fs/promises';
import {
    constants,
    existsSync,
    mkdirSync,
    readFileSync,
    readdirSync,
    renameSync,
    rmSync,
    unlinkSync,
    writeFileSync,
} from 'node:fs';
import { app } from 'electron';
import applicationIdentities from '../../../../config/application-identities.json';
import {
    supportsCustomDataLocation,
    readInstalledDataRoot,
    resolveDataRootSelection,
    writeInstalledDataRoot,
} from '../../Platform/Storage';
import type { ApplicationDataLocation } from '../../../Common/IPC';

/** Stores Electron's unmodified user data path for compatibility migration. */
const legacyUserDataPath = app.getPath('userData');
/** Whether this is a local or packaged development application. */
const isDevelopmentApplication =
    !__KAWAIKARA_DISTRIBUTION_BUILD__ &&
    __KAWAIKARA_UPDATE_TEST_PROFILE__ === null;
/** Stores the active application's display and storage identity. */
const applicationIdentity = isDevelopmentApplication
    ? applicationIdentities.dev
    : applicationIdentities[__KAWAIKARA_BUILD_CHANNEL__];

if (!__KAWAIKARA_UPDATE_TEST_PROFILE__)
    app.setName(applicationIdentity.productName);

/** Stores the user root path value. */
const defaultUserRootPath =
    __KAWAIKARA_UPDATE_TEST_PROFILE__?.stateRoot ??
    (isDevelopmentApplication && !app.isPackaged
        ? path.join(app.getAppPath(), 'tmp', 'kawaikara Dev')
        : path.join(app.getPath('appData'), applicationIdentity.productName));
/** Only packaged Windows apps consume installer preferences; local dev and tests stay isolated. */
const customUserRootPath =
    supportsCustomDataLocation() &&
    app.isPackaged &&
    !__KAWAIKARA_UPDATE_TEST_PROFILE__
        ? readInstalledDataRoot(
              app.getPath('appData'),
              applicationIdentity.appId,
              applicationIdentity.productName,
              process.execPath,
          )
        : undefined;
/** Keep Electron and app-owned data together under the user-selected root. */
const userRootPath = customUserRootPath ?? defaultUserRootPath;
/** Stores the pre-identity-split channel path when one could exist. */
const legacyChannelUserRootPath =
    !isDevelopmentApplication &&
    !__KAWAIKARA_UPDATE_TEST_PROFILE__ &&
    __KAWAIKARA_BUILD_CHANNEL__ !== 'stable'
        ? path.join(
              path.dirname(legacyUserDataPath),
              `${path.basename(legacyUserDataPath)} ${capitalize(__KAWAIKARA_BUILD_CHANNEL__)}`,
          )
        : null;
/** Stores the Electron data path value. */
const electronDataPath = path.join(userRootPath, 'Electron');
/** Stores the kawai data path value. */
const kawaiDataPath = path.join(userRootPath, 'KawaiData');
/** Stores the pending reset path value. */
const pendingResetPath = path.join(userRootPath, '.pending-data-reset');
/** Stores the configured value. */
let configured = false;

/** Main owns the capability; renderers must not infer it from a translated OS label. */
export function getApplicationDataLocation():
    | ApplicationDataLocation
    | undefined {
    if (!supportsCustomDataLocation()) return undefined;
    return {
        /** Root used by the currently running process. */
        currentPath: userRootPath,
        /** Standard storage location for this channel. */
        defaultPath: defaultUserRootPath,
        /** Local source and update fixtures must remain isolated. */
        canChange: app.isPackaged && !__KAWAIKARA_UPDATE_TEST_PROFILE__,
    };
}

/** Validates without changing the currently running profile. */
export function resolveApplicationDataLocation(input: string): string {
    if (!getApplicationDataLocation()?.canChange)
        throw new Error(
            'Data location changes require a packaged Windows application.',
        );
    return resolveDataRootSelection(
        input,
        applicationIdentity.productName,
        process.execPath,
        userRootPath,
    );
}

/** Save only the next-launch pointer; active sessions keep their original directory until shutdown. */
export async function saveApplicationDataLocation(
    input: string,
): Promise<void> {
    const selected = resolveApplicationDataLocation(input);
    await writeInstalledDataRoot(
        app.getPath('appData'),
        applicationIdentity.appId,
        selected,
        userRootPath,
        process.execPath,
    );
}

/** Defines the user data reset mode type. */
export type UserDataResetMode = 'cache' | 'application';

/** Defines the shared Electron cache directory names constant. */
const ELECTRON_CACHE_DIRECTORY_NAMES = new Set([
    'Cache',
    'CacheStorage',
    'Code Cache',
    'DawnCache',
    'DawnGraphiteCache',
    'DawnWebGPUCache',
    'GPUCache',
    'GrShaderCache',
    'ShaderCache',
]);

/** Performs the configure user data paths operation. */
export function configureUserDataPaths(): void {
    if (configured) return;
    migrateLegacyChannelRoot();
    applyPendingUserDataReset();
    mkdirSync(electronDataPath, { recursive: true });
    mkdirSync(kawaiDataPath, { recursive: true });
    configured = true;
    app.setPath('userData', electronDataPath);
    app.setPath('sessionData', electronDataPath);
}

/** Moves the former duplicated channel directory into its canonical namespace. */
function migrateLegacyChannelRoot(): void {
    if (
        !legacyChannelUserRootPath ||
        (customUserRootPath &&
            path.resolve(customUserRootPath) !==
                path.resolve(defaultUserRootPath)) ||
        path.resolve(legacyChannelUserRootPath) ===
            path.resolve(userRootPath) ||
        !existsSync(legacyChannelUserRootPath) ||
        existsSync(userRootPath)
    ) {
        return;
    }

    try {
        renameSync(legacyChannelUserRootPath, userRootPath);
    } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        // Another concurrently starting process may have completed the migration.
        if (code !== 'EEXIST' && code !== 'ENOTEMPTY') throw error;
    }
}

/**
 * Defers deletion until the next process starts, before Chromium, logging, or
 * PreferenceManager opens files beneath the data roots.
 */
export function requestUserDataReset(mode: UserDataResetMode): void {
    mkdirSync(userRootPath, { recursive: true });
    writeFileSync(pendingResetPath, mode, { encoding: 'utf8', mode: 0o600 });
}

/** Returns the kawai data path. */
export function getKawaiDataPath(...segments: readonly string[]): string {
    return path.join(kawaiDataPath, ...segments);
}

/** Returns the user data layout. */
export function getUserDataLayout(): {
    /** The user root value. */
    readonly userRoot: string;
    /** The Electron value. */
    readonly electron: string;
    /** The kawai data value. */
    readonly kawaiData: string;
} {
    return {
        /** The user root value. */
        userRoot: userRootPath,
        /** The Electron value. */
        electron: electronDataPath,
        /** The kawai data value. */
        kawaiData: kawaiDataPath,
    };
}

/** Initializes the user data layout. */
export async function initializeUserDataLayout(): Promise<void> {
    await Promise.all([
        mkdir(electronDataPath, { recursive: true }),
        mkdir(kawaiDataPath, { recursive: true }),
    ]);
    if (
        __KAWAIKARA_BUILD_CHANNEL__ === 'stable' &&
        !__KAWAIKARA_UPDATE_TEST_PROFILE__ &&
        (!customUserRootPath || customUserRootPath === defaultUserRootPath)
    ) {
        await Promise.all(
            ['preferences.json', 'video-library.json'].map((fileName) =>
                copyLegacyFileIfNeeded(
                    path.join(legacyUserDataPath, fileName),
                    path.join(kawaiDataPath, fileName),
                ),
            ),
        );
    }
}

/** Applies the pending user data reset. */
function applyPendingUserDataReset(): void {
    if (!existsSync(pendingResetPath)) return;

    let mode: string;
    try {
        mode = readFileSync(pendingResetPath, 'utf8').trim();
    } catch {
        return;
    }

    if (mode === 'application') {
        rmSync(electronDataPath, { force: true, recursive: true });
        rmSync(kawaiDataPath, { force: true, recursive: true });
        // Prevent the stable-channel compatibility migration from restoring data
        // that predates the split Electron/KawaiData layout.
        for (const fileName of ['preferences.json', 'video-library.json']) {
            const legacyPath = path.join(legacyUserDataPath, fileName);
            if (legacyPath !== path.join(kawaiDataPath, fileName)) {
                rmSync(legacyPath, { force: true });
            }
        }
    } else if (mode === 'cache') {
        removeElectronCacheDirectories(electronDataPath);
    }

    try {
        unlinkSync(pendingResetPath);
    } catch {
        // A completed reset must not fail startup only because its marker vanished.
    }
}

/** Removes the Electron cache directories. */
function removeElectronCacheDirectories(directoryPath: string): void {
    let entries;
    try {
        entries = readdirSync(directoryPath, { withFileTypes: true });
    } catch {
        return;
    }

    for (const entry of entries) {
        if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
        const entryPath = path.join(directoryPath, entry.name);
        if (ELECTRON_CACHE_DIRECTORY_NAMES.has(entry.name)) {
            rmSync(entryPath, { force: true, recursive: true });
            continue;
        }
        removeElectronCacheDirectories(entryPath);
    }
}

/** Performs the capitalize operation. */
function capitalize(value: string): string {
    return `${value.slice(0, 1).toUpperCase()}${value.slice(1)}`;
}

/** Copies the legacy file if needed. */
async function copyLegacyFileIfNeeded(
    sourcePath: string,
    destinationPath: string,
): Promise<void> {
    if (sourcePath === destinationPath) return;
    try {
        await copyFile(sourcePath, destinationPath, constants.COPYFILE_EXCL);
    } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code !== 'ENOENT' && code !== 'EEXIST') throw error;
    }
}
