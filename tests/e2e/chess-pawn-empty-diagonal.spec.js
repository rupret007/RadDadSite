const { test, expect } = require('./fixtures');

test('an opening pawn cannot move diagonally onto an empty square at 390x844', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/play/chess.html');
    await page.getByRole('radio', { name: /1 player/ }).check();
    await page.locator('#new-game button[type=submit]').click();

    const pawn = page.locator('[data-square=e2]');
    const target = page.locator('[data-square=f3]');
    await pawn.click();
    await expect(pawn).toHaveAttribute('aria-pressed', 'true');
    await expect(target).toHaveAccessibleName('f3, empty');
    await target.click();

    await expect(page.locator('#status')).toHaveText(/That move is not legal/);
    await expect(page.locator('#turn')).toHaveText('White to move');
    await expect(page.locator('#moves button')).toHaveCount(0);
    await expect(pawn).toHaveAccessibleName(/White pawn/);
    await expect(target).toHaveAccessibleName('f3, empty');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('arcade_chess_save_v1')).moves)).toEqual([]);
});
