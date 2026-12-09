import { useEffect, useMemo, useState } from 'react';
import type { PluginViewPanelInfo, AppMessages } from '../../../Common/IPC';
import type {
    ProviderLocalizedText,
    ProviderPanelContext,
} from '@kawaikara/site-api';
import { ProviderDocumentPanel } from './ProviderDocumentPanel';

/** Host layout inputs; document content and behavior remain owned by the Provider. */
interface PluginViewHostProps {
    /** Installed Provider selected in the menu. */
    readonly providerId: string;
    /** Shared application labels. */
    readonly messages: AppMessages;
    /** Effective locale supplied to each document mount. */
    readonly locale: string;
    /** Current application theme preference. */
    readonly theme: ProviderPanelContext['theme'];
    /** Declared panel metadata from the host catalog. */
    readonly panels: readonly PluginViewPanelInfo[];
    /** Changes when the menu is reopened. */
    readonly refreshKey: number;
    /** Reports document failures in the app-owned error surface. */
    readonly onError: (message: string) => void;
}

/** Provides tab selection and available space without importing any Provider renderer. */
export function PluginViewHost({
    providerId,
    messages,
    locale,
    theme,
    panels,
    refreshKey,
    onError,
}: PluginViewHostProps) {
    const orderedPanels = useMemo(
        () =>
            [...panels].sort(
                (left, right) =>
                    left.order - right.order || left.id.localeCompare(right.id),
            ),
        [panels],
    );
    const [selectedPanelId, setSelectedPanelId] = useState(
        orderedPanels[0]?.id,
    );
    useEffect(() => {
        setSelectedPanelId((current) =>
            current && orderedPanels.some(({ id }) => id === current)
                ? current
                : orderedPanels[0]?.id,
        );
    }, [orderedPanels]);
    const selected =
        orderedPanels.find(({ id }) => id === selectedPanelId) ??
        orderedPanels[0];
    if (!selected) return null;
    const title = resolveLocalizedText(selected.title, locale);
    return (
        <section className="plugin-view-host">
            {orderedPanels.length > 1 ? (
                <div
                    aria-label={messages.navigation.pluginPanels}
                    className="plugin-view-tabs"
                    role="tablist">
                    {orderedPanels.map((panel) => (
                        <button
                            aria-selected={panel.id === selected.id}
                            className={
                                panel.id === selected.id
                                    ? 'is-active'
                                    : undefined
                            }
                            key={panel.id}
                            role="tab"
                            type="button"
                            onClick={() => setSelectedPanelId(panel.id)}>
                            {resolveLocalizedText(panel.title, locale)}
                        </button>
                    ))}
                </div>
            ) : null}
            <div className="plugin-view-content" role="tabpanel">
                {selected.content.kind === 'document' ? (
                    <ProviderDocumentPanel
                        key={selected.id}
                        providerId={providerId}
                        panelId={selected.id}
                        title={title}
                        locale={locale}
                        theme={theme}
                        refreshKey={refreshKey}
                        onError={onError}
                    />
                ) : (
                    <iframe
                        key={selected.id}
                        className="plugin-view-frame"
                        sandbox="allow-forms allow-scripts"
                        srcDoc={selected.content.html}
                        title={title}
                    />
                )}
            </div>
        </section>
    );
}

/** Resolves a descriptor title with exact locale, language and English fallbacks. */
function resolveLocalizedText(
    value: ProviderLocalizedText,
    locale: string,
): string {
    if (typeof value === 'string') return value;
    if (value[locale]) return value[locale];
    const language = locale.split('-')[0];
    return (
        Object.entries(value).find(
            ([key]) => key.split('-')[0] === language,
        )?.[1] ??
        value['en-US'] ??
        Object.values(value)[0] ??
        ''
    );
}
