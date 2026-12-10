const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
    bundleMacLibraries,
} = require('../../packages/builtin-sites/scripts/bundle-macos-libraries.cjs');
function fixture(t) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kawa-dylibs-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const output = path.join(root, 'stage');
    fs.mkdirSync(output);
    const write = (name, deps, id) =>
        fs.writeFileSync(name, JSON.stringify({ deps, id }));
    const run = (tool, args) => {
        const file = args.at(-1),
            data = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (tool === 'codesign') return '';
        if (tool === 'otool') {
            if (args[0] === '-l') return '';
            if (args[0] === '-D') return `${file}:\n${data.id ?? ''}\n`;
            return (
                `${file}:\n` +
                [data.id, ...data.deps]
                    .filter(Boolean)
                    .map((d) => `\t${d} (compatibility version 1.0.0)`)
                    .join('\n')
            );
        }
        if (args[0] === '-id') data.id = args[1];
        else data.deps = data.deps.map((d) => (d === args[1] ? args[2] : d));
        fs.writeFileSync(file, JSON.stringify(data));
        return '';
    };
    return { root, output, write, run };
}
test('bundles transitive libraries, rewrites references and supports repeat staging', (t) => {
    const { root, output, write, run } = fixture(t);
    const a = path.join(root, 'a.dylib'),
        b = path.join(root, 'b.dylib');
    write(a, [b, '/usr/lib/libSystem.B.dylib'], a);
    write(b, [a], b);
    write(path.join(output, 'addon.node'), [a]);
    assert.equal(bundleMacLibraries(output, run), 3);
    assert.equal(bundleMacLibraries(output, run), 3);
    const staged = JSON.parse(fs.readFileSync(path.join(output, 'a.dylib')));
    assert.deepEqual(staged.deps, [
        '@loader_path/b.dylib',
        '/usr/lib/libSystem.B.dylib',
    ]);
});
test('missing transitive dependency fails the build rather than shipping a broken addon', (t) => {
    const { output, write, run } = fixture(t);
    write(path.join(output, 'addon.node'), [
        '/missing/homebrew/libbroken.dylib',
    ]);
    assert.throws(
        () => bundleMacLibraries(output, run),
        /Unresolved native dependency/,
    );
});
