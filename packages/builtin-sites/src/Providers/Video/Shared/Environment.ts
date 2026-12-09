import type { ProviderSettings } from '@kawaikara/site-api';
export type {
    VideoMessages,
    VideoBrowserMessages,
    VideoLibraryMessages,
    VideoLocalization as RendererMessages,
} from './Messages';
/** Theme values accepted by the Provider UI. */
export type AppTheme = 'dark' | 'light';
/** Locale selection accepted by the Provider. */
export type AppLocale = 'system' | 'en-US' | 'ko-KR' | 'ja-JP';
/** Only preferences consumed by the player, never the application preference object. */
export interface PreferenceState {
    /** UI theme. */ readonly appTheme: AppTheme;
    /** App language preference. */ readonly appLocale: AppLocale;
    /** User accelerator overrides. */ readonly shortcuts: Readonly<
        Record<string, string>
    >;
    /** Legacy values read during migration. */ readonly videoControlsLayout:
        | 'inline'
        | 'overlay';
    /** Legacy seek interval. */ readonly videoSeekSeconds: number;
    /** Legacy overlay timeout. */ readonly videoOverlayHideSeconds: number;
    /** Last player volume. */ readonly videoVolume: number;
    /** Namespaced Provider settings. */ readonly providerSettings: Readonly<
        Record<string, ProviderSettings>
    >;
}
/** Result from the host's generic presentation service. */
export interface PictureInPictureResult {
    /** Active presentation kind. */ readonly mode?: 'video' | 'window';
    /** Outcome of the request. */ readonly status:
        | 'entered'
        | 'exited'
        | 'no-video'
        | 'not-ready'
        | 'disabled'
        | 'unsupported'
        | 'failed';
}
