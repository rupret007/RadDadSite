const { test, expect } = require('./fixtures');

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });

async function startGame(page) {
    await page.addInitScript(() => {
        localStorage.setItem('turdsuite_guides_seen_v1', JSON.stringify({ 'turdtris.html': true }));
    });
    await page.goto('/play/turdtris.html');
    const play = page.locator('#attractPlay');
    await expect(play).toBeEnabled();
    if (await play.isVisible()) await play.tap();
    await expect.poll(() => page.evaluate(() => !!tetromino && !paused && !gameOver)).toBe(true);
}

const readPiece = page => page.evaluate(() => ({
    name: tetromino.name,
    col: tetromino.col,
    row: tetromino.row,
    rotation: tetromino.rotation,
    matrix: tetromino.matrix.map(row => row.join('')).join('/')
}));

test('Turdtris ignores movement and rotation taps while automatically paused', async ({ page }) => {
    await startGame(page);
    // Leaving the tab pauses the run without a button press.
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect.poll(() => page.evaluate(() => paused)).toBe(true);
    const dialog = page.getByRole('dialog', { name: 'Paused', exact: true });
    await expect(dialog).toBeVisible();

    const before = await readPiece(page);

    for (const action of ['left', 'right', 'rotate', 'down']) {
        const control = page.locator('.mobile-controls [data-action="' + action + '"]');
        await expect(control).toBeVisible();
        await control.tap();
        expect(await readPiece(page), action).toEqual(before);
    }
    await page.waitForTimeout(100);

    // Taps must not move or rotate the piece, and the run must stay paused.
    expect(await readPiece(page)).toEqual(before);
    expect(await page.evaluate(() => paused)).toBe(true);

    await dialog.getByRole('button', { name: 'Resume', exact: true }).tap();
    await expect.poll(() => page.evaluate(() => paused)).toBe(false);
    const resumed = await readPiece(page);
    expect({ name: resumed.name, col: resumed.col, rotation: resumed.rotation, matrix: resumed.matrix })
        .toEqual({ name: before.name, col: before.col, rotation: before.rotation, matrix: before.matrix });
    expect(resumed.row).toBeGreaterThanOrEqual(before.row);
});

test('Turdtris resumes with one tap after rotating to landscape and back', async ({ page }) => {
    await startGame(page);
    await page.setViewportSize({ width: 844, height: 390 });
    const dialog = page.locator('#pauseOverlay');
    await expect(dialog).toBeVisible();
    await expect.poll(() => page.evaluate(() => paused)).toBe(true);
    const before = await readPiece(page);

    await page.setViewportSize({ width: 390, height: 844 });
    const resume = dialog.getByText('Resume', { exact: true });
    await expect(resume).toBeInViewport();
    expect(await readPiece(page)).toEqual(before);
    await resume.tap({ timeout: 5000 });
    await expect(dialog).toBeHidden();
    expect(await page.evaluate(() => paused)).toBe(false);
});
