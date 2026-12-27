// @vitest-environment node
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import ts from 'typescript';
import { expect, it } from 'vitest';

it('can load the arcade hub entry modules without the optional Turdtris modes', () => {
    const hub = new URL('../../play/index.html', import.meta.url);
    const html = JSDOM.fragment(readFileSync(hub, 'utf8'));
    const entries = html.querySelectorAll('script[type="module"]');
    expect(entries.length).toBeGreaterThan(0);

    // Static imports and re-exports must all load before an entry can run.
    // Dynamic imports can recover separately, as the hub does for stat badges.
    const required = new Set();
    function visitModule(url) {
        if (required.has(url.pathname)) return;
        required.add(url.pathname);
        visitImports(readFileSync(url, 'utf8'), url);
    }
    function visitImports(source, url) {
        const module = ts.createSourceFile(url.pathname, source, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
        for (const statement of module.statements) {
            if (ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)) {
                const specifier = statement.moduleSpecifier;
                if (specifier) visitModule(new URL(specifier.text, url));
            }
        }
    }

    for (const entry of entries) {
        const src = entry.getAttribute('src');
        if (src) visitModule(new URL(src, hub));
        else visitImports(entry.textContent, hub);
    }
    expect(required).not.toContain(new URL('games/turdtris-modes.js', hub).pathname);
});
