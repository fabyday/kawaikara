import type { AppLocale } from '../../../Common/IPC';
import type {
    AppMessages,
    RendererMessages,
} from '../../../Common/Localization/Messages';

import { getLocaleMessages, resolveAppLocale } from './Locale';

/** Returns the app messages. */
export function getAppMessages(
    locale: AppLocale,
    systemLocale: string,
): AppMessages {
    return getLocaleMessages(locale, systemLocale).app;
}

/** Selects host-owned UI sections for the current language; Provider catalogs stay with their owners. */
export function getApplicationMessages(
    locale: AppLocale,
    systemLocale: string,
): RendererMessages {
    const resolved = resolveAppLocale(locale, systemLocale);
    const messages = getLocaleMessages(locale, systemLocale);
    return {
        locale: resolved,
        presentation: messages.presentation,
        /** Localized update panel copy. */
        update: messages.update,
        /** Localized generic Provider action copy. */
        providerActions: messages.providerActions,
        app: messages.app,
        logViewer: messages.logViewer,
    };
}
