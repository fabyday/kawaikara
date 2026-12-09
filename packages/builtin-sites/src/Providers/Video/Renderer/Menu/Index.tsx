import { createRoot } from 'react-dom/client';
import { connectProviderPanel } from '@kawaikara/site-api';
import '@kawaikara/kawai-ui/styles.css';
import './LibraryPanel.css';
import { VideoLibraryMenuPanel } from './VideoLibraryMenuPanel';

/** Mounts the Provider-owned menu document after receiving its scoped Site API connection. */
async function mountLibraryPanel(): Promise<void> {
    const client = await connectProviderPanel();
    const root = document.getElementById('root');
    if (!root) throw new Error('Panel root is missing.');
    const media = matchMedia('(prefers-color-scheme: light)');
    /** Applies the host preference without importing host renderer code or styles. */
    const applyTheme = () => {
        const light =
            client.context.theme === 'light' ||
            (client.context.theme === 'system' && media.matches);
        document.documentElement.classList.toggle('kawai-theme-light', light);
        document.documentElement.classList.toggle('kawai-theme-dark', !light);
        document.documentElement.style.colorScheme = light ? 'light' : 'dark';
    };
    applyTheme();
    media.addEventListener('change', applyTheme);
    window.addEventListener('error', (event) =>
        client.reportError(event.message),
    );
    window.addEventListener('unhandledrejection', (event) =>
        client.reportError(String(event.reason)),
    );
    createRoot(root).render(
        <VideoLibraryMenuPanel
            client={client}
            locale={client.context.locale}
            refreshKey={0}
            onError={(message) => client.reportError(message)}
        />,
    );
}
void mountLibraryPanel().catch((error) => {
    console.error(error);
});
