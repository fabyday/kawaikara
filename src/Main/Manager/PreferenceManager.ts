import { isRecord } from '../../Common/Validation';
import path from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { PreferencePatch, PreferenceState } from '../../Common/IPC';
import {
    DEFAULT_PREFERENCES,
    mergeValidatedPreferences,
} from '../Functional/App/Preferences';

/** Coordinates preference behavior. */
export class PreferenceManager {
    /** The state value. */
    private state: PreferenceState = DEFAULT_PREFERENCES;
    /** Unknown old keys are retained privately until their owning Provider can migrate them. */
    private legacyValues: Record<string, unknown> = {};
    /** Reads detached obsolete values without exposing current app or other Provider settings. */
    readLegacyValues(
        keys: readonly string[],
    ): Readonly<Record<string, unknown>> {
        if (
            !Array.isArray(keys) ||
            keys.length > 64 ||
            keys.some((key) => typeof key !== 'string')
        )
            throw new TypeError('Invalid legacy preference keys.');
        return structuredClone(
            Object.fromEntries(
                keys
                    .filter((key) => Object.hasOwn(this.legacyValues, key))
                    .map((key) => [key, this.legacyValues[key]]),
            ),
        );
    }

    /** Serializes writes so installation can wait for a complete latest snapshot. */
    private pendingWrite: Promise<void> = Promise.resolve();

    /** Creates an instance of PreferenceManager. */
    constructor(
        /** The file path value. */
        private readonly filePath: string,
    ) {}

    /** Loads the operation. */
    async load(): Promise<void> {
        try {
            const raw = JSON.parse(
                await readFile(this.filePath, 'utf8'),
            ) as unknown;
            this.state = mergeValidatedPreferences(raw);
            this.legacyValues = isRecord(raw)
                ? Object.fromEntries(
                      Object.entries(raw).filter(
                          ([key]) => !Object.hasOwn(this.state, key),
                      ),
                  )
                : {};
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
                console.warn(
                    'Preferences could not be loaded; defaults are used.',
                    error,
                );
            }
        }
    }

    /** Returns the operation. */
    get(): PreferenceState {
        return {
            ...this.state,
            /** Return independent editable startup settings. */
            appWindow: { ...this.state.appWindow },
            /** Keep the saved closing position private from callers. */
            appWindowLastPosition: this.state.appWindowLastPosition
                ? { ...this.state.appWindowLastPosition }
                : undefined,
            pictureInPicturePlacement: {
                ...this.state.pictureInPicturePlacement,
                monitor: { ...this.state.pictureInPicturePlacement.monitor },
                ...(this.state.pictureInPicturePlacement.lastPlacement
                    ? {
                          lastPlacement: {
                              ...this.state.pictureInPicturePlacement
                                  .lastPlacement,
                          },
                      }
                    : {}),
            },
            pictureInPictureSize: { ...this.state.pictureInPictureSize },
            pictureInPicturePortraitSize: {
                ...this.state.pictureInPicturePortraitSize,
            },
            pluginLocales: { ...this.state.pluginLocales },
            siteLocales: { ...this.state.siteLocales },
            browserProfiles: this.state.browserProfiles.map((profile) => ({
                ...profile,
            })),
            siteBrowserProfiles: { ...this.state.siteBrowserProfiles },
            providerSettings: Object.fromEntries(
                Object.entries(this.state.providerSettings).map(
                    ([providerId, settings]) => [
                        providerId,
                        Object.fromEntries(
                            Object.entries(settings).map(([key, value]) => [
                                key,
                                Array.isArray(value)
                                    ? value.map((item) => ({ ...item }))
                                    : value,
                            ]),
                        ),
                    ],
                ),
            ),
            menuCategoryOrder: [...this.state.menuCategoryOrder],
            menuSiteOrder: [...this.state.menuSiteOrder],
            shortcuts: { ...this.state.shortcuts },
        };
    }

    /** Updates the operation. */
    async update(patch: unknown): Promise<PreferenceState> {
        if (!isRecord(patch)) {
            throw new TypeError('Preference update must be an object.');
        }
        this.state = mergeValidatedPreferences({
            ...this.state,
            ...(patch as PreferencePatch),
        });
        const snapshot = `${JSON.stringify({ ...this.legacyValues, ...this.state }, null, 2)}\n`;
        const write = this.pendingWrite
            .catch(() => undefined)
            .then(async () => {
                await mkdir(path.dirname(this.filePath), { recursive: true });
                await writeFile(this.filePath, snapshot, 'utf8');
            });
        this.pendingWrite = write;
        await write;
        return this.get();
    }

    /** Waits for all queued preference writes before the installer exits this process. */
    async flush(): Promise<void> {
        await this.pendingWrite;
    }
}
