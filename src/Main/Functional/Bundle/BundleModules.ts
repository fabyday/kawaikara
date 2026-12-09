import * as siteApi from '@kawaikara/site-api';
import type { SitePermission } from '@kawaikara/site-api';
import { createRequire } from 'node:module';
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { compileFunction, createContext } from 'node:vm';

/** Modules that host policy can explicitly grant to a Provider. */
const APPROVED_MODULES = new Set([
    'node:fs',
    'node:fs/promises',
    'node:path',
    'node:url',
]);

/** Validates declarations independently from granting their use. */
export function validateProviderModules(
    value: unknown,
): readonly string[] | undefined {
    if (value === undefined) return undefined;
    if (
        !Array.isArray(value) ||
        value.some(
            (name) => typeof name !== 'string' || !APPROVED_MODULES.has(name),
        )
    )
        throw new TypeError(
            'Provider modules must name supported host modules.',
        );
    return Object.freeze([...new Set(value)] as string[]);
}

/**
 * Loads CommonJS Provider, Plugin and update-resolver code with an explicit require policy.
 * @param entry - Compiled entry inside the installed Bundle.
 * @param root - Bundle root, including shared code shipped by its author.
 * @param modules - Declared host modules; undeclared imports are rejected.
 * @param permissions - Grants already checked against the Bundle's permissions.
 * @returns Entry exports using the host's single Site API instance.
 * @remarks This is module-authority enforcement, not an OS security sandbox. Grants
 * such as node:fs confer broad file access. Native code and Electron are not granted.
 */
export function loadBundleModule(
    entry: string,
    root: string,
    modules: readonly string[] = [],
    permissions: readonly SitePermission[] = [],
): unknown {
    validateProviderModules(modules);
    if (modules.length && !permissions.includes('node-modules'))
        throw new Error(
            'Provider module access requires node-modules permission.',
        );
    const base = realpathSync(root);
    const external = createRequire(entry);
    const cache = new Map<string, { exports: unknown }>();
    const context = createContext({
        console,
        URL,
        URLSearchParams,
        TextEncoder,
        TextDecoder,
        AbortController,
        AbortSignal,
        queueMicrotask,
        structuredClone,
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
        process: Object.freeze({
            platform: process.platform,
            arch: process.arch,
        }),
    });
    /** Resolves only author-owned relative files or explicitly injected host modules. */
    const load = (filename: string): unknown => {
        const resolved = realpathSync(filename);
        const relative = path.relative(base, resolved);
        if (
            relative === '..' ||
            relative.startsWith('..' + path.sep) ||
            path.isAbsolute(relative)
        )
            throw new Error('Bundle import escapes its Bundle.');
        const cached = cache.get(resolved);
        if (cached) return cached.exports;
        if (!['.js', '.cjs', '.json'].includes(path.extname(resolved)))
            throw new Error('Unsupported Provider module type.');
        const record: { exports: unknown } = { exports: {} };
        cache.set(resolved, record);
        try {
            if (resolved.endsWith('.json'))
                record.exports = JSON.parse(readFileSync(resolved, 'utf8'));
            else {
                /** Supplies Site API and approved declarations, never arbitrary require or Electron. */
                const requireScoped = (name: string): unknown => {
                    if (name === '@kawaikara/site-api') return siteApi;
                    if (modules.includes(name) && APPROVED_MODULES.has(name))
                        return external(name);
                    if (!name.startsWith('./') && !name.startsWith('../'))
                        throw new Error(
                            `Bundle module is not granted: ${name}`,
                        );
                    return load(createRequire(resolved).resolve(name));
                };
                compileFunction(
                    readFileSync(resolved, 'utf8'),
                    ['exports', 'require', 'module', '__filename', '__dirname'],
                    { filename: resolved, parsingContext: context },
                )(
                    record.exports,
                    requireScoped,
                    record,
                    resolved,
                    path.dirname(resolved),
                );
            }
            return record.exports;
        } catch (error) {
            cache.delete(resolved);
            throw error;
        }
    };
    return load(entry);
}
