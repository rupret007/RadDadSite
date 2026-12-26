import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { brandName, brandVisibleWords } = require('../helpers/brand-name');

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('logo home link name', () => {
    for (const page of ['index.html', 'qr/index.html']) {
        it(`${page} carries the shared name and keeps its visible words as one phrase`, () => {
            const { window } = new JSDOM(fs.readFileSync(path.join(repoRoot, page), 'utf8'));
            const brand = window.document.querySelector('a.brand');
            const visible = [...brand.querySelectorAll('strong, small')].map(node => node.textContent).join(' ');

            // The specs look the logo up by this exact name; a page that moved
            // on without the constant would leave them failing by timeout.
            expect(brand.getAttribute('aria-label')).toBe(brandName);
            expect(visible).toBe(brandVisibleWords);
            expect(brandName.toLowerCase()).toContain(brandVisibleWords.toLowerCase());
        });
    }
});
