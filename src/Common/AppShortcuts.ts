/** Describes the app shortcut definition contract. */
export interface AppShortcutDefinition {
    /** The ID value. */
    readonly id: string;
    /** The default key value. */
    readonly defaultKey: string;
}

/** App-owned shortcuts live in src; site-owned defaults live in `@site` metadata. */
export const APP_SHORTCUTS = [
    {
        id: 'app.toggle-menu',
        defaultKey: 'Tab',
    },
    {
        id: 'app.toggle-fullscreen',
        defaultKey: 'Control+Enter',
    },
    {
        id: 'app.open-preferences',
        defaultKey: 'CommandOrControl+,',
    },
    {
        id: 'app.toggle-always-on-top',
        defaultKey: 'Control+F10',
    },
    {
        id: 'app.toggle-picture-in-picture',
        defaultKey: 'Control+P',
    },
    {
        id: 'app.reload-site',
        defaultKey: 'CommandOrControl+R',
    },
    {
        id: 'app.go-back',
        defaultKey: 'CommandOrControl+[',
    },
    {
        id: 'app.go-forward',
        defaultKey: 'CommandOrControl+]',
    },
] as const satisfies readonly AppShortcutDefinition[];
