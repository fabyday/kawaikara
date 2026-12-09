import './ProviderPreload';
import { createRequire } from 'node:module';
import path from 'node:path';

// The Main process supplies this only after checking the Provider's native grant.
// Native dependencies have process privileges; this is never enabled for remote pages.
const argument = process.argv.find((value) =>
    value.startsWith('--kawaikara-native-preload='),
);
if (argument) {
    const descriptor: unknown = JSON.parse(
        argument.slice('--kawaikara-native-preload='.length),
    );
    if (
        !descriptor ||
        typeof descriptor !== 'object' ||
        !('path' in descriptor) ||
        typeof descriptor.path !== 'string' ||
        !path.isAbsolute(descriptor.path) ||
        !('export' in descriptor) ||
        typeof descriptor.export !== 'string'
    )
        throw new Error('Invalid native Provider preload.');
    const module = createRequire(__filename)(descriptor.path) as Record<
        string,
        unknown
    >;
    const setup = Object.hasOwn(module, descriptor.export)
        ? module[descriptor.export]
        : undefined;
    if (typeof setup !== 'function')
        throw new Error('Native preload export is not a function.');
    setup();
}
