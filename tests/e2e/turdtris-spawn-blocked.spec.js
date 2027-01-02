const { test, expect } = require('./fixtures');

// Both public arcades serve the game here. The unlisted Band Lab is a pinned
// upstream snapshot and isn't part of either public site.
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('turdsuite_guides_seen_v1', JSON.stringify({ 'turdtris.html': true })));
    await page.goto('/play/turdtris.html');
    const play = page.locator('#attractPlay');
    await expect(play).toBeEnabled();
    if (await play.isVisible()) await play.tap();
    await page.waitForFunction(() => hasStartedRun && !!tetromino && !onboardingOpen && !paused && !gameOver);
});

async function blockSpawn(page, held = null) {
    const board = await page.evaluate(held => {
        // Freeze gravity while the player acts. Use the game's spawn positions.
        cancelAnimationFrame(rAF);
        rAF = null;
        // On a swap, only the held I is blocked. The queued O would fit.
        holdName = held;
        tetrominoSequence.push(held ? 'O' : 'I', 'O');
        tetromino = getNextTetromino();
        tetromino.row = 2;
        tetromino.col = 0;
        nextTetromino = getNextTetromino();
        for (const row of playfield) row.splice(3, 4, 'T', 'S', 'Z', 'L');
        drawPlayfield();
        drawNextPreview();
        drawHoldPreview();
        return playfield;
    }, held);
    expect(board[0].slice(2, 7)).toEqual([0, 'T', 'S', 'Z', 'L']);
    return board;
}

async function expectGameOver(page, expected) {
    expect(await page.evaluate(() => gameOver)).toBe(true);
    const overlay = page.locator('#gameOverOverlay');
    await expect(overlay).toHaveCSS('display', 'grid');
    await expect(overlay).toBeVisible();
    await expect(page.locator('#endTitle')).toHaveText('Game Over');
    expect(await page.evaluate(() => playfield)).toEqual(expected);
}

test('a blocked Turdtris spawn after Hard drop keeps every settled cell', async ({ page }, testInfo) => {
    const expected = await blockSpawn(page);
    await page.getByRole('button', { name: 'Hard drop', exact: true }).tap();

    // Only the O on the left may land. The incoming I overlaps the stack.
    for (const row of expected.slice(-2)) row[0] = row[1] = 'O';
    await expectGameOver(page, expected);
    await testInfo.attach('blocked-spawn-390x844', { body: await page.screenshot(), contentType: 'image/png' });
});

for (const held of [null, 'I']) {
    test(`a blocked Turdtris spawn from ${held ? 'a Hold swap' : 'an empty Hold'} keeps every settled cell`, async ({ page }) => {
        const before = await blockSpawn(page, held);
        await page.locator('#mobileControls [data-action="hold"]').tap();
        await expectGameOver(page, before);
    });
}

test('a Turdtris lock onto settled cells ends the round without a partial write', async ({ page }) => {
    const before = await blockSpawn(page);
    await page.evaluate(() => {
        // The O visits empty (0,2) before colliding with the T at (0,3).
        tetromino.row = 0;
        tetromino.col = 2;
        lockPiece();
    });
    await expectGameOver(page, before);
});
