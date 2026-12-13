import { useRef, useState } from 'react';
import type {
    ApplicationInfo,
    ApplicationUpdateCheckResult,
    BundleInfo,
    BundleRuntimeInfo,
    DeveloperYouTubeStatus,
    DevelopmentState,
    DisplayInfo,
    GraphicsMode,
    PreferenceState,
} from '../../../../Common/IPC';
import { PreferenceViewProps, ShortcutConflict } from '../Types';

/** Inputs used by usePreferenceState. */
type PreferenceStateOptions = Pick<
    PreferenceViewProps,
    'initialMessages' | 'initialLogViewerMessages' | 'initialLocale'
>;

/** Coordinates preference state behavior for this View. */
export function usePreferenceState({
    initialMessages,
    initialLogViewerMessages,
    initialLocale,
}: PreferenceStateOptions) {
    const resetDialog = useRef<HTMLDialogElement>(null);
    const [savedPreferences, setSavedPreferences] = useState<PreferenceState>();

    const [draftPreferences, setDraftPreferences] = useState<PreferenceState>();

    const [runtimeBundles, setRuntimeBundles] = useState<BundleRuntimeInfo[]>(
        [],
    );

    const [bundles, setBundles] = useState<BundleInfo[]>([]);

    const [appInfo, setAppInfo] = useState<ApplicationInfo>();

    const [displays, setDisplays] = useState<DisplayInfo[]>([]);

    const [developerYouTubeStatus, setDeveloperYouTubeStatus] =
        useState<DeveloperYouTubeStatus>();

    const [developmentState, setDevelopmentState] =
        useState<DevelopmentState>();

    const [developmentActionId, setDevelopmentActionId] = useState<string>();

    const [developmentNotice, setDevelopmentNotice] = useState<string>();

    const [updateCheckResult, setUpdateCheckResult] =
        useState<ApplicationUpdateCheckResult>();

    const [checkingUpdates, setCheckingUpdates] = useState(false);

    const [installingBundle, setInstallingBundle] = useState(false);

    const [bundleActionId, setBundleActionId] = useState<string>();

    const [bundleNotice, setBundleNotice] = useState<string>();

    const [dataActionId, setDataActionId] = useState<string>();

    const [dataNotice, setDataNotice] = useState<string>();

    const [saving, setSaving] = useState(false);

    const [error, setError] = useState<string>();

    const [shortcutConflict, setShortcutConflict] =
        useState<ShortcutConflict>();

    const [graphicsRestartRequest, setGraphicsRestartRequest] =
        useState<GraphicsMode>();

    const [menuOrderEditorOpen, setMenuOrderEditorOpen] = useState(false);

    const [discardConfirmationOpen, setDiscardConfirmationOpen] =
        useState(false);

    const [bundleTabActivation, setBundleTabActivation] = useState(0);

    const [messages, setMessages] = useState(initialMessages);

    const [logViewerMessages, setLogViewerMessages] = useState(
        initialLogViewerMessages,
    );

    const [resolvedLocale, setResolvedLocale] = useState(initialLocale);

    const [logViewerOpen, setLogViewerOpen] = useState(false);

    return {
        resetDialog,
        savedPreferences,
        setSavedPreferences,
        draftPreferences,
        setDraftPreferences,
        runtimeBundles,
        setRuntimeBundles,
        bundles,
        setBundles,
        appInfo,
        setAppInfo,
        displays,
        setDisplays,
        developerYouTubeStatus,
        setDeveloperYouTubeStatus,
        developmentState,
        setDevelopmentState,
        developmentActionId,
        setDevelopmentActionId,
        developmentNotice,
        setDevelopmentNotice,
        updateCheckResult,
        setUpdateCheckResult,
        checkingUpdates,
        setCheckingUpdates,
        installingBundle,
        setInstallingBundle,
        bundleActionId,
        setBundleActionId,
        bundleNotice,
        setBundleNotice,
        dataActionId,
        setDataActionId,
        dataNotice,
        setDataNotice,
        saving,
        setSaving,
        error,
        setError,
        shortcutConflict,
        setShortcutConflict,
        graphicsRestartRequest,
        setGraphicsRestartRequest,
        menuOrderEditorOpen,
        setMenuOrderEditorOpen,
        discardConfirmationOpen,
        setDiscardConfirmationOpen,
        bundleTabActivation,
        setBundleTabActivation,
        messages,
        setMessages,
        logViewerMessages,
        setLogViewerMessages,
        resolvedLocale,
        setResolvedLocale,
        logViewerOpen,
        setLogViewerOpen,
    };
}
