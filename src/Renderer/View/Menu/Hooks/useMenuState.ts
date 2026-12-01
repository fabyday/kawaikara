import type { ExternalAppSetupRequest } from '../../../../Common/ExternalAppResources';
import { useReducedMotion } from 'motion/react';
import { useRef, useState } from 'react';
import type {
    ApplicationUpdatePanelState,
    AppTheme,
    OverlayView,
    PictureInPictureMode,
    PreferenceState,
    RendererMessages,
    SiteMenuItem,
    SiteNavigationState,
} from '../../../../Common/IPC';

/** Coordinates menu state behavior for this View. */
export function useMenuState() {
    const [sites, setSites] = useState<SiteMenuItem[]>([]);

    const [preferences, setPreferences] = useState<PreferenceState>();

    const [localization, setLocalization] = useState<RendererMessages>();

    const [view, setView] = useState<OverlayView>('menu');

    const [selectedId, setSelectedId] = useState<string>();

    const [error, setError] = useState<string>();

    const [pipMode, setPipMode] = useState<PictureInPictureMode>();

    const [pipLoading, setPipLoading] = useState(false);

    const [pipFailureKey, setPipFailureKey] = useState(0);

    const [menuVisible, setMenuVisible] = useState(false);

    const [skipMenuEntryAnimation, setSkipMenuEntryAnimation] = useState(false);

    const [menuEntrySequence, setMenuEntrySequence] = useState(0);

    const [shortcutTargetCategory, setShortcutTargetCategory] =
        useState<string>();

    const [kawaiShortcutPage, setKawaiShortcutPage] = useState(0);

    const [sitePanelRefreshKey, setSitePanelRefreshKey] = useState(0);

    const [address, setAddress] = useState('');

    const [addressFocused, setAddressFocused] = useState(false);

    const [addressError, setAddressError] = useState(false);

    const [addressFailureKey, setAddressFailureKey] = useState(0);

    const [addressLoading, setAddressLoading] = useState(false);

    const [navigationLoading, setNavigationLoading] = useState(false);

    const [navigationState, setNavigationState] = useState<SiteNavigationState>(
        {
            canGoBack: false,
            canGoForward: false,
        },
    );

    const [addressSuggestionsDismissed, setAddressSuggestionsDismissed] =
        useState(false);

    const [activeAddressSuggestion, setActiveAddressSuggestion] = useState(0);

    const [addressCopied, setAddressCopied] = useState(false);

    const [previewTheme, setPreviewTheme] = useState<AppTheme>();

    const [externalAppRequest, setExternalAppRequest] =
        useState<ExternalAppSetupRequest>();

    const [updateState, setUpdateState] =
        useState<ApplicationUpdatePanelState>();

    const [updatePanelView, setUpdatePanelView] = useState<
        'status' | 'release-notes'
    >('status');

    const addressInputRef = useRef<HTMLInputElement>(null);

    const closeTimer = useRef<number | undefined>(undefined);

    const pipFailureTimer = useRef<number | undefined>(undefined);

    const addressCopiedTimer = useRef<number | undefined>(undefined);

    const shortcutHighlightTimer = useRef<number | undefined>(undefined);

    const kawaiShortcutActiveRef = useRef(false);

    const categoryElements = useRef(new Map<string, HTMLElement>());

    const viewRef = useRef<OverlayView>('menu');

    const preferenceReturnPending = useRef(false);

    const preferenceBackHandler = useRef<(() => void) | undefined>(undefined);

    const updateStateRef = useRef<ApplicationUpdatePanelState | undefined>(
        undefined,
    );

    const updatePanelViewRef = useRef<'status' | 'release-notes'>('status');

    const reduceMotion = useReducedMotion();

    return {
        sites,
        setSites,
        preferences,
        setPreferences,
        localization,
        setLocalization,
        view,
        setView,
        selectedId,
        setSelectedId,
        error,
        setError,
        pipMode,
        setPipMode,
        pipLoading,
        setPipLoading,
        pipFailureKey,
        setPipFailureKey,
        menuVisible,
        setMenuVisible,
        skipMenuEntryAnimation,
        setSkipMenuEntryAnimation,
        menuEntrySequence,
        setMenuEntrySequence,
        shortcutTargetCategory,
        setShortcutTargetCategory,
        /** The current ten-site Kawai Shortcut page. */
        kawaiShortcutPage,
        /** Updates the current ten-site Kawai Shortcut page. */
        setKawaiShortcutPage,
        sitePanelRefreshKey,
        setSitePanelRefreshKey,
        address,
        setAddress,
        addressFocused,
        setAddressFocused,
        addressError,
        setAddressError,
        addressFailureKey,
        setAddressFailureKey,
        addressLoading,
        setAddressLoading,
        navigationLoading,
        setNavigationLoading,
        navigationState,
        setNavigationState,
        addressSuggestionsDismissed,
        setAddressSuggestionsDismissed,
        activeAddressSuggestion,
        setActiveAddressSuggestion,
        addressCopied,
        setAddressCopied,
        previewTheme,
        setPreviewTheme,
        /** The Main-authored companion setup request. */
        externalAppRequest,
        /** Updates the current setup request. */
        setExternalAppRequest,
        updateState,
        setUpdateState,
        updatePanelView,
        setUpdatePanelView,
        addressInputRef,
        closeTimer,
        pipFailureTimer,
        addressCopiedTimer,
        shortcutHighlightTimer,
        /** Whether Main-process close requests should cancel Kawai Shortcut first. */
        kawaiShortcutActiveRef,
        categoryElements,
        viewRef,
        preferenceReturnPending,
        preferenceBackHandler,
        updateStateRef,
        updatePanelViewRef,
        reduceMotion,
    };
}
