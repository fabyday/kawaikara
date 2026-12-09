import type en from '../../../locales/en.json';
/** Application text schema inferred from its catalog, preserving feature sections. */
export type AppMessages = Omit<typeof en.app, 'categoryLabels'> & {
    /** Built-in category labels; third-party categories can fall back to their declared name. */
    readonly categoryLabels: Readonly<Record<string, string>>;
};
/** Log viewer text schema. */
export type LogViewerMessages = typeof en.logViewer;
/** Update panel text schema. */
export type UpdateMessages = typeof en.update;
/** Host-owned UI copy only; Providers own and load their own catalogs. */
export interface RendererMessages {
    /** Shared drop feedback and PiP controls. */ readonly presentation: typeof en.presentation;
    /** Effective application locale. */ readonly locale: string;
    /** App navigation and preferences. */ readonly app: AppMessages;
    /** Log viewer section. */ readonly logViewer: LogViewerMessages;
    /** Update section. */ readonly update: UpdateMessages;
    /** Generic Provider actions. */ readonly providerActions: typeof en.providerActions;
}

/** Shared presentation controls, independent of the local Video Provider. */
export type PresentationMessages = typeof en.presentation;
