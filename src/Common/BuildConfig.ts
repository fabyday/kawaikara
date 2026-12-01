/** Defines the release channel type. */
export type ReleaseChannel = 'stable' | 'staging' | 'nightly';

/** Defines the shared update repositories constant. */
export const UPDATE_REPOSITORIES: Readonly<
    Record<
        ReleaseChannel,
        {
            /** The owner value. */
            readonly owner: string;
            /** The repo value. */
            readonly repo: string;
        }
    >
> = {
    stable: {
        owner: 'fabyday',
        repo: 'kawaikara',
    },
    staging: {
        owner: 'Kawaikara',
        repo: 'kawaikara-staging',
    },
    nightly: {
        owner: 'Kawaikara',
        repo: 'kawaikara-nightly',
    },
};

/** Determines whether the release channel condition applies. */
export function isReleaseChannel(value: unknown): value is ReleaseChannel {
    return ['stable', 'staging', 'nightly'].includes(String(value));
}

/** Performs the to updater channel operation. */
export function toUpdaterChannel(channel: ReleaseChannel): string {
    return channel === 'stable' ? 'latest' : channel;
}
