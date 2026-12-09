import {
    ShortcutKey,
    ShortcutModifier,
    type SiteActionShortcutDescriptor,
} from '@kawaikara/site-api';

/** Defines the shared default video seek seconds constant. */
export const DEFAULT_VIDEO_SEEK_SECONDS = 10;
/** Defines the shared min video seek seconds constant. */
export const MIN_VIDEO_SEEK_SECONDS = 1;
/** Defines the shared max video seek seconds constant. */
export const MAX_VIDEO_SEEK_SECONDS = 3600;

/** Defines the shared video shortcuts constant. */
export const VIDEO_SHORTCUTS = [
    {
        id: 'video.frame-backward',
        action: 'frame-backward',
        title: '%shortcuts.frame-backward%',
        target: 'renderer',
        defaultKey: ShortcutKey.Comma,
    },
    {
        id: 'video.frame-forward',
        action: 'frame-forward',
        title: '%shortcuts.frame-forward%',
        target: 'renderer',
        defaultKey: ShortcutKey.Period,
    },
    {
        id: 'video.seek-backward',
        action: 'seek-backward',
        title: '%shortcuts.seek-backward%',
        target: 'renderer',
        modifierVariants: [ShortcutModifier.Control, ShortcutModifier.Alt],
        defaultKey: ShortcutKey.Left,
    },
    {
        id: 'video.seek-forward',
        action: 'seek-forward',
        title: '%shortcuts.seek-forward%',
        target: 'renderer',
        modifierVariants: [ShortcutModifier.Control, ShortcutModifier.Alt],
        defaultKey: ShortcutKey.Right,
    },
] as const satisfies readonly SiteActionShortcutDescriptor[];

/** Defines the video shortcut ID type. */
export type VideoShortcutId = (typeof VIDEO_SHORTCUTS)[number]['id'];
