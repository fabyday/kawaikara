import { RadioGroup, RadioButton } from '@kawaikara/kawai-ui';
import { NumberInput } from '../NumberInput';
import { Button, Flex, Select, Stack, Switch, Text } from '@kawaikara/kawai-ui';
import { useEffect, useState, type MouseEvent } from 'react';
import type {
    AppMessages,
    BundleInfo,
    BundleRuntimeInfo,
    PreferencePatch,
    PreferenceState,
} from '../../../../Common/IPC';
import { ProviderItemListSetting } from '../Bundles/ProviderItemListSetting';
import { BackIconButton } from '../../../Component/BackIconButton';
import {
    getProviderBooleanSetting,
    onUpdateProviderSetting,
    resolveProviderText,
} from '../Logic/ProviderSettings';

const BUNDLE_SOURCE_LABELS = new Map<
    string,
    'builtInBundle' | 'developmentBundle'
>([
    ['built-in', 'builtInBundle'],
    ['development', 'developmentBundle'],
]);

/** Inputs shared by the BundlesTab composition and its local sections. */
type BundlesTabProps = {
    /** The action bundle ID value. */
    readonly actionBundleId?: string;
    /** The activation token value. */
    readonly activationToken: number;
    /** The bundles value. */
    readonly bundles: readonly BundleInfo[];
    /** Whether the installing option is enabled. */
    readonly installing: boolean;
    /** The messages value. */
    readonly messages: AppMessages;
    /** The notice value. */
    readonly notice?: string;
    /** The preferences value. */
    readonly preferences: PreferenceState;
    /** The runtime bundles value. */
    readonly runtimeBundles: readonly BundleRuntimeInfo[];
    /** Whether the saving option is enabled. */
    readonly saving: boolean;
    /** Callback used to handle on install. */
    readonly onInstall: () => void | Promise<void>;
    /** Callback used to handle on remove bundle. */
    readonly onRemoveBundle: (bundle: BundleInfo) => void | Promise<void>;
    /** Callback used to handle on update bundle. */
    readonly onUpdateBundle: (bundle: BundleInfo) => void | Promise<void>;
    /** Callback used to handle on update. */
    readonly onUpdate: (patch: PreferencePatch) => void;
};

/** Performs the bundles tab operation. */
export function BundlesTab({
    actionBundleId,
    activationToken,
    bundles,
    installing,
    messages,
    notice,
    preferences,
    runtimeBundles,
    saving,
    onInstall,
    onRemoveBundle,
    onUpdateBundle,
    onUpdate,
}: BundlesTabProps) {
    const [selectedBundleId, setSelectedBundleId] = useState<string>();
    const selectedBundle = bundles.find(({ id }) => id === selectedBundleId);
    const selectedRuntime = runtimeBundles.find(
        ({ id }) => id === selectedBundleId,
    );
    const providersWithSettings =
        selectedRuntime?.providers.filter(
            (provider) => provider.settings.length > 0,
        ) ?? [];

    useEffect(() => {
        setSelectedBundleId(undefined);
    }, [activationToken]);

    if (selectedBundle) {
        return (
            <Stack className="bundle-detail" gap="lg">
                <Flex align="center" gap="sm">
                    <BackIconButton
                        label={messages.bundle.backToBundles}
                        onClick={() => setSelectedBundleId(undefined)}
                    />
                    <div className="bundle-heading-copy">
                        <Text
                            className="preference-section-title"
                            weight="semibold">
                            {selectedBundle.name}
                        </Text>
                        <Text size="xs" tone="muted">
                            {selectedBundle.description ?? selectedBundle.id} ·
                            v{selectedBundle.version}
                        </Text>
                    </div>
                </Flex>

                {selectedBundle.permissions.length ? (
                    <section>
                        <Text
                            className="preference-section-title"
                            weight="semibold">
                            {messages.bundle.permissions}
                        </Text>
                        <div className="bundle-permission-list">
                            {selectedBundle.permissions.map((permission) => (
                                <span key={permission}>{permission}</span>
                            ))}
                        </div>
                    </section>
                ) : null}

                {providersWithSettings.map((provider) => (
                    <ProviderSettingsSection
                        key={provider.id}
                        messages={messages}
                        preferences={preferences}
                        saving={saving}
                        onUpdate={onUpdate}
                        provider={provider}
                    />
                ))}
            </Stack>
        );
    }

    return (
        <Stack gap="lg">
            <section>
                <Flex align="start" justify="between" gap="lg">
                    <div className="bundle-heading-copy">
                        <Text
                            className="preference-section-title"
                            weight="semibold">
                            {messages.bundle.bundleManagement}
                        </Text>
                        <Text size="xs" tone="muted">
                            {messages.bundle.bundlesDescription}
                        </Text>
                    </div>
                    <Button
                        isLoading={installing}
                        variant="secondary"
                        onClick={() => void onInstall()}>
                        {messages.bundle.addBundle}
                    </Button>
                </Flex>
                <div className="bundle-trust-warning">
                    <Text size="xs" tone="danger">
                        {messages.bundle.bundleTrustWarning}
                    </Text>
                </div>
                {notice ? (
                    <Text className="bundle-install-notice" size="xs">
                        {notice}
                    </Text>
                ) : null}
            </section>

            <section>
                <Text className="preference-section-title" weight="semibold">
                    {messages.bundle.installedBundles}
                </Text>
                {bundles.length ? (
                    <Stack gap="sm">
                        {bundles.map((bundle) => (
                            <InstalledBundleCard
                                key={bundle.id}
                                actionBundleId={actionBundleId}
                                messages={messages}
                                onRemoveBundle={onRemoveBundle}
                                onUpdateBundle={onUpdateBundle}
                                bundle={bundle}
                                setSelectedBundleId={setSelectedBundleId}
                            />
                        ))}
                    </Stack>
                ) : (
                    <Text size="sm" tone="muted">
                        {messages.bundle.noBundles}
                    </Text>
                )}
            </section>
        </Stack>
    );
}

