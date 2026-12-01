const assert = require('node:assert/strict');
const { test } = require('node:test');
const ts = require('typescript');
const {
    isDocumentableDeclaration,
} = require('../../scripts/source-documentation.cjs');

function requiredDeclarations(text) {
    const source = ts.createSourceFile(
        'fixture.ts',
        text,
        ts.ScriptTarget.Latest,
        true,
    );
    const found = [];
    function visit(node) {
        if (isDocumentableDeclaration(node)) found.push(node.getText(source));
        ts.forEachChild(node, visit);
    }
    visit(source);
    return found;
}

test('documentation stays required on exported functions, values and type members', () => {
    const required = requiredDeclarations(
        'export function read() { return 1; } export const mode = "capture"; interface Options { enabled: boolean; }',
    );
    assert.deepEqual(required, [
        'export function read() { return 1; }',
        'export const mode = "capture";',
        'interface Options { enabled: boolean; }',
        'enabled: boolean;',
    ]);
});

test('implementation properties, object methods and private helpers need no boilerplate JSDoc', () => {
    const required = requiredDeclarations(
        'const defaults = { enabled: true, nested: { count: 1 }, read() { return 1; } }; function helper() { return { enabled: true }; } export function read() { return { enabled: true }; }',
    );
    assert.deepEqual(required, [
        'export function read() { return { enabled: true }; }',
    ]);
});

test('class and constructor contracts remain documented', () => {
    const required = requiredDeclarations(
        'export class Store { constructor(readonly id: string) {} read() { return this.id; } }',
    );
    assert.equal(required.length, 4);
    assert.equal(required.includes('readonly id: string'), true);
});
