import type { AppMessages, PreferenceState } from '../../../../Common/IPC';

/** Performs the app locale options operation. */
export function appLocaleOptions(messages: AppMessages) {
    return [
        {
            label: messages.system,
            value: 'system',
        },
        {
            label: messages.korean,
            value: 'ko-KR',
        },
        {
            label: messages.english,
            value: 'en-US',
        },
        {
            label: messages.japanese,
            value: 'ja-JP',
        },
    ];
}

/** Performs the app theme options operation. */
export function appThemeOptions(messages: AppMessages) {
    return [
        {
            label: messages.darkTheme,
            value: 'dark',
        },
        {
            label: messages.lightTheme,
            value: 'light',
        },
    ];
}

/** Performs the dev tools mode options operation. */
export function devToolsModeOptions(messages: AppMessages) {
    return [
        {
            label: messages.devToolsPlacementDetach,
            value: 'detach',
        },
        {
            label: messages.devToolsPlacementUndocked,
            value: 'undocked',
        },
        {
            label: messages.devToolsPlacementRight,
            value: 'right',
        },
        {
            label: messages.devToolsPlacementBottom,
            value: 'bottom',
        },
        {
            label: messages.devToolsPlacementLeft,
            value: 'left',
        },
    ];
}

/** Performs the preferences equal operation. */
export function preferencesEqual(
    left: PreferenceState,
    right: PreferenceState,
): boolean {
    return JSON.stringify(left) === JSON.stringify(right);
}
