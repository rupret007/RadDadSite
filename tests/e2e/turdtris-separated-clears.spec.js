const { test, expect } = require('./fixtures');

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('Turdtris clears two nonadjacent rows together and keeps the row between them', async ({ page }) => {
    await page.goto('/play/turdtris.html');
    const play = page.locator('#attractPlay');
    await expect(play).toBeEnabled();
    if (await play.isVisible()) await play.tap();
    await expect.poll(() => page.evaluate(() => hasStartedRun && !!tetromino)).toBe(true);

    // Row 21 is full except column 4, row 19 is full except column 4, and the
    // row between them is also short column 7 so it stays incomplete.
    const before = await page.evaluate(() => {
        for (let row = 0; row < rows; row++) playfield[row].fill(0);
        playfield[rows - 1].fill('J');
        playfield[rows - 1][4] = 0;
        // Distinct neighbors expose a misplaced cell even if the gap survives.
        playfield[rows - 2] = ['T', 'L', 'S', 'O', 0, 'J', 'Z', 0, 'T', 'L'];
        playfield[rows - 3].fill('S');
        playfield[rows - 3][4] = 0;
        // A clockwise turn puts the I's occupied column over both gaps.
        tetrominoSequence.push('I');
        tetromino = getNextTetromino();
        tetromino.col = 2;
        return { lines: linesCleared, pieces: runStats.pieces, height: playfield.length };
    });

    await page.getByRole('button', { name: 'Rotate', exact: true }).tap();
    await page.getByRole('button', { name: 'Hard drop' }).tap();

    const after = await page.evaluate(() => ({
        lines: linesCleared,
        pieces: runStats.pieces,
        playfield
    }));

    expect(after.pieces - before.pieces).toBe(1);
    expect(after.lines - before.lines).toBe(2);
    expect(after.playfield).toHaveLength(before.height);

    // The middle row falls one place with its gap at column 7 intact.
    // The top cell of the I falls two places. All other cells are empty.
    const expected = Array.from({ length: 22 }, () => new Array(10).fill(0));
    expected[21] = ['T', 'L', 'S', 'O', 'I', 'J', 'Z', 0, 'T', 'L'];
    expected[20][4] = 'I';

    expect(after.playfield).toStrictEqual(expected);
});
