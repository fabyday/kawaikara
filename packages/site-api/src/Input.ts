/** Canonical accelerator keys shared by the host and local Provider documents.
 * These are binding and trusted-input names, not necessarily DOM event.key values:
 * Down corresponds to ArrowDown and Space to a space character. Match DOM events
 * with matchKeyboardShortcut or registerViewShortcuts instead of direct equality. */
export const ShortcutKey = Object.freeze({
    /** Cancels or returns from the current local UI. */ Escape: 'Escape',
    /** Space bar. */ Space: 'Space',
    /** Left arrow. */ Left: 'Left',
    /** Right arrow. */ Right: 'Right',
    /** Up arrow. */ Up: 'Up',
    /** Down arrow. */ Down: 'Down',
    /** Physical comma key, including non-Latin layouts. */ Comma: 'Comma',
    /** Physical period key. */ Period: '.',
} as const);

/** Modifier names independent of DOM and Electron property spelling. */
export const ShortcutModifier = Object.freeze({
    /** Control key. */ Control: 'control',
    /** Alt or Option key. */ Alt: 'alt',
    /** Command or Windows key. */ Meta: 'meta',
    /** Shift key. */ Shift: 'shift',
} as const);
/** One normalized modifier name. */
export type ShortcutModifier =
    (typeof ShortcutModifier)[keyof typeof ShortcutModifier];

/** Keyboard data shared by native input adapters and DOM input adapters. */
export interface ShortcutInput {
    /** Logical key reported by the input source. */ readonly key: string;
    /** Optional physical key code. */ readonly code?: string;
    /** Control state. */ readonly control: boolean;
    /** Command or Windows state. */ readonly meta: boolean;
    /** Alt or Option state. */ readonly alt: boolean;
    /** Shift state. */ readonly shift: boolean;
}
/** Result of matching a configured shortcut. */
export interface ShortcutMatch {
    /** Whether the accelerator and all modifiers match. */ readonly matched: boolean;
    /** Allowed modifiers added beyond the configured accelerator. */ readonly extraModifiers: readonly ShortcutModifier[];
}
/** Normalizes accelerator aliases consistently for native and DOM callers. */
function normalizeKey(value: string): string {
    const key = value.toLowerCase();
    const aliases: Readonly<Record<string, string>> = {
        arrowleft: 'left',
        arrowright: 'right',
        arrowup: 'up',
        arrowdown: 'down',
        return: 'enter',
        esc: 'escape',
        space: ' ',
        spacebar: ' ',
        comma: ',',
        period: '.',
    };
    return aliases[key] ?? key;
}
/** Uses physical printable keys so user shortcuts survive keyboard layout changes. */
function inputKey(input: ShortcutInput): string {
    if (/^Key[A-Z]$/i.test(input.code ?? ''))
        return input.code!.slice(3).toLowerCase();
    if (/^Digit[0-9]$/.test(input.code ?? '')) return input.code!.slice(5);
    if (/^Numpad[0-9]$/.test(input.code ?? '')) return input.code!.slice(6);
    if (input.code === 'Comma') return ',';
    if (input.code === 'Period') return '.';
    return normalizeKey(input.key);
}
/**
 * Matches an accelerator without taking ownership of an input event.
 * @param input - Normalized key/code and modifier flags from the host or DOM adapter.
 * @param accelerator - Configured accelerator; an empty string disables the binding.
 * @param platform - Host platform used for CommandOrControl, such as darwin or win32.
 * @param allowedExtras - Modifiers allowed in addition to the configured accelerator.
 * @returns A match and only its additional modifiers; domain-specific effects remain with the Provider.
 */
