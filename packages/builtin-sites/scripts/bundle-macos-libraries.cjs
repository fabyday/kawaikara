const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

/** Stage the complete Mach-O dependency graph before the application is signed. */
function bundleMacLibraries(
    directory,
    run = (tool, args) => execFileSync(tool, args, { encoding: 'utf8' }),
) {
    const sources = new Map();
    const visited = new Set();
    const system = (name) =>
        name.startsWith('/usr/lib/') || name.startsWith('/System/Library/');
    const dependencies = (file) =>
        run('otool', ['-L', file])
            .split('\n')
            .slice(1)
            .map((line) => line.trim().split(' (compatibility version')[0])
            .filter(Boolean);
    function stage(target, source) {
        if (visited.has(target)) return;
        visited.add(target);
        const id = target.endsWith('.dylib')
            ? run('otool', ['-D', target]).split('\n')[1]?.trim()
            : undefined;
        const rpaths = [
            ...run('otool', ['-l', source]).matchAll(
                /cmd LC_RPATH\s+cmdsize \d+\s+path (.+?) \(offset/g,
            ),
        ].map((match) => match[1]);
        for (const dependency of dependencies(target)) {
            if (dependency === id || system(dependency)) continue;
            const expand = (value) =>
                value.replace('@loader_path', path.dirname(source));
            const candidates = dependency.startsWith('@rpath/')
                ? rpaths.map((root) =>
                      path.join(expand(root), dependency.slice(7)),
                  )
                : [expand(dependency)];
            const resolved = candidates.find(
                (file) => path.isAbsolute(file) && fs.existsSync(file),
            );
            if (!resolved)
                throw new Error(
                    `Unresolved native dependency ${dependency} in ${source}`,
                );
            const original = fs.realpathSync(resolved);
            const name = path.basename(dependency);
            const destination = path.join(directory, name);
            const prior = sources.get(name);
            if (
                prior &&
                prior !== original &&
                path.resolve(resolved) !== destination
            )
                throw new Error(`Native library basename collision: ${name}`);
            sources.set(name, original);
            if (
                !visited.has(destination) &&
                path.resolve(resolved) !== destination
            ) {
                fs.copyFileSync(original, destination);
                fs.chmodSync(destination, 0o755);
            }
            stage(destination, original);
            run('install_name_tool', [
                '-change',
                dependency,
                `@loader_path/${name}`,
                target,
            ]);
        }
        if (id)
            run('install_name_tool', [
                '-id',
                `@loader_path/${path.basename(target)}`,
                target,
            ]);
        // install_name_tool invalidates the old signature. The final app signing
        // step replaces this development signature with its distribution identity.
        run('codesign', ['--force', '--sign', '-', target]);
    }
    const roots = fs
        .readdirSync(directory)
        .filter((name) => /\.(node|dylib)$/.test(name));
    for (const name of roots)
        stage(path.join(directory, name), path.join(directory, name));
    for (const target of visited) {
        for (const dependency of dependencies(target)) {
            if (system(dependency)) continue;
            if (
                !dependency.startsWith('@loader_path/') ||
                !fs.existsSync(path.join(directory, dependency.slice(13)))
            )
                throw new Error(
                    `Non-portable native dependency ${dependency} in ${target}`,
                );
        }
    }
    return visited.size;
}
module.exports = { bundleMacLibraries };
