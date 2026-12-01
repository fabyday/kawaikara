import { PreferenceActionPolicy } from '../Types';

/** Defines the shared preference action policies constant. */
export const PREFERENCE_ACTION_POLICIES = {
    applicationLink: {
        save: 'none',
        completion: 'keep-open',
    },
    checkForUpdates: {
        save: 'none',
        completion: 'keep-open',
    },
    openLogDirectory: {
        save: 'none',
        completion: 'keep-open',
    },
    openDevTools: {
        save: 'before',
        completion: 'keep-open',
    },
} as const satisfies Record<string, PreferenceActionPolicy>;
