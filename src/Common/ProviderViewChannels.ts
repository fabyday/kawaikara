/** Transport names are private to Kawaikara; Providers use the renderer client. */
export const PROVIDER_VIEW_CHANNELS = {
    panelOpen: 'kawaikara:provider-panel:open',
    panelRequest: 'kawaikara:provider-panel:request',
    panelClose: 'kawaikara:provider-panel:close',
    request: 'kawaikara:provider-view:request',
    event: 'kawaikara:provider-view:event',
} as const;
