import { ApplicationInfoControl } from '../../../Component/ApplicationInfoControl';
import type {
    LogViewerMessages,
    ApplicationInfo,
    ApplicationLinkId,
    ApplicationUpdateCheckResult,
    AppMessages,
    DeveloperYouTubeStatus,
    PreferencePatch,
    PreferenceState,
} from '../../../../Common/IPC';
import { Button, Flex, Head, Stack, Switch, Text } from '@kawaikara/kawai-ui';
import kawaikaraIcon from '../../../../../resources/icons/app-kawaikara.png';
import type { ReleaseChannel } from '../../../../Common/BuildConfig';

import { DeveloperLinks } from '../DeveloperLinks';

/** Performs the app info tab operation. */
export function AppInfoTab({
    appInfo,
    logViewerMessages,
    locale,
    checkingUpdates,
    developerYouTubeStatus,
    messages,
    preferences,
    saving,
    updateCheckResult,
    onCheckForUpdates,
    onOpenLogDirectory,
    onOpenLogViewer,
    onOpenLink,
    onUpdate,
}: {
    /** The app info value. */
    readonly appInfo?: ApplicationInfo;
    /** Shared information labels and resolved UI locale. */
    readonly logViewerMessages?: LogViewerMessages;
    /** The locale value. */
    readonly locale?: string;
    /** Whether the checking updates option is enabled. */
    readonly checkingUpdates: boolean;
    /** The developer you tube status value. */
    readonly developerYouTubeStatus?: DeveloperYouTubeStatus;
    /** The messages value. */
    readonly messages: AppMessages;
    /** The preferences value. */
    readonly preferences: PreferenceState;
    /** Whether the saving option is enabled. */
    readonly saving: boolean;
    /** The update check result value. */
    readonly updateCheckResult?: ApplicationUpdateCheckResult;
    /** Callback used to handle on check for updates. */
    readonly onCheckForUpdates: () => void | Promise<void>;
    /** Callback used to handle on open log directory. */
    readonly onOpenLogDirectory: () => void | Promise<void>;
    /** Callback used to handle on open log viewer. */
    readonly onOpenLogViewer: () => void;
    /** Callback used to handle on open link. */
    readonly onOpenLink: (id: ApplicationLinkId) => void | Promise<void>;
    /** Callback used to handle on update. */
    readonly onUpdate: (patch: PreferencePatch) => void;
}) {
    const updateStatus = getUpdateStatusMessage(messages, updateCheckResult);
    return (
        <Stack gap="lg">
            <div className="app-info-links">
                <DeveloperLinks
                    messages={messages.about}
                    youtubeStatus={developerYouTubeStatus}
                    onOpen={onOpenLink}
                />
            </div>
            {appInfo ? (
                <div className="app-info-card">
                    <Flex
                        className="app-info-title"
                        align="center"
                        justify="between"
                        gap="lg">
                        <Flex
                            className="app-info-identity"
                            align="center"
                            gap="sm">
                            <img
                                alt=""
                                className="app-info-icon"
                                src={kawaikaraIcon}
                            />
                            <Stack gap="xs">
                                <Head level={2} size="sm">
                                    {appInfo.name}
                                </Head>
                                <Text size="xs" tone="muted">
                                    {messages.about.appDescription}
                                </Text>
                            </Stack>
                        </Flex>
                        <Flex
                            className="app-info-actions"
                            align="center"
                            gap="sm">
                            <Switch
                                className="app-info-auto-update"
                                checked={preferences.automaticUpdates}
                                controlClassName="app-info-auto-update-control"
                                controlSize="sm"
                                disabled={saving}
                                label={messages.updates.automaticUpdates}
                                title={
                                    messages.updates.automaticUpdatesDescription
                                }
                                onCheckedChange={(automaticUpdates) =>
                                    onUpdate({
                                        automaticUpdates,
                                    })
                                }
                            />
                            {logViewerMessages && (
                                <ApplicationInfoControl
                                    metadata={appInfo.metadata}
                                    messages={logViewerMessages}
                                    locale={locale ?? 'en'}
                                    label={messages.about.appInfoDetails}
                                />
                            )}
                        </Flex>
                    </Flex>
                    <div className="app-release-panel">
                        <div className="app-release-row">
                            <Text size="xs" tone="muted">
                                {messages.about.channel}
                            </Text>
                            <div className="app-release-value">
                                <Text
                                    className="app-channel-fixed"
                                    weight="semibold">
                                    {getChannelLabel(
                                        messages,
                                        appInfo.buildChannel,
                                    )}
                                </Text>
                            </div>
                        </div>
                        <div className="app-release-row">
                            <Text size="xs" tone="muted">
                                {messages.about.version}
                            </Text>
                            <Flex
                                className="app-release-value"
                                align="center"
                                justify="between"
                                gap="sm">
                                <Text
                                    className="app-version-value"
                                    weight="semibold">
                                    {appInfo.version}
                                </Text>
                                <Button
                                    isLoading={checkingUpdates}
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => void onCheckForUpdates()}>
                                    {messages.updates.checkForUpdates}
                                </Button>
                            </Flex>
                        </div>
                    </div>
                    {checkingUpdates || updateStatus ? (
                        <Text
                            className={`app-update-status${updateCheckResult?.status === 'error' ? ' is-error' : ''}`}
                            size="xs"
                            tone={
                                updateCheckResult?.status === 'error'
                                    ? 'danger'
                                    : 'muted'
                            }>
                            {checkingUpdates
                                ? messages.updates.checkingForUpdates
                                : updateStatus}
                        </Text>
                    ) : null}
                    <InfoRow
                        label={messages.bundle.siteApi}
                        value={`v${String(appInfo.siteApiVersion)}`}
                    />
                    <InfoRow
                        label={messages.about.runtime}
                        value={`Electron ${appInfo.electronVersion} · Chrome ${appInfo.chromeVersion}`}
                    />
                    <InfoRow
                        label={messages.about.platform}
                        value={`${appInfo.platform} · ${appInfo.arch}`}
                    />
                    <Flex
                        className="app-log-row"
                        align="center"
                        justify="between"
                        gap="md">
                        <Stack gap="xs">
                            <Text size="sm">
                                {messages.logging.diagnosticLogs}
                            </Text>
                            <Text size="xs" tone="muted">
                                {messages.logging.diagnosticLogsDescription}
                            </Text>
                        </Stack>
                        <Flex
                            className="app-log-actions"
                            align="center"
                            justify="end"
                            gap="xs"
                            wrap>
                            <Button
                                size="sm"
                                variant="secondary"
                                onClick={onOpenLogViewer}>
                                {messages.logging.logViewer}
                            </Button>
                            <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => void onOpenLogDirectory()}>
                                {messages.logging.openLogDirectory}
                            </Button>
                        </Flex>
                    </Flex>
                </div>
            ) : null}
        </Stack>
    );
}

/** Returns the channel label. */
export function getChannelLabel(
    messages: AppMessages,
    channel: ReleaseChannel,
): string {
    return {
        stable: messages.about.stableChannel,
        staging: messages.about.stagingChannel,
        nightly: messages.about.nightlyChannel,
    }[channel];
}

/** Returns the update status message. */
export function getUpdateStatusMessage(
    messages: AppMessages,
    result?: ApplicationUpdateCheckResult,
): string | undefined {
    if (!result) return undefined;
    if (result.status === 'up-to-date') return messages.common.latestVersion;
    if (result.status === 'unsupported')
        return messages.updates.updateUnavailable;
    if (result.status === 'error') return messages.updates.updateCheckFailed;
    return messages.updates.updateAvailable.replace(
        '{version}',
        result.latestVersion ?? '',
    );
}

/** Performs the info row operation. */
export function InfoRow({
    label,
    value,
}: {
    /** The label value. */
    readonly label: string;
    /** The value value. */
    readonly value: string;
}) {
    return (
        <Flex
            className="app-info-row"
            align="center"
            justify="between"
            gap="md">
            <Text size="sm" tone="muted">
                {label}
            </Text>
            <Text size="sm">{value}</Text>
        </Flex>
    );
}
