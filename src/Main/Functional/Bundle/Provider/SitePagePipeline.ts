import { isInjectionIdentifier } from '../../../../Common/TextValidation';
import type { WebContents } from 'electron';
import type {
    Disposable,
    SiteLogger,
    SitePagePhase,
    SitePagePipeline,
} from '@kawaikara/site-api';

const PAGE_PHASES = new Set(['dom-ready', 'did-finish-load', 'frame-ready']);
const INJECTION_FRAMES = new Set(['main', 'all']);

/** Build the page-world execution pipeline owned by one active Site view. */
export function createSitePagePipeline(
    webContents: WebContents,
    logger: SiteLogger,
): SitePagePipeline {
    const injections = new Map<
        string,
        Parameters<SitePagePipeline['register']>[0]
    >();
    const disposables = new Set<Disposable>();
    let disposed = false;
    let documentRevision = 0;
    const onNavigation = (): void => {
        documentRevision++;
    };
    webContents.on('did-navigate', onNavigation);
    /** Returns the web contents. */
    const getWebContents = (): WebContents => {
        if (disposed || webContents.isDestroyed()) {
            throw new Error('The site WebContents is no longer active.');
        }
        return webContents;
    };
    /** Executes the operation. */
    const execute = async <T>(
        id: string,
        source: string,
        signal?: AbortSignal,
        userGesture = false,
    ): Promise<T> => {
        try {
            signal?.throwIfAborted();
            return (await getWebContents().executeJavaScript(
                source,
                userGesture === true,
            )) as T;
        } catch (error) {
            logger.warn(`Site page operation failed: ${id}`, error);
            throw error;
        }
    };
    /** Executes the in all frames. */
    const executeInAllFrames = async <T>(
        id: string,
        source: string,
        signal?: AbortSignal,
    ): Promise<readonly T[]> => {
        signal?.throwIfAborted();
        const frames = getWebContents().mainFrame.framesInSubtree.filter(
            (frame) => !frame.isDestroyed(),
        );
        // Execute sequentially. Electron temporarily attaches load listeners while
        // a frame is navigating, so unbounded Promise.all can trip EventEmitter's
        // listener warning on iframe-heavy providers.
        const values: T[] = [];
        let failures = 0;
        for (const frame of frames) {
            signal?.throwIfAborted();
            getWebContents();
            try {
                values.push((await frame.executeJavaScript(source)) as T);
            } catch {
                failures += 1;
            }
        }
        if (failures) {
            logger.debug(
                `Site page operation was unavailable in some frames: ${id}`,
                {
                    failed: failures,
                    total: frames.length,
                },
            );
        }
        return values;
    };
    /** Runs the operation. */
    const run = async (id: string, phase?: SitePagePhase): Promise<void> => {
        const injection = injections.get(id);
        if (!injection) throw new Error(`Unknown site page injection: ${id}`);
        try {
            const revision = documentRevision;
            const source =
                typeof injection.source === 'function'
                    ? await injection.source()
                    : injection.source;
            if (
                disposed ||
                injection.signal?.aborted ||
                injections.get(id) !== injection ||
                (phase === 'dom-ready' && revision !== documentRevision)
            )
                return;
            if (injection.frames === 'all')
                await executeInAllFrames(id, source, injection.signal);
            else if (phase === 'dom-ready') {
                // WebContents.executeJavaScript waits for did-stop-loading. The
                // current main frame already has a DOM for this lifecycle hook.
                await getWebContents().mainFrame.executeJavaScript(source);
            } else await execute(id, source, injection.signal);
        } catch (error) {
            logger.warn(`Site page injection failed: ${id}`, error);
        }
    };
    /** Handles the operation. */
    const on = (
        phase: Parameters<SitePagePipeline['on']>[0],
        listener: Parameters<SitePagePipeline['on']>[1],
    ): Disposable => {
        getWebContents();
        /** Performs the wrapped operation. */
        const wrapped = (): void => {
            if (disposed) return;
            void Promise.resolve(listener()).catch((error: unknown) => {
                logger.warn(`Site page ${phase} handler failed.`, error);
            });
        };
        if (phase === 'dom-ready') webContents.on('dom-ready', wrapped);
        else if (phase === 'did-finish-load') {
            webContents.on('did-finish-load', wrapped);
        } else {
            webContents.on('did-frame-finish-load', wrapped);
        }
        const disposable: Disposable = {
            dispose: () => {
                if (!disposables.delete(disposable)) return;
                if (webContents.isDestroyed()) return;
                if (phase === 'dom-ready')
                    webContents.off('dom-ready', wrapped);
                else if (phase === 'did-finish-load') {
                    webContents.off('did-finish-load', wrapped);
                } else {
                    webContents.off('did-frame-finish-load', wrapped);
                }
            },
        };
        disposables.add(disposable);
        return disposable;
    };

    return {
        register: (injection) => {
            getWebContents();
            if (!isInjectionIdentifier(injection.id)) {
                throw new Error(
                    `Invalid site page injection id: ${injection.id}`,
                );
            }
            if (injections.has(injection.id)) {
                throw new Error(
                    `Duplicate site page injection id: ${injection.id}`,
                );
            }
            const phases: SitePagePhase[] = [
                ...new Set<SitePagePhase>(
                    injection.phases ?? ['dom-ready', 'did-finish-load'],
                ),
            ];
            const lifecycleError = `Invalid site page injection lifecycle: ${injection.id}`;
            if (
                phases.length === 0 ||
                phases.some((phase) => !PAGE_PHASES.has(phase))
            ) {
                throw new Error(lifecycleError);
            }
            if (
                injection.frames !== undefined &&
                !INJECTION_FRAMES.has(injection.frames)
            ) {
                throw new Error(lifecycleError);
            }
            injections.set(injection.id, injection);
            const hooks = phases.map((phase) =>
                on(phase, () => run(injection.id, phase)),
            );
            if (injection.runImmediately) void run(injection.id);
            const registration: Disposable = {
                dispose: () => {
                    if (!disposables.delete(registration)) return;
                    injections.delete(injection.id);
                    hooks.forEach((hook) => hook.dispose());
                    // Teardown belongs to the host: Plugin authority is already
                    // revoked, so it must not use the activation AbortSignal.
                    if (!injection.cleanup || webContents.isDestroyed()) return;
                    const frames =
                        injection.frames === 'all'
                            ? webContents.mainFrame.framesInSubtree.filter(
                                  (frame) => !frame.isDestroyed(),
                              )
                            : [webContents];
                    for (const frame of frames) {
                        void frame
                            .executeJavaScript(injection.cleanup)
                            .catch((error) => {
                                logger.warn(
                                    `Site page cleanup failed: ${injection.id}`,
                                    error,
                                );
                            });
                    }
                },
            };
            disposables.add(registration);
            return registration;
        },
        refresh: run,
        execute,
        executeInAllFrames,
        on,
        sendKeyPress: (key) => {
            const contents = getWebContents();
            contents.sendInputEvent({ type: 'keyDown', keyCode: key });
            contents.sendInputEvent({ type: 'keyUp', keyCode: key });
        },
        dispose: () => {
            if (disposed) return;
            disposed = true;
            if (!webContents.isDestroyed())
                webContents.off('did-navigate', onNavigation);
            injections.clear();
            [...disposables].forEach((disposable) => disposable.dispose());
        },
    };
}
