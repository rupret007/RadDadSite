import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');

describe('solo Arcade phone and landscape controls', () => {
    it('keeps the Turdtris Run Menu at a 44px phone target', () => {
        const html = read('play/turdtris.html');
        expect(html).toMatch(/\.mobile-menu summary \{ min-height: 44px;/);
        expect(html).toMatch(/body\.board-focus \.mobile-menu summary \{ font-size: \.69rem; min-height: 44px;/);
        expect(html).not.toMatch(/\.mobile-menu summary \{ min-height: 32px;/);
        expect(html).not.toMatch(/body\.board-focus \.mobile-menu summary \{ font-size: \.69rem; min-height: 32px;/);
    });

    it('parks landscape contrast left of the Turdtris dock instead of on Pause', () => {
        const finish = read('play/assets/solo-play-finish.css');
        const importer = read('scripts/arcade/solo-play-finish.css');
        for (const css of [finish, importer]) {
            expect(css).toContain('right: calc(max(4px, env(safe-area-inset-right)) + 224px);');
            expect(css).not.toMatch(
                /html\[data-mobile-game="turdtris"\] body > #suite-arcade-a11y-toggle \{\s*top: auto;\s*right: calc\(max\(4px, env\(safe-area-inset-right\)\) \+ 8px\);/
            );
        }
    });

    it('lets hidden Turdtris touch buttons collapse the landscape dock', () => {
        const css = read('play/assets/mobile-fit.css');
        expect(css).toContain('html[data-mobile-game="turdtris"] body.touch-buttons-hidden .mobile-controls');
        expect(css).toContain('top: auto;');
        expect(css).toContain('--tris-landscape-dock: 268px;');
        expect(css).toContain('width:var(--tris-landscape-dock)');
        expect(css).toContain('grid-template-columns:minmax(0,1fr) var(--tris-landscape-dock)');
        expect(css).toContain('padding-left:48px;');
        expect(css).toContain('width: min(240px, calc(100vw - 96px));');
    });
});
