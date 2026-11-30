const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const { projectRoot } = require('./Paths.cjs');

/** Loads a TypeScript source module with its local dependencies, retaining native Node imports. */
function loadSourceModule(relativePath) {
    const filename = path.resolve(projectRoot, relativePath);
    const source = buildSync({
        entryPoints: [filename],
        bundle: true,
        platform: 'node',
        format: 'cjs',
        write: false,
    }).outputFiles[0].text;
    const loaded = new Module(filename, module);
    loaded.paths = Module._nodeModulePaths(path.dirname(filename));
    loaded._compile(source, filename);
    return loaded.exports;
}

module.exports = { loadSourceModule };
