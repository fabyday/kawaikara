import { AppWindowSettings } from '../AppWindowSettings';
import { Button, Select, Stack, Switch, Text } from '@kawaikara/kawai-ui';
import type {
    AppLocale,
    AppMessages,
    AppTheme,
    DisplayInfo,
    GraphicsMode,
    PreferencePatch,
    PreferenceState,
    SiteMenuItem,
} from '../../../../Common/IPC';
import {
    PICTURE_IN_PICTURE_PORTRAIT_SIZE_LIMITS,
    PICTURE_IN_PICTURE_PORTRAIT_SIZE_PRESETS,
} from '../../../../Common/PictureInPicture';
import { APPLICATION_LOG_SOURCES } from '../../../../Common/Logging';
import { MultiSelectFilter } from '../../../Component/MultiSelectFilter';
import { DescriptiveSelect } from '../DescriptiveSelect';
import { PictureInPicturePlacementControl } from '../PictureInPicturePlacementControl';
import { PictureInPictureSizeControl } from '../PictureInPictureSizeControl';
import { SubtitleScaleControl } from '../SubtitleScaleControl';
import { GraphicsModeControl } from '../GraphicsModeControl';
import { appLocaleOptions, appThemeOptions } from '../Logic/PreferenceOptions';

/** Inputs shared by the GeneralTab composition and its local sections. */
type GeneralTabProps = {
    /** The data action ID value. */
    readonly dataActionId?: string;
    /** Whether the data actions disabled option is enabled. */
    readonly dataActionsDisabled: boolean;
    /** The displays value. */
    readonly displays: readonly DisplayInfo[];
    /** The graphics mode value. */
    readonly graphicsMode: GraphicsMode;
    /** The messages value. */
    readonly messages: AppMessages;
    /** The preferences value. */
    readonly preferences: PreferenceState;
    /** Whether the saving option is enabled. */
    readonly saving: boolean;
    /** The site options value. */
    readonly siteOptions: readonly {
        /** The label value. */
        label: string;
        /** The value value. */
        value: string;
    }[];
    /** The sites value. */
    readonly sites: readonly SiteMenuItem[];
    /** Callback used to handle on edit menu order. */
    readonly onEditMenuOrder: () => void;
    /** Callback used to handle on clear application cache. */
    readonly onClearApplicationCache: () => void | Promise<void>;
    /** Callback used to handle on graphics mode change. */
    readonly onGraphicsModeChange: (graphicsMode: GraphicsMode) => void;
    /** Callback used to handle on reset application. */
    readonly onResetApplication: () => void | Promise<void>;
    /** Callback used to handle on update. */
    readonly onUpdate: (patch: PreferencePatch) => void;
};

/** Performs the general tab operation. */
export function GeneralTab({
    dataActionId,
    dataActionsDisabled,
    displays,
    graphicsMode,
    messages,
    preferences,
    saving,
    siteOptions,
    sites,
    onEditMenuOrder,
    onClearApplicationCache,
    onGraphicsModeChange,
    onResetApplication,
    onUpdate,
}: GeneralTabProps) {
    return (
        <Stack gap="lg">
            <LanguageSettings
                messages={messages}
                preferences={preferences}
                saving={saving}
                onUpdate={onUpdate}
            />

            <AppearanceSettings
                messages={messages}
                preferences={preferences}
                saving={saving}
                onUpdate={onUpdate}
            />

            <DefaultSiteSettings
                messages={messages}
                preferences={preferences}
                saving={saving}
                siteOptions={siteOptions}
                onUpdate={onUpdate}
            />

            <MenuOrderSettings
                messages={messages}
                saving={saving}
                sites={sites}
                onEditMenuOrder={onEditMenuOrder}
            />

            <AppWindowSettings
                displays={displays}
                messages={messages}
                preferences={preferences}
                saving={saving}
                onUpdate={onUpdate}
            />

            <PictureInPictureSettings
                displays={displays}
                messages={messages}
                preferences={preferences}
                saving={saving}
                onUpdate={onUpdate}
            />

            <LoggingSettings
                messages={messages}
                preferences={preferences}
                saving={saving}
                onUpdate={onUpdate}
            />

            <ViewerSettings
                messages={messages}
                preferences={preferences}
                saving={saving}
                onUpdate={onUpdate}
            />

            <PerformanceSettings
                graphicsMode={graphicsMode}
                messages={messages}
                saving={saving}
                onGraphicsModeChange={onGraphicsModeChange}
            />

            <ApplicationDataSettings
                dataActionId={dataActionId}
                dataActionsDisabled={dataActionsDisabled}
                messages={messages}
                saving={saving}
                onClearApplicationCache={onClearApplicationCache}
                onResetApplication={onResetApplication}
            />
        </Stack>
    );
}

