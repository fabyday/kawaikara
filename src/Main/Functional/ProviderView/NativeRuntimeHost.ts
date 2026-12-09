import { app, type WebContentsView } from 'electron';
import { EventEmitter } from 'node:events';
import path from 'node:path';
import { createRequire, isBuiltin } from 'node:module';
import type {
    ProviderNativeContext,
    ProviderNativeDeclaration,
    ProviderNativeRuntime,
    SiteLogger,
    NativeSurfaceService,
} from '@kawaikara/site-api';
import type { ProviderViewServices } from './ProviderViewServices';

/** Host operations scoped to one retained local document. */
export interface NativeRuntimeSurfaceHost {
    /** Returns the current live surface. */ getView():
        | WebContentsView
        | undefined;
    /** Prevents replacement during native presentation transitions. */ isPictureInPicture(): boolean;
    /** Recreates only the surface matching this identity. */ replaceView(
        viewId: number,
    ): Promise<boolean>;
}

/** Rejects module paths that are not part of the explicitly granted dependency set. */
function assertModule(
    declaration: ProviderNativeDeclaration,
    name: string,
): void {
    if (
        isBuiltin(name) ||
        name === 'electron' ||
        !declaration.modules.some(
            (module) => name === module || name.startsWith(module + '/'),
        ) ||
        name.split('/').includes('..') ||
        name.includes('\\') ||
        path.isAbsolute(name)
    )
        throw new Error('Native dependency is not declared.');
}

/** Resolves a relative native asset without accepting absolute or escaping paths. */
function within(root: string, relative: string): string {
    const target = path.resolve(root, relative);
    const remainder = path.relative(root, target);
    if (
        !relative ||
        path.isAbsolute(relative) ||
        relative.includes('\\') ||
        remainder === '..' ||
        remainder.startsWith('..' + path.sep)
    )
        throw new Error('Native resource escapes its root.');
    return target;
}

/** Checks grants before constructing or resolving any privileged native module. */
export function approvedNativeDeclaration(
    service: ProviderViewServices | undefined,
): ProviderNativeDeclaration | undefined {
    if (!service?.native) return undefined;
    if (
        !service.permissions?.includes('internal-view') ||
        !service.permissions.includes('native-modules')
    )
        throw new Error(
            'Native Provider runtime requires internal-view and native-modules grants.',
        );
    if (
        !service.native.modules.length ||
        service.native.modules.some(
            (name) =>
                isBuiltin(name) ||
                name === 'electron' ||
                !/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(name),
        )
    )
        throw new Error('Native dependencies must name packages.');
    return service.native;
}

/** Resolves only a declared dependency preload; ordinary HTML receives no native bridge. */
export function resolveNativePreload(
    declaration: ProviderNativeDeclaration | undefined,
    resourceRoot?: string,
):
    | {
          /** Absolute, dependency-resolved preload entry. */ path: string;
          /** Validated setup export. */ export: string;
      }
    | undefined {
    const preload = declaration?.preload;
    if (!preload || !declaration) return undefined;
    assertModule(declaration, preload.module);
    if (!/^[A-Za-z_$][\w$]*$/.test(preload.export))
        throw new Error('Invalid native preload export.');
    return {
        path: createRequire(
            resourceRoot ? path.join(resourceRoot, 'package.json') : __filename,
        ).resolve(preload.module),
        export: preload.export,
    };
}

/**
 * Builds an owner-scoped native capability object without passing Electron to Provider code.
 * @param declaration - Dependency declaration whose native grant has already been checked.
 * @param host - Live retained surface and recreation operations.
 * @param logger - Provider diagnostics destination.
 * @param resourceRoot - Loader-owned Provider directory; resolves its bundled dependencies first.
 * @returns Capabilities used by the Provider-owned native implementation.
 * @remarks Native dependencies are trusted executable code, not a security sandbox.
 */
export function createNativeRuntimeContext(
    declaration: ProviderNativeDeclaration,
    host: NativeRuntimeSurfaceHost,
    logger: Pick<SiteLogger, 'warn' | 'error'>,
    resourceRoot?: string,
): ProviderNativeContext {
    return {
        platform: process.platform,
        arch: process.arch,
        gpuAccelerationEnabled: app.isHardwareAccelerationEnabled(),
        logger,
        resolveAsset: (module, relative, packaged) => {
            assertModule(declaration, module);
            return app.isPackaged
                ? within(process.resourcesPath, packaged)
                : within(
                      path.dirname(
                          createRequire(
                              resourceRoot
                                  ? path.join(resourceRoot, 'package.json')
                                  : __filename,
                          ).resolve(module + '/package.json'),
                      ),
                      relative,
                  );
        },
        loadModule: <T>(name: string): T => {
            assertModule(declaration, name);
            if (name === 'electron' || name.startsWith('node:'))
                throw new Error(
                    'Native declarations must name dependency packages.',
                );
            return createRequire(
                resourceRoot
                    ? path.join(resourceRoot, 'package.json')
                    : __filename,
            )(name) as T;
        },
        environment: (name) =>
            /^[A-Z][A-Z0-9_]{0,127}$/.test(name)
                ? process.env[name]
                : undefined,
        currentViewId: () => {
            const view = host.getView();
            return view && !view.webContents.isDestroyed()
                ? view.webContents.id
                : undefined;
        },
        isPictureInPicture: () => host.isPictureInPicture(),
        replaceView: (id) => host.replaceView(id),
        attachService: <T>(id: number, service: NativeSurfaceService<T>) => {
            const view = host.getView();
            if (
                !view ||
                view.webContents.isDestroyed() ||
                view.webContents.id !== id
            )
                throw new Error(
                    'Native service surface is not owned by this Provider.',
                );
            const contents = view.webContents;
            const events = new EventEmitter();
            const closed = () => events.emit('closed');
            contents.once('destroyed', closed);
            const surface = Object.assign(events, {
                webContents: contents,
                isDestroyed: () => contents.isDestroyed(),
            }) as T;
            try {
                service.attachWindow(surface);
            } catch (error) {
                contents.removeListener('destroyed', closed);
                throw error;
            }
            let released = false;
            return async () => {
                if (released) return;
                released = true;
                try {
                    await service.detachWindow(surface);
                } finally {
                    contents.removeListener('destroyed', closed);
                    events.removeAllListeners();
                }
            };
        },
    };
}

/** No-op lifecycle for a sandboxed document without native dependencies. */
export function createDocumentRuntime(): ProviderNativeRuntime {
    return {
        getCapabilities: () => ({}),
        attach: () => {},
        detach: async () => {},
        forget: () => {},
        watch: () => {},
        markReady: () => {},
        recover: async () => false,
        clearWatchdog: () => {},
        dispose: async () => {},
    };
}
