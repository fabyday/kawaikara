import { toggleNetflixPlayback } from './Inject/Playback';
import {
  AbstractUrlProvider,
  serializePageInjection,
  createExternalLoginFlow,
  isSiteLoginNavigation,
  provider,
  type SiteExternalLoginFlow,
  type PictureInPictureSubtitleController,
  type ProviderPictureInPictureSession,
} from '@kawaikara/site-api';
/** Implements the Netflix site provider. */
@provider({})
export class NetflixProvider extends AbstractUrlProvider {
  /** The URL value. */
  protected readonly url = 'https://www.netflix.com/';

  /** Configure this player's captions through the shared, reversible PiP API. */
  createPictureInPictureSubtitleController(
    session: ProviderPictureInPictureSession,
  ): PictureInPictureSubtitleController {
    return session.createDomSubtitleController({
      /** Caption layers specific to this player. */
      overlaySelectors: [
        '.player-timedtext',
        '.player-timedtext-text-container',
        '[data-uia="player-subtitle"]',
      ],
    });
  }
  /** The login flow value. */
  private loginFlow?: SiteExternalLoginFlow;
  /** Whether Netflix redirected the stored Session to its blocked login page. */
  private loginNavigationBlocked = false;

  /** Loads Netflix, recovering an expired stored login Session once. */
  async load(): Promise<void> {
    this.loginNavigationBlocked = false;
    try {
      await super.load();
      return;
    } catch (error) {
      if (
        !this.loginNavigationBlocked ||
        !isFailedNavigation(error) ||
        !this.context.cookies
      ) {
        throw error;
      }
    }

    // Netflix can redirect an expired authenticated Session through /browse
    // and then directly to /login. The Provider deliberately keeps /login out
    // of the embedded viewer because authentication belongs to the external
    // browser. Once Netflix has rejected that Session, its cookies no longer
    // represent a usable login and leave the viewer on an empty document.
    const clearedCookieCount = await this.context.cookies.clear({
      domains: ['netflix.com'],
    });
    this.context.logger.warn(
      'Netflix rejected the stored login Session; cleared its cookies and restored the public page.',
      { clearedCookieCount },
    );
    this.loginNavigationBlocked = false;
    await this.context.viewer.loadURL(this.url);
    await this.loginFlow?.refresh();
  }

  /** Performs the before load operation. */
  protected async beforeLoad(): Promise<void> {
    this.loginFlow = createExternalLoginFlow(this.context, {
      id: 'netflix',
      selector:
        '[data-uia*="login" i], a[href*="/login" i], button[aria-label*="login" i], button[aria-label*="sign in" i]',
      fallbackLabels: ['sign in', 'log in', 'login', '로그인', 'ログイン'],
      login: () => ({
        startUrl: 'https://www.netflix.com/login',
        completionUrlPattern: '/browse(?:[/?#]|$)',
        // Restore the public home page on both completion and cancellation.
        // Loading /browse without a completed login redirects to /login,
        // which this Provider intentionally blocks inside the embedded view.
        returnUrl: 'https://www.netflix.com/',
        // Match the working main-branch cookie conversion. Netflix expects
        // its login cookies to be written from an HTTPS domain scope; keeping
        // Patchright host-only scope can leave a conflicting Electron cookie.
        cookieImportMode: 'domain-scoped-https',
        // Third-party cookies can already exist with a different scope in a shared profile.
        cookieImportDomains: ['netflix.com'],
        // Replace Netflix's stale device/session state, not unrelated sites in
        // a user-assigned shared profile. Validate both auth cookies first.
        resetSessionOrigins: ['https://netflix.com', 'https://www.netflix.com'],
        cookieSettleMs: 750,
        requiredCookies: [
          { name: 'NetflixId', domain: 'netflix.com' },
          { name: 'SecureNetflixId', domain: 'netflix.com' },
        ],
        strictCookieSynchronization: true,
        siteTitle: 'Netflix',
        locale: this.context.locale?.app,
      }),
    });
    this.subscriptions.add(this.loginFlow);
  }

  /** Handles the action. */
  async onAction(action: string): Promise<boolean> {
    if (action === 'netflix.toggle-playback') {
      if (!this.context.page) return false;
      return this.context.page.execute<boolean>(
        'netflix.playback.toggle',
        serializePageInjection(toggleNetflixPlayback),
        undefined,
        true,
      );
    }
    return this.loginFlow?.handleAction(action) ?? false;
  }

  /** Performs the allow navigation operation. */
  allowNavigation(url: string): boolean {
    const login = isSiteLoginNavigation(url, ['netflix.com'], ['/login']);
    if (login) this.loginNavigationBlocked = true;
    return !login;
  }

  /** Space always means playback on watch routes, regardless of the last clicked control. */
  getSpaceKeyAction(url: string): string | undefined {
    return isNetflixWatchPage(url) ? 'netflix.toggle-playback' : undefined;
  }

  /** Player controls yield Tab to the App; login and browsing keep page traversal. */
  getTabNavigationPolicy(url: string): 'controls' | 'menu' {
    return isNetflixWatchPage(url) ? 'menu' : 'controls';
  }

  /** Allows PiP only on an actual playback route. */
  allowPictureInPicture(value: string): boolean {
    return isNetflixWatchPage(value);
  }
}

/** Determines whether Electron rejected a guarded main-frame navigation. */
function isFailedNavigation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'ERR_FAILED'
  );
}

/** Recognizes Netflix playback URLs without confusing previews or login pages with a player. */
function isNetflixWatchPage(value: string): boolean {
  try {
    const url = new URL(value);
    if (!/(^|\.)netflix\.com$/i.test(url.hostname)) return false;
    return /^\/watch\/[^/]+/.test(url.pathname);
  } catch {
    return false;
  }
}
