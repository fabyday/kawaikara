import type { ReleaseChannel } from './BuildConfig';
import type { ApplicationLinkId } from './IPC';

/**
 * Webpack replaces these identifiers at each use site. Use them directly in
 * build-only conditions; runtime aliases can prevent dead-branch elimination.
 * They are not process.env values and must be defined by standalone test builds.
 */
declare global {
    /** Dependency packages discovered through their Bundle manifests at startup. */
    const __KAWAIKARA_BUNDLED_PACKAGES__: readonly string[];
    /** External-app test transport and local fixtures; compiled out of Stable. */
    const __KAWAIKARA_EXTERNAL_APP_TESTING__: boolean;
    /** Isolated installation-test root; omitted from Stable artifacts. */
    const __KAWAIKARA_EXTERNAL_APP_INSTALL_TEST_ROOT__: string | null;
    /** Repository-local development rendezvous root; null and unused in Stable. */
    const __KAWAIKARA_EXTERNAL_APP_TEST_DIRECTORY__: string | null;
    /** Public project/community destinations resolved and validated during the build. */
    const __KAWAIKARA_SOCIAL_LINKS__: Readonly<
        Record<ApplicationLinkId, string>
    >;
    /** The immutable release/update channel selected by the packager. */
    const __KAWAIKARA_BUILD_CHANNEL__: ReleaseChannel;
    /** Whether this is an installable distribution rather than a local dev build. */
    const __KAWAIKARA_DISTRIBUTION_BUILD__: boolean;
    /** Public Discord application ID; an empty string disables Rich Presence. */
    const __KAWAIKARA_DISCORD_APP_ID__: string;
    /** Isolated update-test settings; always null in normal builds. */
    const __KAWAIKARA_UPDATE_TEST_PROFILE__: {
        /** Test-only application data root. */
        readonly stateRoot: string;
        /** Loopback feed retained across installer relaunches. */
        readonly feedUrl: string;
    } | null;
}
