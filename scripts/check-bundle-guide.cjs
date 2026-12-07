const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const docs = path.join(root, 'docs/Developer');
const guide = path.join(docs, 'BundleAuthoring');
const sources = new Map();
let jsonCount = 0;

function examples(text) {
    return [...text.replace(/\r\n/g, '\n').matchAll(/^```(ts|json)\n([\s\S]*?)^```/gm)].map(
        ([, language, source]) => ({ language, source }),
    );
}

function checkLinks(file, text) {
    for (const [, href] of text.matchAll(/\]\(([^)]+)\)/g)) {
        if (href.startsWith('#') || href.includes('://')) continue;
        const destination = path.resolve(
            path.dirname(file),
            href.split('#')[0],
        );
        assert.ok(fs.existsSync(destination), `${file}: missing link ${href}`);
    }
}

for (const name of fs
    .readdirSync(guide)
    .filter((name) => name.endsWith('.md'))) {
    const canonical = path.join(guide, name);
    const translated = path.join(docs, 'i18n/ko/BundleAuthoring', name);
    const english = fs.readFileSync(canonical, 'utf8');
    const korean = fs.readFileSync(translated, 'utf8');
    const blocks = examples(english);
    assert.deepEqual(
        examples(korean),
        blocks,
        `${name}: translated examples differ`,
    );
    checkLinks(canonical, english);
    checkLinks(translated, korean);
    blocks.forEach(({ language, source }, index) => {
        if (language === 'json') {
            JSON.parse(source);
            jsonCount += 1;
            return;
        }
        sources.set(path.join(guide, `${name}.example-${index}.ts`), source);
    });
}
assert.ok(sources.size > 0, 'No TypeScript examples found.');
assert.ok(jsonCount > 0, 'No JSON examples found.');

const options = {
    noEmit: true,
    strict: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    types: [],
    baseUrl: root,
    paths: { '@kawaikara/site-api': ['packages/site-api/src/Index.ts'] },
};
const host = ts.createCompilerHost(options);
const readSource = host.getSourceFile.bind(host);
host.getSourceFile = (file, languageVersion, ...rest) => {
    // TypeScript requests virtual files with forward slashes on Windows.
    const source = sources.get(path.normalize(file));
    if (source === undefined) return readSource(file, languageVersion, ...rest);
    return ts.createSourceFile(file, source, languageVersion, true);
};
const program = ts.createProgram([...sources.keys()], options, host);
const diagnostics = ts.getPreEmitDiagnostics(program);
if (diagnostics.length) {
    console.error(
        ts.formatDiagnosticsWithColorAndContext(diagnostics, {
            getCanonicalFileName: (file) => file,
            getCurrentDirectory: () => root,
            getNewLine: () => '\n',
        }),
    );
    process.exitCode = 1;
} else {
    console.log(
        `Bundle guide: ${sources.size} TypeScript and ${jsonCount} JSON examples passed; Korean examples and relative links match.`,
    );
}
