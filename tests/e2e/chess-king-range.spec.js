const { test, expect } = require('./fixtures');

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('a king cannot advance two ranks from e3 to e5 at 390x844', async ({ page }) => {
    await page.goto('/play/chess.html');
    await page.getByRole('radio', { name: /2 players/ }).tap();
    await page.locator('#new-game button[type=submit]').tap();
    const square = name => page.locator(`[data-square="${name}"]`);
    const moves = page.locator('#moves button');
    const savedGame = () => page.evaluate(() => localStorage.getItem('arcade_chess_save_v1'));

    // Clear e4 and e5, then walk White's king to e3 in pass-and-play.
    const setup = ['e2e4', 'd7d5', 'e4d5', 'a7a6', 'e1e2', 'a6a5', 'e2e3', 'a5a4'];
    for (const move of setup) {
        await square(move.slice(0, 2)).tap();
        await square(move.slice(2)).tap();
    }
    await expect(moves).toHaveCount(setup.length);
    await expect(square('e3')).toHaveAttribute('aria-label', /^e3, white king/i);
    await expect(square('e4')).toHaveAttribute('aria-label', /^e4, empty/i);
    await expect(square('e5')).toHaveAttribute('aria-label', /^e5, empty/i);
    const before = await savedGame();
    expect(JSON.parse(before)?.moves).toEqual(setup);

    await square('e3').tap();
    await expect(square('e4')).toHaveClass(/\blegal\b/);
    await expect(square('e5')).not.toHaveClass(/\blegal\b/);
    await square('e5').tap();
    await expect(page.locator('#status')).toContainText(/not legal/i);
    await expect(page.locator('#turn')).toHaveText('White to move');
    await expect(moves).toHaveCount(setup.length);
    await expect(square('e3')).toHaveAttribute('aria-label', /^e3, white king/i);
    await expect(square('e5')).toHaveAttribute('aria-label', /^e5, empty/i);
    expect(await savedGame()).toBe(before);
    await page.screenshot({ path: test.info().outputPath('chess-king-range-390x844.png') });
});