/** Renders and updates a single provider-owned setting without owning page state. */
function ProviderSettingControl({
    setting,
    provider,
    preferences,
    messages,
    saving,
    onUpdate,
}: Pick<BundlesTabProps, 'preferences' | 'messages' | 'saving' | 'onUpdate'> & {
    /** Provider whose settings are edited. */
    readonly provider: BundleRuntimeInfo['providers'][number];
    /** The discriminated setting definition. */
    readonly setting: BundleRuntimeInfo['providers'][number]['settings'][number]['settings'][number];
}) {
    const title = resolveProviderText(setting.title, preferences.appLocale);
    const description = setting.description
        ? resolveProviderText(setting.description, preferences.appLocale)
        : undefined;
    const condition = setting.enabledWhen;
    const conditionDescriptor =
        condition &&
        provider.settings
            .flatMap((category) => category.settings)
            .find((item) => item.key === condition.key);
    const conditionDefault =
        conditionDescriptor && 'defaultValue' in conditionDescriptor
            ? conditionDescriptor.defaultValue
            : undefined;
    const disabled =
        saving ||
        Boolean(
            condition &&
                (preferences.providerSettings[provider.id]?.[condition.key] ??
                    conditionDefault) !== condition.equals,
        );
    if (setting.type === 'boolean') {
        return (
            <Switch
                checked={getProviderBooleanSetting(
                    preferences,
                    provider.id,
                    setting.key,
                    setting.defaultValue,
                )}
                description={description}
                disabled={disabled}
                label={title}
                onCheckedChange={(value) =>
                    onUpdateProviderSetting(
                        preferences,
                        provider.id,
                        setting.key,
                        value,
                        onUpdate,
                    )
                }
            />
        );
    }
    const value = preferences.providerSettings[provider.id]?.[setting.key];
    if (setting.type === 'number')
        return (
            <NumberInput
                disabled={disabled}
                label={title}
                description={description}
                min={setting.min}
                max={setting.max}
                step={setting.step ?? 1}
                unit={
                    setting.unit
                        ? resolveProviderText(
                              setting.unit,
                              preferences.appLocale,
                          )
                        : undefined
                }
                value={
                    typeof value === 'number' && Number.isFinite(value)
                        ? Math.max(setting.min, Math.min(setting.max, value))
                        : setting.defaultValue
                }
                onValueChange={(next) =>
                    onUpdateProviderSetting(
                        preferences,
                        provider.id,
                        setting.key,
                        next,
                        onUpdate,
                    )
                }
            />
        );
    if (setting.type === 'select') {
        if (setting.presentation === 'radio')
            return (
                <RadioGroup
                    disabled={disabled}
                    label={title}
                    value={
                        typeof value === 'string' &&
                        setting.options.some((option) => option.value === value)
                            ? value
                            : setting.defaultValue
                    }
                    onValueChange={(next) =>
                        onUpdateProviderSetting(
                            preferences,
                            provider.id,
                            setting.key,
                            next,
                            onUpdate,
                        )
                    }>
                    {setting.options.map((option) => (
                        <RadioButton
                            key={option.value}
                            value={option.value}
                            label={resolveProviderText(
                                option.label,
                                preferences.appLocale,
                            )}
                            description={
                                option.description
                                    ? resolveProviderText(
                                          option.description,
                                          preferences.appLocale,
                                      )
                                    : undefined
                            }
                        />
                    ))}
                </RadioGroup>
            );
        return (
            <Select
                label={title}
                description={description}
                disabled={disabled}
                options={setting.options.map((option) => ({
                    value: option.value,
                    label: resolveProviderText(
                        option.label,
                        preferences.appLocale,
                    ),
                }))}
                value={
                    typeof value === 'string' &&
                    setting.options.some((option) => option.value === value)
                        ? value
                        : setting.defaultValue
                }
                onValueChange={(next) =>
                    onUpdateProviderSetting(
                        preferences,
                        provider.id,
                        setting.key,
                        next,
                        onUpdate,
                    )
                }
            />
        );
    }
    const items = Array.isArray(value) ? value : [];
    return (
        <ProviderItemListSetting
            description={description}
            disabled={disabled}
            emptyText={
                setting.emptyText
                    ? resolveProviderText(
                          setting.emptyText,
                          preferences.appLocale,
                      )
                    : messages.common.empty
            }
            items={items}
            messages={messages}
            theme={preferences.appTheme}
            title={title}
            onChange={(nextItems) =>
                onUpdateProviderSetting(
                    preferences,
                    provider.id,
                    setting.key,
                    nextItems,
                    onUpdate,
                )
            }
        />
    );
}

