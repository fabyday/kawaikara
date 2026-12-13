import type { PreferencePatch } from './IPC';
import { DEFAULT_APP_WINDOW } from './AppWindow';
import { DEFAULT_KAWAI_SHORTCUT_DELAY_SECONDS } from './KawaiShortcut';
import {
    DEFAULT_PICTURE_IN_PICTURE_PLACEMENT,
    DEFAULT_PICTURE_IN_PICTURE_PORTRAIT_SIZE,
    DEFAULT_PICTURE_IN_PICTURE_SIZE,
    DEFAULT_PICTURE_IN_PICTURE_SUBTITLE_SCALE,
} from './PictureInPicture';

/** Editable settings by tab. Profile records, installed bundles and runtime data stay intact. */
export const PREFERENCE_DEFAULTS = {
    general: {
        appWindow: DEFAULT_APP_WINDOW,
        graphicsMode: 'capture',
        openMenuOnStartup: false,
        defaultSiteId: 'kawaikara.youtube',
        appLocale: 'system',
        appTheme: 'dark',
        pictureInPicturePlacement: DEFAULT_PICTURE_IN_PICTURE_PLACEMENT,
        pictureInPicturePortraitSize: DEFAULT_PICTURE_IN_PICTURE_PORTRAIT_SIZE,
        pictureInPictureSize: DEFAULT_PICTURE_IN_PICTURE_SIZE,
        pictureInPictureSubtitleScale:
            DEFAULT_PICTURE_IN_PICTURE_SUBTITLE_SCALE,
        menuCategoryOrder: [],
        menuSiteOrder: [],
        logLevel: 'info',
        logSources: 'all',
    },
    profiles: {
        siteBrowserProfiles: {},
    },
    shortcuts: {
        shortcuts: {},
    },
    advanced: {
        kawaiShortcutEnabled: true,
        kawaiShortcutDelaySeconds: DEFAULT_KAWAI_SHORTCUT_DELAY_SECONDS,
        kawaiShortcutUnlimitedWait: false,
    },
    bundles: {
        providerSettings: {},
    },
    developer: {
        devToolsMode: 'detach',
        openDevToolsAutomatically: false,
        developmentMode: false,
        developmentInspectorEnabled: false,
        developmentInspectorPort: 9230,
    },
    'app-info': {
        automaticUpdates: false,
    },
} satisfies Record<string, PreferencePatch>;

export type PreferenceSection = keyof typeof PREFERENCE_DEFAULTS;
