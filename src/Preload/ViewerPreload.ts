import { ipcRenderer } from 'electron';
import { IPC_CHANNELS, type RendererMessages } from '../Common/IPC';
import { trackViewportMedia } from './ViewportMedia';
import { installDragDropTarget } from './DragDrop';
import { installEditableFocusReporter } from './EditableFocus';

const LOGIN_LABELS = ['sign in', 'log in', 'login', '로그인', 'ログイン'];
const LOGIN_SELECTORS = [
    [
        'netflix.com',
        '[data-uia*="login" i], a[href*="/login" i], button[aria-label*="login" i], button[aria-label*="sign in" i]',
    ],
    [
        'coupangplay.com',
        '[data-cy*="login" i], [data-testid*="login" i], a[href*="/login" i], button[aria-label*="login" i]',
    ],
] as const;

installDragDropTarget();
installEditableFocusReporter(true);
trackScrollbarActivity();

trackViewportMedia();
installExternalLoginGate();
installYouTubeDownloadMenu();

/** Installs the external login gate. */
function installExternalLoginGate(): void {
    const hostname = window.location.hostname
        .toLowerCase()
        .replace(/^www\./, '');
    const selector = LOGIN_SELECTORS.find(
        ([domain]) => hostname === domain || hostname.endsWith(`.${domain}`),
    )?.[1];
    if (!selector) return;
    const configuration = { selector, labels: LOGIN_LABELS };

    /** Determines whether the login control condition applies. */
    const isLoginControl = (target: EventTarget | null): boolean => {
        if (!(target instanceof Element)) return false;
        if (target.closest(configuration.selector)) return true;
        const candidate = target.closest('a,button,[role="button"]');
        if (!candidate) return false;
        const label = [
            candidate.getAttribute('aria-label'),
            candidate.getAttribute('title'),
            candidate.textContent,
        ]
            .filter(Boolean)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
        return configuration.labels.some((fallback) =>
            label.includes(fallback),
        );
    };

    document.addEventListener(
        'click',
        (event) => {
            if (
                document.documentElement?.dataset
                    .kawaikaraExternalLoginReady === 'true' ||
                !isLoginControl(event.target)
            ) {
                return;
            }
            event.preventDefault();
            event.stopImmediatePropagation();
        },
        true,
    );

    /** Installs the waiting style. */
    const installWaitingStyle = () => {
        if (document.getElementById('kawaikara-external-login-gate')) return;
        const style = document.createElement('style');
        style.id = 'kawaikara-external-login-gate';
        style.textContent = `${configuration.selector} {
      cursor: wait !important;
      filter: saturate(.35) !important;
      opacity: .72 !important;
    }`;
        (document.head ?? document.documentElement).append(style);
    };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', installWaitingStyle, {
            once: true,
        });
    } else {
        installWaitingStyle();
    }
}

/** Installs the you tube download menu. */
function installYouTubeDownloadMenu(): void {
    const hostname = window.location.hostname
        .toLowerCase()
        .replace(/^www\./, '');
    if (hostname !== 'youtube.com' && hostname !== 'm.youtube.com') {
        return;
    }

    document.addEventListener(
        'contextmenu',
        () => {
            void (
                ipcRenderer.invoke(
                    IPC_CHANNELS.application.messages,
                ) as Promise<RendererMessages>
            )
                .then(({ providerActions }) =>
                    scheduleDownloadMenuItem(providerActions.contextMenu),
                )
                .catch((error: unknown) =>
                    console.warn('Download menu localization failed.', error),
                );
        },
        true,
    );
}

/** Lets site and local scrollbar thumbs follow scroll activity without changing layout. */
function trackScrollbarActivity(): void {
    let fadeTimer: ReturnType<typeof setTimeout> | undefined;
    /** Performs the show scrollbar operation. */
    const showScrollbar = () => {
        document.documentElement?.setAttribute(
            'data-kawaikara-scrolling',
            'true',
        );
        if (fadeTimer !== undefined) clearTimeout(fadeTimer);
        fadeTimer = setTimeout(() => {
            fadeTimer = undefined;
            document.documentElement?.removeAttribute(
                'data-kawaikara-scrolling',
            );
        }, 850);
    };

    document.addEventListener('scroll', showScrollbar, true);
}

/** Schedules the download menu item. */
function scheduleDownloadMenuItem(label: string, attempt = 0): void {
    window.setTimeout(
        () => {
            if (!appendDownloadMenuItem(label) && attempt < 12) {
                scheduleDownloadMenuItem(label, attempt + 1);
            }
        },
        attempt === 0 ? 0 : 40,
    );
}

function appendDownloadMenuItem(labelText: string): boolean {
    const menu = document.querySelector<HTMLElement>(
        '.ytp-popup.ytp-contextmenu .ytp-panel-menu',
    );
    if (!menu) {
        return false;
    }
    const existing = menu.querySelector('[data-kawaikara-youtube-download]');
    if (existing) {
        const existingLabel = existing.querySelector('.ytp-menuitem-label');
        if (existingLabel) existingLabel.textContent = labelText;
        return true;
    }

    const item = document.createElement('div');
    item.className = 'ytp-menuitem';
    item.dataset.kawaikaraYoutubeDownload = 'true';
    item.setAttribute('role', 'menuitem');
    item.tabIndex = 0;

    const icon = document.createElement('div');
    icon.className = 'ytp-menuitem-icon';
    icon.textContent = '↓';
    icon.style.cssText =
        'display:flex;align-items:center;justify-content:center;font-size:20px;color:#fff';

    const label = document.createElement('div');
    label.className = 'ytp-menuitem-label';
    label.textContent = labelText;

    const content = document.createElement('div');
    content.className = 'ytp-menuitem-content';
    item.append(icon, label, content);

    /** Opens the downloader. */
    const openDownloader = (event: Event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
        menu.closest<HTMLElement>('.ytp-contextmenu')?.style.setProperty(
            'display',
            'none',
        );
        void ipcRenderer.invoke(
            IPC_CHANNELS.providerActions.request,
            window.location.href,
        );
    };
    item.addEventListener('click', openDownloader);
    item.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            openDownloader(event);
        }
    });
    menu.append(item);
    return true;
}