/** Returns the bundle status label. */
export function getBundleStatusLabel(
    messages: AppMessages,
    bundle: BundleInfo,
): string {
    if (bundle.status === 'active') return messages.bundle.bundleActive;
    if (bundle.status === 'restart-required') {
        return messages.bundle.bundleRestartRequired;
    }
    return messages.bundle.bundleFailed;
}

/** Formats the bundle descriptors. */
export function formatBundleDescriptors(
    messages: AppMessages,
    bundle: BundleInfo,
): string {
    const descriptors: string[] = [];
    if (bundle.providerCount) {
        descriptors.push(
            `${String(bundle.providerCount)} ${messages.bundle.sites}`,
        );
    }
    if (bundle.pluginCount) {
        descriptors.push(
            `${String(bundle.pluginCount)} ${messages.bundle.plugins}`,
        );
    }
    return descriptors.join(' · ') || messages.bundle.emptyBundle;
}

/** A provider-owned settings category with its editable controls. */
function ProviderSettingCategory({
    messages,
    preferences,
    saving,
    onUpdate,
    provider,
    category,
}: Pick<BundlesTabProps, 'messages' | 'preferences' | 'saving' | 'onUpdate'> & {
    /** provider supplied by the owning composition. */
    readonly provider: BundleRuntimeInfo['providers'][number];
    /** category supplied by the owning composition. */
    readonly category: BundleRuntimeInfo['providers'][number]['settings'][number];
}) {
    const pluginState = provider.plugins?.find(
        (plugin) => category.id === `plugin.${plugin.id}`,
    );
    return (
        <div className="bundle-setting-category">
            <Text weight="semibold">
                {resolveProviderText(category.title, preferences.appLocale)}
            </Text>
            {pluginState?.state === 'failed' ? (
                <Text role="alert" size="xs">
                    {messages.bundle.bundleFailed}: {pluginState.error}
                </Text>
            ) : null}
            {category.description ? (
                <Text size="xs" tone="muted">
                    {resolveProviderText(
                        category.description,
                        preferences.appLocale,
                    )}
                </Text>
            ) : null}
            <Stack gap="md">
                {category.settings.map((setting) => (
                    <ProviderSettingControl
                        key={setting.key}
                        setting={setting}
                        provider={provider}
                        preferences={preferences}
                        messages={messages}
                        saving={saving}
                        onUpdate={onUpdate}
                    />
                ))}
            </Stack>
        </div>
    );
}

