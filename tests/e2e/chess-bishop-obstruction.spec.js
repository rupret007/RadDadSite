const { test, expect } = require('./fixtures');

test('bishops cannot pass through an occupied square at 390x844', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/play/chess.html');
    await page.getByRole('radio', { name: /2 players/ }).check();
    await page.locator('#new-game button[type=submit]').click();
    const square = name => page.locator(`[data-square=${name}]`);
    const savedMoves = () => page.evaluate(() => JSON.parse(localStorage.getItem('arcade_chess_save_v1'))?.moves);

    // Blocked diagonal: White's c1 bishop has its own d2 pawn in the way, so
    // the empty square e3 beyond it is neither offered nor accepted.
    await expect(square('d2')).toHaveAttribute('aria-label', 'd2, White pawn');
    await square('c1').click();
    await expect(page.locator('#status')).toContainText('No legal moves for this piece');
    await expect(page.locator('.square.legal')).toHaveCount(0);
    await square('e3').click();
    await expect(page.locator('#status')).toContainText('That move is not legal');
    await expect(page.locator('#moves button')).toHaveCount(0);
    await expect(page.locator('#turn')).toHaveText('White to move');
    await expect(square('c1')).toHaveAttribute('aria-label', /White bishop/);
    await expect(square('e3')).toHaveAttribute('aria-label', 'e3, empty');
    await expect.poll(savedMoves).toEqual([]);

    // Clear diagonal: after e4 e5, the f1 bishop has an open path to c4.
    for (const name of ['e2', 'e4', 'e7', 'e5']) await square(name).click();
    await expect(page.locator('#moves button')).toHaveCount(2);
    await square('f1').click();
    await expect(square('c4')).toHaveClass(/\blegal\b/);
    await square('c4').click();
    await expect(page.locator('#moves button')).toHaveCount(3);
    await expect(page.locator('#moves button').last()).toHaveText('Bc4');
    await expect(square('f1')).toHaveAttribute('aria-label', /f1, empty/);
    await expect(square('c4')).toHaveAttribute('aria-label', /c4, White bishop/);
    await expect.poll(savedMoves).toEqual(['e2e4', 'e7e5', 'f1c4']);
});
