import type { Input } from 'electron';
import type { ProviderActionShortcutInfo } from '../../../Common/IPC';
import { matchesAccelerator } from './Accelerator';

/**
 * Leaves declared renderer actions in the DOM input path without consuming them.
 * @param input - Native keyboard input observed by the host.
 * @param shortcuts - Only the active Provider's descriptor actions.
 * @param overrides - Persisted accelerator overrides, including empty values to disable.
 * @returns Whether the Provider renderer owns this key or a declared modifier variant.
 */
export function matchesRendererShortcut(
    input: Input,
    shortcuts: readonly ProviderActionShortcutInfo[],
    overrides: Readonly<Record<string, string>>,
): boolean {
    return shortcuts.some((shortcut) => {
        if (shortcut.target !== 'renderer') return false;
        const key = overrides[shortcut.id] ?? shortcut.defaultKey;
        if (!key.trim()) return false;
        return matchesAccelerator(input, key, shortcut.modifierVariants);
    });
}
