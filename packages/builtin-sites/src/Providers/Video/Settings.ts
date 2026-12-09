import type { ProviderSettingsDescriptor } from '@kawaikara/site-api';

/** Local-player settings declared by the Bundle and rendered by Kawaikara. */
export const VIDEO_SETTINGS: ProviderSettingsDescriptor = {
    categories: [
        {
            id: 'playback',
            title: '%settings.title%',
            description: '%settings.description%',
            settings: [
                {
                    key: 'controlsLayout',
                    type: 'select',
                    presentation: 'radio',
                    title: '%settings.layout%',
                    defaultValue: 'inline',
                    options: [
                        {
                            value: 'inline',
                            label: '%settings.inline%',
                            description: '%settings.inlineDescription%',
                        },
                        {
                            value: 'overlay',
                            label: '%settings.overlay%',
                            description: '%settings.overlayDescription%',
                        },
                    ],
                },
                {
                    key: 'seekSeconds',
                    type: 'number',
                    title: '%settings.seek%',
                    description: '%settings.seekDescription%',
                    defaultValue: 10,
                    min: 1,
                    max: 3600,
                    step: 1,
                    unit: '%settings.seconds%',
                },
                {
                    key: 'overlayHideSeconds',
                    type: 'number',
                    title: '%settings.hide%',
                    description: '%settings.hideDescription%',
                    defaultValue: 1.8,
                    min: 0.5,
                    max: 30,
                    step: 0.1,
                    unit: '%settings.seconds%',
                    enabledWhen: { key: 'controlsLayout', equals: 'overlay' },
                },
            ],
        },
    ],
};
