/** Modifier flags shared by DOM and React keyboard events. */
type KeyboardModifiers = Pick<
    KeyboardEvent,
    'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'
>;

/** True when a DOM/React shortcut is modified; does not inspect key, repeat or composition. */
export function hasKeyboardModifiers(event: KeyboardModifiers): boolean {
    return event.ctrlKey || event.metaKey || event.altKey || event.shiftKey;
}

/** Native modifier flags without a dependency on the Electron runtime or its global types. */
interface NativeKeyboardModifiers {
    /** Control modifier state. */
    readonly control: boolean;
    /** Command/Windows modifier state. */
    readonly meta: boolean;
    /** Alt/Option modifier state. */
    readonly alt: boolean;
    /** Shift modifier state. */
    readonly shift: boolean;
}

/** True when a native Electron shortcut is modified; does not inspect event type. */
export function hasNativeKeyboardModifiers(
    input: NativeKeyboardModifiers,
): boolean {
    return input.control || input.meta || input.alt || input.shift;
}

/** Recognizes unmodified Space across Electron key aliases, excluding composition. */
export function isPlainSpaceInput(
    input: NativeKeyboardModifiers & {
        /** Logical key reported by Electron. */
        readonly key: string;
        /** Physical key code, when available. */
        readonly code?: string;
        /** Whether an input method owns this event. */
        readonly isComposing?: boolean;
    },
): boolean {
    if (input.isComposing || hasNativeKeyboardModifiers(input)) return false;
    return (
        input.code === 'Space' ||
        [' ', 'space'].includes(input.key.toLowerCase())
    );
}

/** Recognizes a single physical key press, excluding repeats and IME composition. */
export function isInitialKeyDown(input: {
    /** Native event phase; only keyDown begins an action. */
    type: string;
    /** Held-key repetitions must not restart one-shot actions. */
    isAutoRepeat?: boolean;
    /** IME-owned events remain with the text editor. */
    isComposing?: boolean;
}): boolean {
    return (
        input.type === 'keyDown' && !input.isAutoRepeat && !input.isComposing
    );
}
