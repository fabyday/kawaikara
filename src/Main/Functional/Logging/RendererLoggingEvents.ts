import { createHash } from 'node:crypto';
import { summarizeLogText } from './LogMessageSummary';
import type { WebContents } from 'electron';
import { formatConsoleSource } from './Logging';
import type { createScopedLogger } from './LogTransport';
import type { ApplicationLogSourceId } from './LogTypes';

/** Registers renderer console and responsiveness diagnostics without retaining a manager.
 * @param getLogger Factory that applies source and location policy.
 * @param webContents Renderer whose lifetime bounds these subscriptions.
 * @param source Registered application log source.
 * @param includeMessage Optional console filter, evaluated before a message is logged.
 * @param location Base call location; console filenames are appended.
 * @returns Idempotent disposer, also invoked on renderer destruction.
 */
export function connectRendererLogging(
    getLogger: typeof createScopedLogger,
    webContents: WebContents,
    source: ApplicationLogSourceId,
    includeMessage: (message: string) => boolean = () => true,
    location?: string,
): () => void {
    const rendererLog = getLogger(source, location);
    let previousKey: string | undefined;
    let repeated = 0;
    let repeatLog: ((message: string) => void) | undefined;
    let repeatTimer: ReturnType<typeof setTimeout> | undefined;
    /** Emits a bounded repetition summary before changing source or disposing. */
    const flushRepeats = () => {
        clearTimeout(repeatTimer);
        repeatTimer = undefined;
        if (repeated)
            repeatLog?.(
                `Previous console message repeated ${repeated} additional times.`,
            );
        repeated = 0;
        repeatLog = undefined;
        previousKey = undefined;
    };
    /** Handles the console message. */
    const handleConsoleMessage = (
        details: Electron.Event<Electron.WebContentsConsoleMessageEventParams>,
    ) => {
        if (!includeMessage(details.message)) return;
        const key = createHash('sha256')
            .update(
                JSON.stringify([
                    details.level,
                    details.sourceId,
                    details.lineNumber,
                    details.message,
                ]),
            )
            .digest('hex');
        if (key === previousKey) {
            repeated += 1;
            return;
        }
        flushRepeats();
        previousKey = key;
        repeatTimer = setTimeout(flushRepeats, 5000);
        repeatTimer.unref();
        const message = summarizeLogText(details.message);
        const consoleSource = formatConsoleSource(
            details.sourceId,
            details.lineNumber,
        );
        const consoleLocation = consoleSource.split(/[\\/]/).at(-1);
        const targetLocation = [location, consoleLocation]
            .filter((value): value is string => Boolean(value))
            .join('/');
        const targetLog = targetLocation
            ? getLogger(source, targetLocation)
            : rendererLog;
        const level = details.level;
        repeatLog = (text: string) => {
            switch (level) {
                case 'error':
                    targetLog.error(text);
                    break;
                case 'warning':
                    targetLog.warn(text);
                    break;
                case 'debug':
                    targetLog.debug(text);
                    break;
                default:
                    targetLog.info(text);
            }
        };
        repeatLog(message);
    };
    /** Handles the unresponsive. */
    const handleUnresponsive = () =>
        rendererLog.warn('Renderer became unresponsive.');
    /** Handles the responsive. */
    const handleResponsive = () =>
        rendererLog.info('Renderer became responsive again.');
    /** Releases the operation. */
    const dispose = () => {
        flushRepeats();
        webContents.off('console-message', handleConsoleMessage);
        webContents.off('unresponsive', handleUnresponsive);
        webContents.off('responsive', handleResponsive);
        webContents.off('destroyed', dispose);
    };

    webContents.on('console-message', handleConsoleMessage);
    webContents.on('unresponsive', handleUnresponsive);
    webContents.on('responsive', handleResponsive);
    webContents.once('destroyed', dispose);
    return dispose;
}
