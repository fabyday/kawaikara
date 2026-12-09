import { hasKeyboardModifiers } from '../Common/KeyboardInput';
import { ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../Common/IPC';

/** Reports editing independently from optional remote-page Tab ownership.
 * @param preservePageTabNavigation Enables control traversal and Escape release only for remote pages.
 * @remarks Escape releases Tab even if a page immediately restores focus. A pointer interaction
 * or another non-Tab key starts a new interaction. No keyboard event is consumed here.
 */
export function installEditableFocusReporter(
    preservePageTabNavigation = false,
): void {
    let lastValue: boolean | undefined;
    let lastTabNavigation: boolean | undefined;
    let navigationReleased = false;

    /** Performs the report operation. */
    const report = () => {
        const editing =
            document.hasFocus() && isEditableElement(getDeepActiveElement());
        if (editing !== lastValue) {
            lastValue = editing;
            ipcRenderer.send(IPC_CHANNELS.overlay.editingChanged, editing);
        }
        if (!preservePageTabNavigation) return;
        const active = getDeepActiveElement();
        const navigating =
            !navigationReleased &&
            document.hasFocus() &&
            isPageNavigationControl(active) &&
            (editing || !isFocusedMediaControl(active));
        if (navigating === lastTabNavigation) return;
        lastTabNavigation = navigating;
        ipcRenderer.send(IPC_CHANNELS.overlay.tabNavigationChanged, navigating);
    };

    /** Performs the report after focus change operation. */
    const reportAfterFocusChange = () => queueMicrotask(report);
    if (preservePageTabNavigation) {
        document.addEventListener(
            'keydown',
            (event) => {
                if (event.isComposing) return;
                if (event.key === 'Escape' && !hasKeyboardModifiers(event)) {
                    navigationReleased = true;
                    const active = getDeepActiveElement();
                    if (
                        isPageNavigationControl(active) &&
                        active instanceof HTMLElement
                    )
                        active.blur();
                    report();
                } else if (event.key !== 'Tab' && event.key !== 'Escape') {
                    navigationReleased = false;
                    report();
                }
            },
            true,
        );
        document.addEventListener(
            'pointerdown',
            () => {
                navigationReleased = false;
                reportAfterFocusChange();
            },
            true,
        );
    }
    window.addEventListener('focus', report, true);
    window.addEventListener('blur', reportAfterFocusChange, true);
    document.addEventListener('focusin', report, true);
    document.addEventListener('focusout', reportAfterFocusChange, true);
    document.addEventListener('DOMContentLoaded', report, { once: true });
    report();
}

/** Returns the deep active element. */
function getDeepActiveElement(): Element | null {
    let activeElement: Element | null = document.activeElement;
    while (activeElement?.shadowRoot?.activeElement) {
        activeElement = activeElement.shadowRoot.activeElement;
    }
    return activeElement;
}

function isEditableElement(element: Element | null): boolean {
    if (!element) return false;
    if (
        element instanceof HTMLTextAreaElement ||
        element instanceof HTMLSelectElement
    ) {
        return !element.disabled;
    }
    if (element instanceof HTMLInputElement) {
        return !element.disabled && !NON_EDITABLE_INPUT_TYPES.has(element.type);
    }
    if (element instanceof HTMLElement) {
        return (
            element.isContentEditable ||
            Boolean(element.closest('[contenteditable="true"]')) ||
            ['textbox', 'searchbox', 'combobox', 'spinbutton'].includes(
                element.getAttribute('role') ?? '',
            )
        );
    }
    return false;
}

/** Defines the shared non editable input types constant. */
const NON_EDITABLE_INPUT_TYPES = new Set([
    'button',
    'checkbox',
    'color',
    'file',
    'hidden',
    'image',
    'radio',
    'range',
    'reset',
    'submit',
]);

/** Recognizes focused page controls, including accessible custom controls and open shadow roots. */
function isPageNavigationControl(element: Element | null): boolean {
    if (
        !element ||
        element.closest('[inert], [aria-disabled="true"]') ||
        element.matches(':disabled')
    )
        return false;
    if (isEditableElement(element)) return true;
    if (
        element.matches(
            'button, input:not([type="hidden"]), a[href], area[href], summary',
        )
    )
        return true;
    if (element instanceof HTMLElement && element.tabIndex >= 0) return true;
    return [
        'button',
        'checkbox',
        'radio',
        'link',
        'switch',
        'tab',
        'menuitem',
        'menuitemcheckbox',
        'menuitemradio',
        'slider',
    ].includes(element.getAttribute('role') ?? '');
}

/**
 * Recognizes focused media and controls over a visible media box without site selectors.
 * @param element - Deep focused element, including controls inside an open shadow root.
 * @returns Whether a non-editable control should yield Tab to the application shortcut.
 * @remarks Forms and dialogs keep their own traversal even when drawn over a player.
 * Only focus reports perform this bounded media query; no timer or page-wide observer runs.
 */
function isFocusedMediaControl(element: Element | null): boolean {
    if (!(element instanceof HTMLElement)) return false;
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    // Check every containing shadow boundary before deciding: a dialog outside a
    // shadow root must still protect the controls hosted inside that root.
    const roots: (Document | ShadowRoot)[] = [];
    let current: Element = element;
    for (;;) {
        if (
            current.closest(
                'form, dialog, [role="dialog"], [role="alertdialog"]',
            )
        )
            return false;
        const root = current.getRootNode();
        if (root instanceof Document) {
            roots.push(root);
            break;
        }
        if (!(root instanceof ShadowRoot)) return false;
        roots.push(root);
        current = root.host;
    }
    for (const root of roots) {
        for (const media of Array.from(
            root.querySelectorAll('video, audio[controls]'),
        )) {
            const box = media.getBoundingClientRect();
            if (
                box.width <= 0 ||
                box.height <= 0 ||
                box.right <= 0 ||
                box.bottom <= 0 ||
                box.left >= window.innerWidth ||
                box.top >= window.innerHeight
            )
                continue;
            const style = getComputedStyle(media);
            if (style.visibility !== 'visible' || style.opacity === '0')
                continue;
            if (element === media) return true;
            if (
                x >= box.left &&
                x <= box.right &&
                y >= box.top &&
                y <= box.bottom
            )
                return true;
        }
    }
    return false;
}