/** Controls for language, owned by the general preference page. */
function LanguageSettings({
    messages,
    preferences,
    saving,
    onUpdate,
}: Pick<GeneralTabProps, 'messages' | 'preferences' | 'saving' | 'onUpdate'>) {
    return (
        <section>
            <Text className="preference-section-title" weight="semibold">
                {messages.general.language}
            </Text>
            <Select
                disabled={saving}
                label={messages.general.appLanguage}
                options={appLocaleOptions(messages)}
                value={preferences.appLocale}
                description={messages.general.globalLanguageDescription}
                onValueChange={(appLocale) =>
                    onUpdate({
                        appLocale: appLocale as AppLocale,
                        pluginLocales: {},
                        siteLocales: {},
                    })
                }
            />
        </section>
    );
}

/** Controls for appearance, owned by the general preference page. */
function AppearanceSettings({
    messages,
    preferences,
    saving,
    onUpdate,
}: Pick<GeneralTabProps, 'messages' | 'preferences' | 'saving' | 'onUpdate'>) {
    return (
        <section>
            <Text className="preference-section-title" weight="semibold">
                {messages.general.appearance}
            </Text>
            <Select
                disabled={saving}
                label={messages.general.appTheme}
                options={appThemeOptions(messages)}
                value={preferences.appTheme}
                description={messages.general.appThemeDescription}
                onValueChange={(appTheme) =>
                    onUpdate({
                        appTheme: appTheme as AppTheme,
                    })
                }
            />
        </section>
    );
}

/** Controls for defaultSite, owned by the general preference page. */
function DefaultSiteSettings({
    messages,
    preferences,
    saving,
    siteOptions,
    onUpdate,
}: Pick<
    GeneralTabProps,
    'messages' | 'preferences' | 'saving' | 'siteOptions' | 'onUpdate'
>) {
    return (
        <section>
            <Select
                disabled={saving}
                label={messages.general.defaultSite}
                options={siteOptions}
                value={preferences.defaultSiteId}
                description={messages.general.defaultSiteDescription}
                onValueChange={(defaultSiteId) =>
                    onUpdate({
                        defaultSiteId,
                    })
                }
            />
        </section>
    );
}

/** Controls for menuOrder, owned by the general preference page. */
function MenuOrderSettings({
    messages,
    saving,
    sites,
    onEditMenuOrder,
}: Pick<GeneralTabProps, 'messages' | 'saving' | 'sites' | 'onEditMenuOrder'>) {
    return (
        <section>
            <div className="menu-order-setting">
                <div>
                    <Text weight="semibold">{messages.menu.menuOrder}</Text>
                    <Text size="xs" tone="muted">
                        {messages.menu.menuOrderDescription}
                    </Text>
                </div>
                <Button
                    disabled={saving || sites.length === 0}
                    onClick={onEditMenuOrder}>
                    {messages.menu.editMenuOrder}
                </Button>
            </div>
        </section>
    );
}

