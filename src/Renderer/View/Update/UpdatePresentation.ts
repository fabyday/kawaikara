import type { ApplicationUpdatePanelState } from '../../../Common/IPC';
import { UpdatePanelLabels } from './Types';

/** Returns the progress value. */
export function getProgressValue(
    state: ApplicationUpdatePanelState,
): number | null {
    if (state.phase === 'preparing' || state.phase === 'installing')
        return null;
    if (state.phase === 'checking') return null;
    if (state.phase === 'downloading') return state.progress?.percent ?? 0;
    if (state.phase === 'downloaded' || state.phase === 'up-to-date')
        return 100;
    return 0;
}

/** Returns the phase copy. */
export function getPhaseCopy(
    state: ApplicationUpdatePanelState,
    labels: UpdatePanelLabels,
) {
    switch (state.phase) {
        case 'preparing':
            return {
                /** The verification title. */
                title: labels.preparingTitle,
                /** The verification description. */
                description: labels.preparingDescription,
            };
        case 'installing':
            return {
                /** The handoff title. */
                title: labels.installingTitle,
                /** The handoff description. */
                description: labels.automaticRestartDescription,
            };
        case 'checking':
            return {
                title: labels.checkingTitle,
                description: labels.checkingDescription,
            };
        case 'available':
            return {
                title: labels.availableTitle,
                description: labels.availableDescription,
            };
        case 'downloading':
            return {
                title: labels.downloadingTitle,
                description: undefined,
            };
        case 'downloaded':
            return {
                title: labels.downloadedTitle,
                description: labels.automaticRestartDescription,
            };
        case 'up-to-date':
            return {
                title: labels.currentTitle,
                description: labels.currentDescription,
            };
        case 'unsupported':
            return {
                title: labels.unsupportedTitle,
                description: labels.unsupportedDescription,
            };
        case 'error':
            if (state.errorStage === 'install') {
                return {
                    title: labels.installErrorTitle,
                    description:
                        state.errorCode === 'ERR_UPDATER_INVALID_SIGNATURE'
                            ? labels.signatureErrorDescription
                            : labels.installErrorDescription,
                };
            }
            if (state.errorStage === 'download') {
                return {
                    title: labels.downloadErrorTitle,
                    description:
                        state.errorCode === 'ERR_UPDATER_INVALID_SIGNATURE'
                            ? labels.signatureErrorDescription
                            : labels.downloadErrorDescription,
                };
            }
            return {
                title: labels.errorTitle,
                description: labels.errorDescription,
            };
    }
}

/** Performs the version summary operation. */
export function versionSummary(
    state: ApplicationUpdatePanelState,
    labels: UpdatePanelLabels,
): string {
    const current = `${labels.currentVersion} ${state.currentVersion}`;
    return state.latestVersion && state.latestVersion !== state.currentVersion
        ? `${current} → ${labels.nextVersion} ${state.latestVersion}`
        : current;
}

/** Formats the channel. */
export function formatChannel(
    channel: ApplicationUpdatePanelState['channel'],
    labels: UpdatePanelLabels,
): string {
    return labels[channel];
}

/** Formats the progress. */
export function formatProgress(value: number): string {
    return `${Math.round(Math.max(0, Math.min(100, value)))}%`;
}

/** Formats the bytes. */
export function formatBytes(value: number): string {
    if (!Number.isFinite(value) || value <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), 3);
    const amount = value / 1024 ** index;
    return `${amount >= 10 || index === 0 ? amount.toFixed(0) : amount.toFixed(1)} ${units[index]}`;
}
