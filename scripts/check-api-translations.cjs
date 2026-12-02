const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const source = path.join(root, 'packages/site-api/src');
const catalog = JSON.parse(
    fs.readFileSync(
        path.join(
            root,
            'docs/Developer/Documentation/Translations/site-api.ko.json',
        ),
        'utf8',
    ),
);
const normalize = (text) => text.replace(/\s+/g, ' ').trim();
const translations = new Map(
    Object.entries(catalog).map(([key, value]) => [normalize(key), value]),
);
let count = 0;
const missing = [];
for (const name of fs
    .readdirSync(source)
    .filter((name) => name.endsWith('.ts'))) {
    const text = fs.readFileSync(path.join(source, name), 'utf8');
    for (const match of text.matchAll(/\/\*\*([\s\S]*?)\*\//g)) {
        const comment = normalize(
            match[1]
                .split('\n')
                .map((line) => line.replace(/^\s*\* ?/, '').trim())
                .join(' '),
        );
        const translated = translations.get(comment);
        if (!translated || !/[가-힣]/.test(translated))
            missing.push(`${name}: ${comment}`);
        count += 1;
    }
}
assert.equal(
    missing.length,
    0,
    `Missing Korean source documentation:\n${missing.join('\n')}`,
);
console.log(
    `Verified Korean translations for ${count} Site API documentation comments.`,
);
