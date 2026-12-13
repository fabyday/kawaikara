import { Button, Flex, Head, Text } from '@kawaikara/kawai-ui';
import type { RefObject } from 'react';
import type { AppMessages, PreferencePatch } from '../../../Common/IPC';
import {
    PREFERENCE_DEFAULTS,
    type PreferenceSection,
} from '../../../Common/PreferenceDefaults';
import { ResetShortcutIcon } from './Shortcuts/ShortcutSection';

/** Confirm a tab-scoped draft change without touching any stored application data. */
export function SectionReset({
    section,
    messages,
    disabled,
    dialog,
    onReset,
}: {
    readonly section: PreferenceSection;
    readonly messages: AppMessages;
    readonly disabled: boolean;
    readonly dialog: RefObject<HTMLDialogElement | null>;
    readonly onReset: (patch: PreferencePatch) => void;
}) {
    if (section === 'app-info') return null;

    const { common } = messages;
    const label = {
        general: messages.general.general,
        profiles: messages.profiles.browserProfiles,
        shortcuts: messages.keyboard.shortcuts,
        advanced: messages.general.advanced,
        bundles: messages.bundle.bundles,
        developer: messages.development.developer,
    }[section];
    const detail =
        section === 'profiles'
            ? messages.profiles.restoreDefaultProfilesDescription
            : section === 'advanced'
              ? common.resetAdvancedInfo
              : section === 'bundles'
                ? common.resetBundlesInfo
                : undefined;
    return (
        <>
            <Button
                disabled={disabled}
                variant="secondary"
                size="sm"
                className="preference-section-reset"
                onClick={() => dialog.current?.showModal()}>
                <ResetShortcutIcon />
                {common.resetSection.replace('{section}', label)}
            </Button>
            <dialog
                ref={dialog}
                className="preference-dialog preference-reset-dialog"
                aria-labelledby="reset-section-title"
                aria-describedby="reset-section-description">
                <Head id="reset-section-title" level={2} size="sm">
                    {common.resetSectionTitle.replace('{section}', label)}
                </Head>
                <Text id="reset-section-description" size="sm" tone="muted">
                    {detail && detail + ' '}
                    {common.resetSectionDescription}
                </Text>
                <Flex justify="end" gap="sm">
                    <Button
                        variant="ghost"
                        onClick={() => dialog.current?.close()}>
                        {common.cancel}
                    </Button>
                    <Button
                        variant="danger"
                        disabled={disabled}
                        onClick={() => {
                            dialog.current?.close();
                            onReset(
                                structuredClone(PREFERENCE_DEFAULTS[section]),
                            );
                        }}>
                        {common.confirmReset}
                    </Button>
                </Flex>
            </dialog>
        </>
    );
}
