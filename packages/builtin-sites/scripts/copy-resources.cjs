// A Bundle is distributed as independently loadable entries plus declarative resources.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
function copy(directory, relative = '') {
    for (const entry of fs.readdirSync(directory, {withFileTypes:true})) {
        const name = path.join(relative, entry.name);
        if (entry.isDirectory()) copy(path.join(directory, entry.name), name);
        else if (entry.isFile() && /\.(json|png|jpe?g|svg|webp|woff2?)$/i.test(entry.name)) {
            const output = path.join(root, 'dist', name);
            fs.mkdirSync(path.dirname(output), {recursive:true});
            fs.copyFileSync(path.join(directory, entry.name), output);
        }
    }
}
copy(path.join(root, 'src'));
