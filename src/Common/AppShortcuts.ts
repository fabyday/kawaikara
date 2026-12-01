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
        defaultKey: 'Alt+Enter',
    },
    {
        id: 'app.open-preferences',
        defaultKey: 'CommandOrControl+,',
    },
    {
        id: 'app.toggle-always-on-top',
        defaultKey: 'CommandOrControl+Shift+L',
    },
    {
        id: 'app.toggle-picture-in-picture',
        defaultKey: 'CommandOrControl+Shift+P',
    },
    {
        id: 'app.reload-site',
        defaultKey: 'CommandOrControl+R',
    },
    {
        id: 'app.go-back',
        defaultKey: 'Alt+Left',
    },
    {
        id: 'app.go-forward',
        defaultKey: 'Alt+Right',
    },
] as const satisfies readonly AppShortcutDefinition[];
