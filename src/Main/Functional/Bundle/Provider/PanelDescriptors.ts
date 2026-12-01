import type { PluginViewPanelDescriptor } from '@kawaikara/site-api';
import { isNonBlankString, isObject } from '../../../../Common/Validation';
import { requireDescriptorId, validateLocalizedText } from './DescriptorText';

/** Validates the panel descriptors. */
export function validatePanelDescriptors(
    panels: readonly PluginViewPanelDescriptor[],
    owner: string,
): void {
    if (panels.length > 16)
        throw new Error(`${owner} declares too many PluginView panels.`);
    const ids = new Set<string>();
    for (const panel of panels) {
        if (!isObject(panel) || typeof panel.id !== 'string') {
            throw new Error(`${owner} has an invalid PluginView panel.`);
        }
        if (!isObject(panel.content)) {
            throw new Error(`${owner} has an invalid PluginView panel.`);
        }
        requireDescriptorId(panel.id, `${owner} PluginView panel`);
        if (ids.has(panel.id))
            throw new Error(`${owner} repeats PluginView panel ${panel.id}.`);
        ids.add(panel.id);
        validateLocalizedText(panel.title, `${owner} PluginView panel title`);
        if (
            panel.content.kind === 'internal' &&
            typeof panel.content.viewId === 'string'
        ) {
            requireDescriptorId(panel.content.viewId, `${owner} internal view`);
        } else if (
            panel.content.kind !== 'html' ||
            !isNonBlankString(panel.content.html, 262_144)
        ) {
            throw new Error(
                `${owner} has an invalid sandboxed PluginView document.`,
            );
        }
    }
}