export function matchKeyboardShortcut(
    input: ShortcutInput,
    accelerator: string,
    platform: string,
    allowedExtras: readonly ShortcutModifier[] = [],
): ShortcutMatch {
    const parts = accelerator
        .split('+')
        .map((part) => part.trim().toLowerCase())
        .filter(Boolean);
    const key = parts.pop();
    const miss: ShortcutMatch = { matched: false, extraModifiers: [] };
    if (!key) return miss;
    const required = new Set<ShortcutModifier>();
    for (const part of parts) {
        switch (part) {
            case 'commandorcontrol':
            case 'cmdorctrl':
                required.add(
                    platform === 'darwin' || /mac/i.test(platform)
                        ? ShortcutModifier.Meta
                        : ShortcutModifier.Control,
                );
                break;
            case 'command':
            case 'cmd':
            case 'super':
                required.add(ShortcutModifier.Meta);
                break;
            case 'control':
            case 'ctrl':
                required.add(ShortcutModifier.Control);
                break;
            case 'alt':
            case 'option':
                required.add(ShortcutModifier.Alt);
                break;
            case 'shift':
                required.add(ShortcutModifier.Shift);
                break;
            default:
                return miss;
        }
    }
    const extraModifiers: ShortcutModifier[] = [];
    for (const modifier of Object.values(ShortcutModifier)) {
        if (required.has(modifier)) {
            if (!input[modifier]) return miss;
        } else if (input[modifier]) {
            if (!allowedExtras.includes(modifier)) return miss;
            extraModifiers.push(modifier);
        }
    }
    return inputKey(input) === normalizeKey(key)
        ? { matched: true, extraModifiers }
        : miss;
}

/** A local document's declarative action binding. */
export interface ViewShortcut<Action extends string = string> {
    /** Domain action delivered to the Provider UI. */ readonly action: Action;
    /** Resolved accelerator, including the user's override or an empty disabled value. */ readonly accelerator: string;
    /** Additional modifiers accepted without changing the configured shortcut. */ readonly modifierVariants?: readonly ShortcutModifier[];
    /** Allows held-key actions; false by default. Repeats are consumed either way. */ readonly repeat?: boolean;
    /** Explicit opt-in for actions such as closing an editor panel. */ readonly allowInEditable?: boolean;
}
/** Semantic input delivered after the SDK consumes a matching DOM event. */
export interface ViewShortcutAction<Action extends string = string> {
    /** Matched Provider action. */ readonly action: Action;
    /** Modifiers added beyond those already required by the accelerator. */ readonly extraModifiers: readonly ShortcutModifier[];
    /** Whether this is a held-key repetition. */ readonly repeat: boolean;
}
/** Recognizes native editors, ARIA text editors and inherited contenteditable state. */
function isEditableTarget(target: EventTarget | null): boolean {
    const element = target as HTMLElement | null;
    if (!element || typeof element.closest !== 'function') return false;
    if (element.isContentEditable) return true;
    const field = element.closest(
        'input, textarea, select, [role="textbox"], [role="searchbox"], [role="combobox"]',
    );
    return Boolean(
        field &&
            !(
                field.tagName === 'INPUT' &&
                field.getAttribute('type') === 'range'
            ),
    );
}
/**
 * Registers synchronous DOM matching and delivers only declared semantic actions.
 * @param target - The local document window; no global hooks or IPC listeners are installed.
 * @param platform - Host platform used to interpret CommandOrControl.
 * @param shortcuts - Ordered bindings; the first matching declaration owns the key.
 * @param onAction - Runs after matching and event cancellation. Handle asynchronous errors in the caller.
 * @returns Idempotent cleanup, suitable for a React effect's return value.
 * @remarks IME composition and previously canceled events are preserved. Editors retain
 * their keys unless a binding explicitly opts in. Unmatched keys keep native DOM behavior.
 */
export function registerViewShortcuts<Action extends string>(
    target: Window,
    platform: string,
    shortcuts: readonly ViewShortcut<Action>[],
    onAction: (event: ViewShortcutAction<Action>) => void,
): () => void {
    let active = true;
    /** Converts DOM input once and consumes at most one declared action. */
    const handle = (event: KeyboardEvent): void => {
        if (!active || event.defaultPrevented || event.isComposing) return;
        const editable = isEditableTarget(
            event.composedPath()[0] ?? event.target,
        );
        const input: ShortcutInput = {
            key: event.key,
            code: event.code,
            control: event.ctrlKey,
            meta: event.metaKey,
            alt: event.altKey,
            shift: event.shiftKey,
        };
        for (const binding of shortcuts) {
            if (editable && !binding.allowInEditable) continue;
            const match = matchKeyboardShortcut(
                input,
                binding.accelerator,
                platform,
                binding.modifierVariants,
            );
            if (!match.matched) continue;
            event.preventDefault();
            event.stopImmediatePropagation();
            if (!event.repeat || binding.repeat)
                onAction({
                    action: binding.action,
                    extraModifiers: match.extraModifiers,
                    repeat: event.repeat,
                });
            return;
        }
    };
    target.addEventListener('keydown', handle, true);
    return () => {
        if (!active) return;
        active = false;
        target.removeEventListener('keydown', handle, true);
    };
}