/** Composes each provider heading and its settings categories. */
function ProviderSettingsSection({
    messages,
    preferences,
    saving,
    onUpdate,
    provider,
}: Pick<BundlesTabProps, 'messages' | 'preferences' | 'saving' | 'onUpdate'> & {
    /** provider supplied by the owning composition. */
    readonly provider: BundleRuntimeInfo['providers'][number];
}) {
    return (
        <section className="bundle-provider-settings">
            <div className="bundle-provider-heading">
                <Text className="preference-section-title" weight="semibold">
                    {provider.title}
                </Text>
                {provider.platformSupported === false ? (
                    <Text size="xs" tone="muted">
                        {messages.common.providerPlatformUnsupported}
                    </Text>
                ) : null}
                {provider.description ? (
                    <Text size="xs" tone="muted">
                        {provider.description}
                    </Text>
                ) : null}
            </div>
            {provider.settings.map((category) => (
                <ProviderSettingCategory
                    key={category.id}
                    messages={messages}
                    preferences={preferences}
                    saving={saving}
                    onUpdate={onUpdate}
                    provider={provider}
                    category={category}
                />
            ))}
        </section>
    );
}

/** Bundle summary with selection, update, and removal actions. */
function InstalledBundleCard({
    actionBundleId,
    messages,
    onRemoveBundle,
    onUpdateBundle,
    bundle,
    setSelectedBundleId,
}: Pick<
    BundlesTabProps,
    'actionBundleId' | 'messages' | 'onRemoveBundle' | 'onUpdateBundle'
> & {
    /** bundle supplied by the owning composition. */
    readonly bundle: BundleInfo;
    /** setSelectedBundleId supplied by the owning composition. */
    readonly setSelectedBundleId: (id: string | undefined) => void;
}) {
    return (
        <div
            className={`bundle-info-row is-${bundle.status}`}
            role="button"
            tabIndex={0}
            onClick={() => setSelectedBundleId(bundle.id)}
            onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setSelectedBundleId(bundle.id);
                }
            }}>
            <Flex align="start" justify="between" gap="md">
                <div className="bundle-info-copy">
                    <Flex align="center" gap="sm">
                        <Text weight="semibold">{bundle.name}</Text>
                        <span
                            className={`bundle-source-badge is-${bundle.source}`}>
                            {
                                messages.bundle[
                                    BUNDLE_SOURCE_LABELS.get(bundle.source) ??
                                        'userBundle'
                                ]
                            }
                        </span>
                    </Flex>
                    <Text size="xs" tone="muted">
                        {bundle.description ?? bundle.id}
                    </Text>
                </div>
                <Stack className="bundle-version-copy" gap="xs">
                    <Text size="xs" tone="muted">
                        v{bundle.version}
                    </Text>
                    <Text
                        size="xs"
                        tone={bundle.status === 'failed' ? 'danger' : 'muted'}>
                        {getBundleStatusLabel(messages, bundle)}
                    </Text>
                </Stack>
            </Flex>
            {bundle.status === 'active' ? (
                <Text className="bundle-descriptors" size="xs" tone="muted">
                    {formatBundleDescriptors(messages, bundle)}
                </Text>
            ) : null}
            {bundle.permissions.length ? (
                <div
                    className="bundle-permission-list"
                    aria-label={messages.bundle.permissions}>
                    {bundle.permissions.map((permission) => (
                        <span key={permission}>{permission}</span>
                    ))}
                </div>
            ) : null}
            {bundle.error ? (
                <Text className="bundle-error" size="xs" tone="danger">
                    {bundle.error}
                </Text>
            ) : null}
            {bundle.updatable || bundle.source === 'user' ? (
                <Flex className="bundle-row-actions" justify="end" gap="sm">
                    <Button
                        disabled={
                            !bundle.updatable || actionBundleId !== undefined
                        }
                        size="sm"
                        title={
                            bundle.updatable
                                ? undefined
                                : messages.bundle.bundleUpdateUnavailable
                        }
                        variant="secondary"
                        onClick={(event: MouseEvent<HTMLButtonElement>) => {
                            event.stopPropagation();
                            void onUpdateBundle(bundle);
                        }}>
                        {messages.bundle.bundleUpdate}
                    </Button>
                    {bundle.source === 'user' ? (
                        <Button
                            disabled={actionBundleId !== undefined}
                            size="sm"
                            variant="danger"
                            onClick={(event: MouseEvent<HTMLButtonElement>) => {
                                event.stopPropagation();
                                void onRemoveBundle(bundle);
                            }}>
                            {messages.common.remove}
                        </Button>
                    ) : null}
                </Flex>
            ) : null}
        </div>
    );
}