/** Controls for pictureInPictureSettings, owned by the general preference page. */
function PictureInPictureSettings({
    displays,
    messages,
    preferences,
    saving,
    onUpdate,
}: Pick<
    GeneralTabProps,
    'displays' | 'messages' | 'preferences' | 'saving' | 'onUpdate'
>) {
    return (
        <Stack gap="sm">
            <Text weight="semibold">
                {messages.pip.pictureInPictureSettings}
            </Text>
            <div className="pip-preference-grid">
                <PictureInPictureSizeControl
                    disabled={saving}
                    messages={{
                        compact: messages.pip.pipSizeCompact,
                        custom: messages.pip.pipSizeCustom,
                        description:
                            messages.pip.pictureInPictureSizeDescription,
                        height: messages.pip.pipHeight,
                        large: messages.pip.pipSizeLarge,
                        medium: messages.pip.pipSizeMedium,
                        pixels: messages.pip.pixels,
                        size: messages.pip.pictureInPictureSize,
                        width: messages.pip.pipWidth,
                    }}
                    value={preferences.pictureInPictureSize}
                    onChange={(pictureInPictureSize) =>
                        onUpdate({
                            pictureInPictureSize,
                        })
                    }
                />
                <PictureInPictureSizeControl
                    disabled={saving}
                    limits={PICTURE_IN_PICTURE_PORTRAIT_SIZE_LIMITS}
                    presets={PICTURE_IN_PICTURE_PORTRAIT_SIZE_PRESETS}
                    messages={{
                        compact: messages.pip.pipSizeCompact,
                        custom: messages.pip.pipSizeCustom,
                        description:
                            messages.pip
                                .pictureInPicturePortraitSizeDescription,
                        height: messages.pip.pipHeight,
                        large: messages.pip.pipSizeLarge,
                        medium: messages.pip.pipSizeMedium,
                        pixels: messages.pip.pixels,
                        size: messages.pip.pictureInPicturePortraitSize,
                        width: messages.pip.pipWidth,
                    }}
                    value={preferences.pictureInPicturePortraitSize}
                    onChange={(pictureInPicturePortraitSize) =>
                        onUpdate({
                            pictureInPicturePortraitSize,
                        })
                    }
                />
                <div className="pip-preference-placement">
                    <PictureInPicturePlacementControl
                        disabled={saving}
                        displays={displays}
                        messages={{
                            bottomLeft: messages.pip.pipPositionBottomLeft,
                            bottomRight: messages.pip.pipPositionBottomRight,
                            currentDisplay: messages.pip.pipMonitorCurrent,
                            display: messages.pip.pipMonitorDisplay,
                            lastDisplay: messages.pip.pipMonitorLast,
                            lastPosition: messages.pip.pipMonitorLastPosition,
                            monitor: messages.pip.pictureInPictureMonitor,
                            monitorDescription:
                                messages.pip.pictureInPictureMonitorDescription,
                            position: messages.pip.pictureInPicturePosition,
                            positionDescription:
                                messages.pip
                                    .pictureInPicturePositionDescription,
                            primary: messages.pip.primaryDisplay,
                            topLeft: messages.pip.pipPositionTopLeft,
                            topRight: messages.pip.pipPositionTopRight,
                            align: messages.pip.pipAlign,
                            alignDescription: messages.pip.pipAlignDescription,
                        }}
                        value={preferences.pictureInPicturePlacement}
                        onChange={(pictureInPicturePlacement) =>
                            onUpdate({
                                pictureInPicturePlacement,
                            })
                        }
                    />
                </div>
                <div className="pip-preference-placement">
                    <SubtitleScaleControl
                        disabled={saving}
                        label={messages.pip.pictureInPictureSubtitleSize}
                        description={
                            messages.pip.pictureInPictureSubtitleSizeDescription
                        }
                        rangeMessage={
                            messages.pip.pictureInPictureSubtitleSizeRange
                        }
                        value={preferences.pictureInPictureSubtitleScale}
                        onChange={(pictureInPictureSubtitleScale) =>
                            onUpdate({ pictureInPictureSubtitleScale })
                        }
                    />
                </div>
            </div>
        </Stack>
    );
}

/** Controls for logLevel, owned by the general preference page. */
function LoggingSettings({
    messages,
    preferences,
    saving,
    onUpdate,
}: Pick<GeneralTabProps, 'messages' | 'preferences' | 'saving' | 'onUpdate'>) {
    return (
        <section>
            <Text className="preference-section-title" weight="semibold">
                {messages.logging.logLevel}
            </Text>
            <Stack gap="md">
                <DescriptiveSelect
                    disabled={saving}
                    label={messages.logging.logLevel}
                    options={[
                        {
                            label: messages.logging.logLevelError,
                            description:
                                messages.logging.logLevelErrorDescription,
                            value: 'error',
                        },
                        {
                            label: messages.logging.logLevelWarn,
                            description:
                                messages.logging.logLevelWarnDescription,
                            value: 'warn',
                        },
                        {
                            label: messages.logging.logLevelInfo,
                            description:
                                messages.logging.logLevelInfoDescription,
                            value: 'info',
                        },
                        {
                            label: messages.logging.logLevelVerbose,
                            description:
                                messages.logging.logLevelVerboseDescription,
                            value: 'verbose',
                        },
                        {
                            label: messages.development.logLevelDebug,
                            description:
                                messages.development.logLevelDebugDescription,
                            value: 'debug',
                        },
                        {
                            label: messages.logging.logLevelAll,
                            description:
                                messages.logging.logLevelAllDescription,
                            value: 'all',
                        },
                        {
                            label: messages.logging.logLevelNone,
                            description:
                                messages.logging.logLevelNoneDescription,
                            value: 'none',
                        },
                    ]}
                    value={preferences.logLevel}
                    description={messages.logging.logLevelDescription}
                    onValueChange={(logLevel) =>
                        onUpdate({
                            logLevel: logLevel as PreferenceState['logLevel'],
                        })
                    }
                />
                <div className="logging-source-preference">
                    <div className="logging-source-preference-copy">
                        <strong>{messages.logging.logSources}</strong>
                        <small>{messages.logging.logSourcesDescription}</small>
                    </div>
                    <MultiSelectFilter
                        clearAllLabel={messages.logging.logSourcesClear}
                        disabled={saving}
                        label={
                            preferences.logSources === 'all'
                                ? messages.logging.logSourcesAll
                                : messages.logging.logSources
                        }
                        options={Object.values(APPLICATION_LOG_SOURCES).map(
                            (source) => ({
                                label: source.label,
                                value: source.id,
                            }),
                        )}
                        selected={
                            new Set(
                                preferences.logSources === 'all'
                                    ? Object.values(
                                          APPLICATION_LOG_SOURCES,
                                      ).map((source) => source.id)
                                    : preferences.logSources,
                            )
                        }
                        selectAllLabel={messages.logging.logSourcesAll}
                        onChange={(selected) => {
                            const allSourceIds = Object.values(
                                APPLICATION_LOG_SOURCES,
                            ).map((source) => source.id);
                            onUpdate({
                                logSources:
                                    selected.size === allSourceIds.length
                                        ? 'all'
                                        : allSourceIds.filter((sourceId) =>
                                              selected.has(sourceId),
                                          ),
                            });
                        }}
                    />
                </div>
            </Stack>
        </section>
    );
}

