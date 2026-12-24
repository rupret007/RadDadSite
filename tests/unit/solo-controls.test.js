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

    it('keeps Crapjack Easy, Normal, and Hard in the phone menu', () => {
        const fit = read('play/assets/mobile-fit.js');
        const css = read('play/assets/mobile-fit.css');
        expect(fit).toContain("game === 'turdjack' ? ['.mobile-pit-extra', '#suite-difficulty-mount']");
        expect(css).toContain('html[data-mobile-game="turdjack"] .shell>.jack-difficulty-bar { display:none!important; }');
        expect(css).toContain('html[data-mobile-game="turdjack"] .mobile-menu-actions>#suite-difficulty-mount { display:flex!important; grid-column:1/-1; justify-self:stretch; }');
        expect(css).not.toContain('html[data-mobile-game="turdjack"] .jack-difficulty-bar { display:none!important; }');
    });

    it('retunes only an unused Crapjack bank and resets to the difficulty default', () => {
        const html = read('play/turdjack.html');
        expect(html).toContain('function suiteBankrollFromTuning(tuning)');
        expect(html).toContain('return [1, 0, -1].some((lives) => amount === suiteBankrollFromTuning({ lives: lives }));');
        expect(html).toContain('if (roundActive || (stats.hands || 0) !== 0) return;');
        expect(html).toContain('if (bankroll === next || !unusedDifficultyBankroll(bankroll)) return;');
        expect(html).toContain("freshTable(suiteDefaultBankroll(), 'Bankroll and stats reset. Start a fresh stink streak.');");
        expect(html).toContain('applyFreshDifficultyBankroll();');
        expect(html).not.toContain('amount === 800 || amount === 1000 || amount === 1200');
    });
});
