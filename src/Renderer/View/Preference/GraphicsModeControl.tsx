import { Text } from '@kawaikara/kawai-ui';
import type { AppMessages, GraphicsMode } from '../../../Common/IPC';

/** Performs the graphics mode control operation. */
export function GraphicsModeControl({
    disabled,
    messages,
    value,
    onChange,
}: {
    /** Whether the disabled option is enabled. */
    readonly disabled: boolean;
    /** The messages value. */
    readonly messages: AppMessages;
    /** The value value. */
    readonly value: GraphicsMode;
    /** Callback used to handle on change. */
    readonly onChange: (value: GraphicsMode) => void;
}) {
    const options: readonly {
        readonly label: string;
        readonly description: string;
        readonly value: GraphicsMode;
    }[] = [
        {
            label: messages.general.graphicsModeNative,
            description: messages.general.graphicsModeNativeDescription,
            value: 'native',
        },
        {
            label: messages.general.graphicsModeCompatible,
            description: messages.general.graphicsModeCompatibleDescription,
            value: 'capture',
        },
        {
            label: messages.general.graphicsModeSoftware,
            description: messages.general.graphicsModeSoftwareDescription,
            value: 'software',
        },
    ];
    const selected =
        options.find((option) => option.value === value) ?? options[1];

    return (
        <div className="graphics-mode-setting">
            <Text size="sm" weight="medium">
                {messages.general.graphicsMode}
            </Text>
            <Text size="xs" tone="muted">
                {messages.general.graphicsModeDescription}
            </Text>
            <div
                aria-label={messages.general.graphicsMode}
                className="graphics-mode-control"
                role="radiogroup">
                {options.map((option) => (
                    <button
                        aria-checked={option.value === value}
                        className={
                            option.value === value ? 'is-active' : undefined
                        }
                        disabled={disabled}
                        key={option.value}
                        role="radio"
                        type="button"
                        onClick={() => onChange(option.value)}>
                        {option.label}
                    </button>
                ))}
            </div>
            <Text
                className="graphics-mode-selected-description"
                size="xs"
                tone="muted">
                {selected.description}
            </Text>
        </div>
    );
}
