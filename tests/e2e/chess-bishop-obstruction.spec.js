const { test, expect } = require('./fixtures');

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('bishops cannot pass through an occupied square at 390x844', async ({ page }) => {
    await page.goto('/play/chess.html');
    await page.getByRole('radio', { name: /2 players/ }).tap();
    await page.locator('#new-game button[type=submit]').tap();
    const square = name => page.locator(`[data-square=${name}]`);
    const moves = page.locator('#moves button');
    const savedMoves = () => page.evaluate(() => JSON.parse(localStorage.getItem('arcade_chess_save_v1'))?.moves);
    const expectSquare = async (name, piece, ...details) => {
        await expect(square(name)).toHaveAttribute('aria-label', [name, piece, ...details].join(', '));
        // Chessground renders the pieces separately from the accessible squares.
        await expect.poll(() => page.locator('cg-board piece').evaluateAll((pieces, key) =>
            pieces.filter(p => p.cgKey === key).map(p => p.cgPiece), name
        )).toEqual(piece === 'empty' ? [] : [piece.toLowerCase()]);
    };

    const expectBlocked = async (from, color, history) => {
        await expect(square(from)).toHaveAttribute('aria-pressed', 'true');
        await expect(square('e3')).not.toHaveClass(/\blegal\b/);
        await square('e3').tap();
        await expect(page.locator('#status')).toContainText('That move is not legal');
        await expect(page.locator('#turn')).toHaveText(`${color} to move`);
        await expect(moves).toHaveCount(history.length);
        await expectSquare(from, `${color} bishop`);
        await expectSquare('e3', 'empty');
        await expect.poll(savedMoves).toEqual(history);
    };

    // White cannot jump its own pawn on d2.
    await expectSquare('d2', 'White pawn');
    await square('c1').tap();
    await expect(page.locator('#status')).toContainText('No legal moves for this piece');
    await expect(page.locator('.square.legal')).toHaveCount(0);
    await expectBlocked('c1', 'White', []);
    await expectSquare('d2', 'White pawn');

    // After e4 e5 the other bishop has a clear diagonal to c4.
    for (const name of ['e2', 'e4', 'e7', 'e5']) await square(name).tap();
    await expect(moves).toHaveCount(2);
    await square('f1').tap();
    await expect(square('c4')).toHaveClass(/\blegal\b/);
    await square('c4').tap();
    await expect(moves).toHaveCount(3);
    await expect(moves.last()).toHaveText('Bc4');
    await expect(page.locator('#turn')).toHaveText('Black to move');
    await expectSquare('f1', 'empty', 'last move');
    await expectSquare('c4', 'White bishop', 'last move');
    const opening = ['e2e4', 'e7e5', 'f1c4'];
    await expect.poll(savedMoves).toEqual(opening);

    // Black can capture the opposing pawn on d4, but cannot pass it to reach e3.
    for (const name of ['f8', 'c5', 'd2', 'd4']) await square(name).tap();
    await expect(moves).toHaveText(['e4', 'e5', 'Bc4', 'Bc5', 'd4']);
    await square('c5').tap();
    await expect(square('d4')).toHaveAttribute('aria-label', /legal capture/);
    const beforeJump = [...opening, 'f8c5', 'd2d4'];
    await expectBlocked('c5', 'Black', beforeJump);
    await expectSquare('d4', 'White pawn', 'legal capture', 'last move');

    // After a6 and d5, retry the same diagonal with d4 clear.
    for (const name of ['a7', 'a6', 'd4', 'd5']) await square(name).tap();
    await expectSquare('d4', 'empty', 'last move');
    await square('c5').tap();
    await expect(square('e3')).toHaveClass(/\blegal\b/);
    await square('e3').tap();
    await expect(moves.last()).toHaveText('Be3');
    await expectSquare('c5', 'empty', 'last move');
    await expectSquare('e3', 'Black bishop', 'last move');
    await expect(page.locator('#turn')).toHaveText('White to move');
    await expect.poll(savedMoves).toEqual([...beforeJump, 'a7a6', 'd4d5', 'c5e3']);
});
