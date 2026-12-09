import {
    matchKeyboardShortcut,
    type ShortcutModifier,
} from '@kawaikara/site-api';
import { getPrimaryShortcutModifier } from '../../Platform/Keyboard';
import type { Input } from 'electron';

/**
 * Adapts native input to the same accelerator rules used by local Provider documents.
 * @param input - Native key/code and modifier flags; no event ownership is changed here.
 * @param accelerator - Configured accelerator; empty values disable a binding.
 * @param allowedExtras - Optional modifiers declared by the active Provider.
 * @returns Whether the shared matcher accepts this input on the host platform.
 * @remarks Event phase, repetition, IME and editor policy belong to the dispatcher.
 */
export function matchesAccelerator(
    input: Input,
    accelerator: string,
    allowedExtras: readonly ShortcutModifier[] = [],
): boolean {
    return matchKeyboardShortcut(
        input,
        accelerator,
        getPrimaryShortcutModifier() === 'meta' ? 'darwin' : 'win32',
        allowedExtras,
    ).matched;
}
