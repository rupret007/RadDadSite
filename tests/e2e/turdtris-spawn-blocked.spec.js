const { test, expect } = require('./fixtures');

// 390x844 is the phone layout Turdtris players use. Turdtris ships as two
// independent copies of the game, so both get the same blocked spawn: the
// public arcade page and the unlisted band lab page.
const SITES = [
    {
        label: 'the public arcade',
        path: '/play/turdtris.html',
        ready: () => hasStartedRun && !!tetromino && !onboardingOpen
    },
    {
        label: 'the band lab',
        path: '/private/garage-rehearsal-k7m2n9/turdanoid/turdtris.html',
        // The band lab copy has no attract screen and no run-start flag.
        ready: () => !!tetromino && !paused && !onboardingOpen
    }
];

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

for (const site of SITES) {
    test(`a blocked Turdtris spawn ends the round and keeps every settled cell on ${site.label}`, async ({ page }, testInfo) => {
        await page.addInitScript(() => localStorage.setItem('turdsuite_guides_seen_v1', JSON.stringify({ 'turdtris.html': true })));
        await page.goto(site.path);
        const play = page.locator('#attractPlay');
        if (await play.count()) {
            await expect(play).toBeEnabled();
            if (await play.isVisible()) await play.click();
        }
        await page.waitForFunction(site.ready);
        const result = await page.evaluate(() => {
            cancelAnimationFrame(rAF);
            rAF = null;
            const settled = ['T', 'S', 'Z', 'L'];
            for (let c = 0; c < settled.length; c++) playfield[0][3 + c] = settled[c];
            const rowBefore = playfield[0].slice();
            // The next piece spawns directly on the settled row: a blocked spawn.
            nextTetromino = {
                name: 'I',
                matrix: tetrominos.I.map((r) => r.slice()),
                row: -1,
                col: 3,
                rotation: 0,
                lastActionRotate: false,
                lastKick: false
            };
            spawnNextPiece();
            return {
                gameOver,
                rowBefore,
                rowAfter: playfield[0].slice(),
                overlayDisplay: document.getElementById('gameOverOverlay').style.display
            };
        });
        expect(result.gameOver).toBe(true);
        expect(result.rowBefore.slice(3, 7)).toEqual(['T', 'S', 'Z', 'L']);
        expect(result.rowAfter).toEqual(result.rowBefore);
        expect(result.overlayDisplay).toBe('grid');
        await expect(page.locator('#gameOverOverlay')).toBeVisible();
        await expect(page.locator('#endTitle')).toHaveText('Game Over');
        expect(await page.evaluate(() => playfield[0].slice(3, 7))).toEqual(['T', 'S', 'Z', 'L']);
        await testInfo.attach('blocked-spawn-390x844', {
            body: await page.screenshot(),
            contentType: 'image/png'
        });
    });

    test(`a Turdtris lock onto settled cells ends the round and keeps every settled cell on ${site.label}`, async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('turdsuite_guides_seen_v1', JSON.stringify({ 'turdtris.html': true })));
        await page.goto(site.path);
        const play = page.locator('#attractPlay');
        if (await play.count()) {
            await expect(play).toBeEnabled();
            if (await play.isVisible()) await play.click();
        }
        await page.waitForFunction(site.ready);
        const result = await page.evaluate(() => {
            cancelAnimationFrame(rAF);
            rAF = null;
            const settled = ['T', 'S', 'Z', 'L'];
            for (let c = 0; c < settled.length; c++) playfield[0][3 + c] = settled[c];
            const boardBefore = playfield.map((row) => row.slice());
            // The O visits empty (0,2) before colliding with the T at (0,3).
            tetromino = {
                name: 'O',
                matrix: tetrominos.O.map((r) => r.slice()),
                row: 0,
                col: 2,
                rotation: 0,
                lastActionRotate: false,
                lastKick: false
            };
            lockPiece();
            return {
                gameOver,
                boardBefore,
                boardAfter: playfield.map((row) => row.slice()),
                overlayDisplay: document.getElementById('gameOverOverlay').style.display
            };
        });
        expect(result.gameOver).toBe(true);
        expect(result.boardBefore[0].slice(2, 7)).toEqual([0, 'T', 'S', 'Z', 'L']);
        expect(result.boardAfter).toEqual(result.boardBefore);
        expect(result.overlayDisplay).toBe('grid');
        await expect(page.locator('#gameOverOverlay')).toBeVisible();
        await expect(page.locator('#endTitle')).toHaveText('Game Over');
    });
}
