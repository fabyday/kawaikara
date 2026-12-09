import { kawaiDownloaderIntegration } from '../../Functional/KawaiDownloaderAdapter';
import type { ProviderDownloadContext, ProviderDownloadResult } from '@kawaikara/site-api';
import { requestYouTubeDownloader } from '../../Functional/YouTubeDownloader';
import { AbstractUrlProvider, provider, webAuthenticationPolicy, matchesSiteUrlHost,
  VIDEO_CONTENT, type SiteContext,
  type NewWindowPolicy, type PictureInPictureSubtitleController,
  type ProviderPictureInPictureSession } from '@kawaikara/site-api';
import { resolveChzzkVideoContent } from './Inject/VideoContent';

/** Site identity and player policy; optional behavior belongs to attached Plugins. */
@provider({
  pictureInPicture: {
    pageRequestPolicy: 'allow',
    pageControlSelectors: [
      '.pzp-pc-pip-button',
      '.pzp-pc__pip-button',
      '.pzp-pc-ui-button[aria-label="PIP" i]',
      '.pzp-pc__setting-button[aria-label="PIP" i]',
      'button[label="PIP" i]',
    ],
  },
})
export class ChzzkProvider extends AbstractUrlProvider {
  /** External app protocol and permissions owned by this Provider Bundle. */
  static readonly externalAppIntegrations = [kawaiDownloaderIntegration];
  /**
   * Selects the companion for this Provider's download requests.
   * @param url - Validated Chzzk source address.
   * @param context - Desktop-owned external-app registry facade.
   * @returns Availability and handoff result; the caller owns missing-app presentation.
   */
  static onDownload(url: string, context: ProviderDownloadContext): Promise<ProviderDownloadResult> {
    return requestYouTubeDownloader(context, 'day.faby.kawai-downloader');
  }

  /** Publish before attached Plugins activate; App never interprets CHZZK routes. */
  constructor(context: SiteContext) {
    super(context);
    const registration = context.capabilities?.provide(VIDEO_CONTENT, {
      resolver: () => resolveChzzkVideoContent.toString(),
    });
    if (registration) this.subscriptions.add(registration);
  }
  /** The URL value. */
  protected readonly url = 'https://chzzk.naver.com/';

  /** Configure this player's captions through the shared, reversible PiP API. */
  createPictureInPictureSubtitleController(
    session: ProviderPictureInPictureSession,
  ): PictureInPictureSubtitleController {
    return session.createDomSubtitleController({
      /** Caption layers specific to this player. */
      overlaySelectors: [
        '.pzp-pc__subtitle',
        '.pzp-pc-subtitle',
        '.pzp-pc__caption',
      ],
    });
  }
  /** Handles the new window. */
  onNewWindow(url: string): NewWindowPolicy {
    // Channel/profile links inside Clips use target=_blank. They are ordinary
    // CHZZK navigation and belong in the existing viewer, not a second app
    // window. Naver and other authentication origins still need a real popup
    // with opener semantics and the shared Provider Session.
    if (matchesSiteUrlHost(url, ['chzzk.naver.com', 'm.naver.com'])) {
      return 'viewer';
    }
    return webAuthenticationPolicy(url, 'popup');
  }

  /** Keeps player buttons from taking the menu key; editors retain host-managed traversal. */
  getTabNavigationPolicy(url: string): 'controls' | 'menu' {
    return this.allowPictureInPicture(url) ? 'menu' : 'controls';
  }

  /** Performs the allow picture in picture operation. */
  allowPictureInPicture(value: string): boolean {
    const match = /^https:\/\/chzzk\.naver\.com(\/[^?#]*)?(?:[?#]|$)/i.exec(
      value,
    );
    const pathname = match?.[1] ?? '/';
    return /^\/(?:live|video|clips)\/[^/]+\/?$/.test(pathname);
  }

}