/** Controls for viewer, owned by the general preference page. */
function ViewerSettings({
    messages,
    preferences,
    saving,
    onUpdate,
}: Pick<GeneralTabProps, 'messages' | 'preferences' | 'saving' | 'onUpdate'>) {
    return (
        <section>
            <Text className="preference-section-title" weight="semibold">
                {messages.general.viewer}
            </Text>
            <Stack gap="md">
                <Switch
                    checked={preferences.openMenuOnStartup}
                    disabled={saving}
                    label={messages.general.openMenuOnStartup}
                    description={messages.general.openMenuOnStartupDescription}
                    onCheckedChange={(openMenuOnStartup) =>
                        onUpdate({
                            openMenuOnStartup,
                        })
                    }
                />
            </Stack>
        </section>
    );
}

/** Controls for performance, owned by the general preference page. */
function PerformanceSettings({
    graphicsMode,
    messages,
    saving,
    onGraphicsModeChange,
}: Pick<
    GeneralTabProps,
    'graphicsMode' | 'messages' | 'saving' | 'onGraphicsModeChange'
>) {
    return (
        <section>
            <Text className="preference-section-title" weight="semibold">
                {messages.general.performance}
            </Text>
            <GraphicsModeControl
                disabled={saving}
                messages={messages}
                value={graphicsMode}
                onChange={onGraphicsModeChange}
            />
        </section>
    );
}

/** Controls for dataManagement, owned by the general preference page. */
function ApplicationDataSettings({
    dataActionId,
    dataActionsDisabled,
    messages,
    saving,
    onClearApplicationCache,
    onResetApplication,
}: Pick<
    GeneralTabProps,
    | 'dataActionId'
    | 'dataActionsDisabled'
    | 'messages'
    | 'saving'
    | 'onClearApplicationCache'
    | 'onResetApplication'
>) {
    return (
        <section>
            <Text className="preference-section-title" weight="semibold">
                {messages.storage.dataManagement}
            </Text>
            <Stack gap="sm">
                <div className="application-data-row">
                    <div className="application-data-copy">
                        <Text weight="semibold">
                            {messages.storage.applicationCacheReset}
                        </Text>
                        <Text size="xs" tone="muted">
                            {messages.storage.applicationCacheResetDescription}
                        </Text>
                    </div>
                    <Button
                        disabled={
                            saving ||
                            dataActionsDisabled ||
                            Boolean(dataActionId)
                        }
                        isLoading={dataActionId === 'application-cache'}
                        size="sm"
                        variant="secondary"
                        onClick={() => void onClearApplicationCache()}>
                        {messages.storage.applicationCacheReset}
                    </Button>
                </div>
                <div className="application-data-row is-danger">
                    <div className="application-data-copy">
                        <Text weight="semibold">
                            {messages.storage.applicationReset}
                        </Text>
                        <Text size="xs" tone="muted">
                            {messages.storage.applicationResetDescription}
                        </Text>
                    </div>
                    <Button
                        disabled={
                            saving ||
                            dataActionsDisabled ||
                            Boolean(dataActionId)
                        }
                        isLoading={dataActionId === 'application-reset'}
                        size="sm"
                        variant="danger"
                        onClick={() => void onResetApplication()}>
                        {messages.storage.applicationReset}
                    </Button>
                </div>
            </Stack>
        </section>
    );
}
