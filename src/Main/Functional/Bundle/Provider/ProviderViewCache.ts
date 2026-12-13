import type { Session, WebContentsView } from 'electron';

/** Bound the cost of rapid A/B switching to one detached renderer. */
const IDLE_TIMEOUT_MS = 30_000;
/** Close pages that block or veto the blank navigation. */
const RESET_TIMEOUT_MS = 1_500;

/** A single detached remote view, available only after its old document is gone. */
export class ProviderViewCache {
    private idle?: { id: string; view: WebContentsView; ready: boolean };
    private timeout?: NodeJS.Timeout;

    /** Never wait for a pending reset or share a view across Providers or Sessions. */
    take(id: string, session: Session): WebContentsView | undefined {
        const entry = this.idle;
        if (!entry || entry.id !== id) return;
        const contents = entry.view.webContents;
        if (
            !entry.ready ||
            contents.isDestroyed() ||
            contents.isCrashed() ||
            contents.session !== session ||
            contents.getURL() !== 'about:blank' ||
            contents.isLoadingMainFrame()
        ) {
            this.clear();
            return;
        }
        clearTimeout(this.timeout);
        this.idle = undefined;
        return entry.view;
    }

    /** Reset offscreen without making the incoming Provider wait for page teardown. */
    park(id: string, view: WebContentsView): void {
        const entry = { id, view, ready: false };
        this.idle = entry;
        const discard = () => {
            if (this.idle === entry) this.clear();
        };
        this.timeout = setTimeout(discard, RESET_TIMEOUT_MS);
        const contents = view.webContents;
        void contents
            .loadURL('about:blank')
            .then(() => {
                if (this.idle !== entry) return;
                if (
                    contents.isDestroyed() ||
                    contents.getURL() !== 'about:blank'
                ) {
                    discard();
                    return;
                }
                contents.navigationHistory.clear();
                clearTimeout(this.timeout);
                this.timeout = setTimeout(discard, IDLE_TIMEOUT_MS);
                entry.ready = true;
            })
            .catch(discard);
    }

    /** Release the idle renderer on eviction, timeout or viewer shutdown. */
    clear(): void {
        const entry = this.idle;
        if (!entry) return;
        this.idle = undefined;
        clearTimeout(this.timeout);
        const contents = entry.view.webContents;
        if (!contents.isDestroyed()) contents.close();
    }
}
