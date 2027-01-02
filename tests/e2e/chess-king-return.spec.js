const { test, expect } = require('./fixtures');

test('moving the king away and back removes both castling rights at 390x844', async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/play/chess.html');
    await page.getByRole('radio', { name: /2 players/ }).check();
    await page.locator('#new-game button[type=submit]').click();

    const activate = locator => test.info().project.use.hasTouch ? locator.tap() : locator.click();
    const square = name => page.locator(`[data-square="${name}"]`);
    const moves = page.locator('#moves button');
    const play = async (from, to) => {
        await activate(square(from));
        await activate(square(to));
    };
    const expectCastleOffered = async (from, to) => {
        await activate(square(from));
        await expect(square(to)).toHaveClass(/\blegal\b/);
        await activate(square(from));
        await expect(square(to)).not.toHaveClass(/\blegal\b/);
    };
    const expectCastleRejected = async (from, to, plies, king, rook) => {
        await activate(square(from));
        await expect(square(from)).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('#status')).toContainText(`White king at ${from}.`);
        await expect(square(to)).not.toHaveClass(/\blegal\b/);
        await activate(square(to));
        await expect(page.locator('#status')).toContainText('That move is not legal.');
        await expect(moves).toHaveCount(plies);
        await expect(square(king)).toHaveAttribute('aria-label', new RegExp(`^${king}, White king`, 'i'));
        await expect(square(rook)).toHaveAttribute('aria-label', new RegExp(`^${rook}, White rook`, 'i'));
        // An illegal move leaves the king selected. Reset it before the next attempt.
        await activate(square(from));
        await expect(square(from)).toHaveAttribute('aria-pressed', 'false');
    };

    // Clear both flanks so both castles are legal for White before the king moves.
    for (const [from, to] of [['g2', 'g3'], ['a7', 'a6'], ['f1', 'g2'], ['a6', 'a5'],
        ['g1', 'f3'], ['a5', 'a4'], ['d2', 'd3'], ['b7', 'b6'],
        ['c1', 'f4'], ['b6', 'b5'], ['b1', 'c3'], ['b5', 'b4'],
        ['d1', 'd2'], ['c7', 'c6']]) { await play(from, to); }
    await expect(moves).toHaveCount(14);
    await expectCastleOffered('e1', 'g1');
    await expectCastleOffered('e1', 'c1');

    // Move the king away and back while both rooks stay on their home squares.
    for (const [from, to] of [['e1', 'f1'], ['c6', 'c5'], ['f1', 'e1'], ['d7', 'd6']]) { await play(from, to); }
    await expect(moves).toHaveCount(18);
    await expect(square('a1')).toHaveAttribute('aria-label', /^a1, White rook/i);
    await expect(square('h1')).toHaveAttribute('aria-label', /^h1, White rook/i);
    await expectCastleRejected('e1', 'g1', 18, 'e1', 'h1');
    await expectCastleRejected('e1', 'c1', 18, 'e1', 'a1');

    // The revoked rights survive saving and continuing the same game.
    await page.reload();
    await page.locator('#continue').click();
    await expect(moves).toHaveCount(18);
    await expectCastleRejected('e1', 'g1', 18, 'e1', 'h1');
    await expectCastleRejected('e1', 'c1', 18, 'e1', 'a1');
    await page.screenshot({ path: test.info().outputPath('chess-king-return-390x844.png') });
});
