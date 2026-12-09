import type { AppMessages, PreferenceState } from '../../../../Common/IPC';

/** Performs the app locale options operation. */
export function appLocaleOptions(messages: AppMessages) {
    return [
        {
            label: messages.general.system,
            value: 'system',
        },
        {
            label: messages.general.korean,
            value: 'ko-KR',
        },
        {
            label: messages.general.english,
            value: 'en-US',
        },
        {
            label: messages.general.japanese,
            value: 'ja-JP',
        },
    ];
}

/** Performs the app theme options operation. */
export function appThemeOptions(messages: AppMessages) {
    return [
        {
            label: messages.general.darkTheme,
            value: 'dark',
        },
        {
            label: messages.general.lightTheme,
            value: 'light',
        },
    ];
}

/** Performs the dev tools mode options operation. */
export function devToolsModeOptions(messages: AppMessages) {
    return [
        {
            label: messages.development.devToolsPlacementDetach,
            value: 'detach',
        },
        {
            label: messages.development.devToolsPlacementUndocked,
            value: 'undocked',
        },
        {
            label: messages.development.devToolsPlacementRight,
            value: 'right',
        },
        {
            label: messages.development.devToolsPlacementBottom,
            value: 'bottom',
        },
        {
            label: messages.development.devToolsPlacementLeft,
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
