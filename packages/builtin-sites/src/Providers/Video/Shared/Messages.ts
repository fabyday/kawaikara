import catalog from '../locale.json';

/** A section inferred from the Provider-owned English resource; translations share its keys. */
type Section<P extends string> = {
    readonly [K in keyof (typeof catalog)['en-US'] as K extends `${P}.${infer Name}`
        ? Name
        : never]: string;
};
/** Player controls and errors owned by this Provider. */
export type VideoMessages = Section<'video'>;
/** Folder browser copy owned by this Provider. */
export type VideoBrowserMessages = Section<'videoBrowser'>;
/** Library panel copy owned by this Provider. */
export type VideoLibraryMessages = Section<'videoLibrary'>;
/** Localized player sections, independent of application IPC. */
export interface VideoLocalization {
    /** Effective locale. */ readonly locale: string;
    /** Playback controls. */ readonly video: VideoMessages;
    /** File navigation. */ readonly videoBrowser: VideoBrowserMessages;
    /** Library entries. */ readonly videoLibrary: VideoLibraryMessages;
    /** OS folder names. */ readonly standardLocations: Section<'standardLocations'>;
}
/** Selects Provider text with English fallback, without importing the application's catalog. */
export function getVideoMessages(locale: string): VideoLocalization {
    const selected = locale.toLowerCase().startsWith('ko')
        ? 'ko-KR'
        : locale.toLowerCase().startsWith('ja')
          ? 'ja-JP'
          : 'en-US';
    const messages = { ...catalog['en-US'], ...catalog[selected] };
    /** Reads a typed section from this Provider's flat locale resource. */
    const section = <P extends string>(prefix: P): Section<P> =>
        Object.fromEntries(
            Object.entries(messages)
                .filter(([key]) => key.startsWith(prefix + '.'))
                .map(([key, value]) => [key.slice(prefix.length + 1), value]),
        ) as Section<P>;
    return {
        locale: selected,
        video: section('video'),
        videoBrowser: section('videoBrowser'),
        videoLibrary: section('videoLibrary'),
        standardLocations: section('standardLocations'),
    };
}
