const { test, expect } = require('./fixtures');
const { chessSave } = require('../fixtures/chess-castling');

const queenOpening = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'g1f3', 'g7g6', 'd2d3', 'f7f6'];
const ownBlockers = [...queenOpening, 'g2g4', 'a7a6', 'g4g5', 'h7h6'];
const queenPositions = [
    {
        side: 'White', blockers: 'opposing', queen: 'h5', moves: queenOpening,
        // Empty landing squares beyond the e5 and g6 pawns.
        targets: ['d5', 'f7'], control: ['e5', 'Qxe5+'],
        labels: {
            d5: 'd5, empty', f7: 'f7, empty, last move',
            e5: 'e5, Black pawn, legal capture', g6: 'g6, Black pawn, legal capture',
            f5: 'f5, empty, legal move', g5: 'g5, empty, legal move'
        }
    },
    {
        side: 'Black', blockers: 'opposing', queen: 'h4', moves: ['e2e4', 'e7e5', 'd2d4', 'd8h4', 'g2g3'],
        // A second pawn behind each blocker must not be capturable.
        targets: ['d4', 'f2'], control: ['g3', 'Qxg3'],
        labels: {
            d4: 'd4, White pawn', f2: 'f2, White pawn',
            e4: 'e4, White pawn, legal capture', g3: 'g3, White pawn, legal capture, last move'
        }
    },
    {
        side: 'White', blockers: 'friendly', queen: 'h5', moves: ownBlockers,
        targets: ['f5', 'e2'], control: ['g4', 'Qg4'],
        labels: { g5: 'g5, White pawn', f5: 'f5, empty', f3: 'f3, White knight', e2: 'e2, empty', d1: 'd1, empty' }
    },
    {
        side: 'Black', blockers: 'friendly', queen: 'd8', moves: [...ownBlockers, 'h2h3'],
        targets: ['b8', 'g5'], control: ['e7', 'Qe7'],
        labels: { c8: 'c8, Black bishop', b8: 'b8, empty', f6: 'f6, Black pawn', g5: 'g5, White pawn' }
    }
];

async function dragQueen(page, from, to, touch) {
    const center = async square => {
        const { x, y, width, height } = await page.locator(`[data-square=${square}]`).boundingBox();
        return { x: x + width / 2, y: y + height / 2 };
    };
    const start = await center(from), end = await center(to);
    if (touch) {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] });
    } else {
        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        await page.mouse.move(end.x, end.y, { steps: 8 });
    }
    await expect(page.locator('cg-board piece.queen.dragging')).toBeVisible();
    if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.mouse.up();
}

function chessPosition(page) {
    return page.evaluate(() => ({
        pieces: Array.from(document.querySelectorAll('cg-board piece'), p => [p.cgKey, p.cgPiece]).sort(),
        squares: Array.from(document.querySelectorAll('#board [data-square]'), s => s.getAttribute('aria-label').split(', ', 2)),
        history: Array.from(document.querySelectorAll('#moves button'), b => b.textContent),
        turn: document.querySelector('#turn').textContent,
        saved: localStorage.getItem('arcade_chess_save_v1')
    }));
}

for (const hasTouch of [false, true]) {
    test.describe(hasTouch ? 'touch at 390x844' : 'mouse at 390x844', () => {
        test.use({ viewport: { width: 390, height: 844 }, hasTouch, isMobile: hasTouch });

        for (const { side, blockers, queen, moves, targets, labels, control } of queenPositions) {
            test(`${side} queen cannot cross ${blockers} pieces horizontally or diagonally`, async ({ page, context, browserName }) => {
                const save = chessSave(moves, 'queen-obstruction-proof');
                await page.addInitScript(value => localStorage.setItem('arcade_chess_save_v1', value), JSON.stringify(save));
                await page.goto('/play/chess.html');
                await page.locator('#continue').click();
                await expect(page.locator('#board')).toHaveAttribute('data-renderer', 'chessground');
                await expect(page.locator('#moves button')).toHaveCount(moves.length);
                await expect(page.locator('cg-board piece')).toHaveCount(32);
                await expect(page.locator('cg-board piece.anim')).toHaveCount(0);
                const queens = () => page.locator(`cg-board piece.${side.toLowerCase()}.queen`).evaluateAll(pieces => pieces.map(p => p.cgKey));
                expect(await queens()).toEqual([queen]);
                const before = await chessPosition(page);
                expect(before.turn).toBe(`${side} to move`);
                expect(JSON.parse(before.saved).moves).toEqual(moves);

                const square = name => page.locator(`[data-square=${name}]`);
                const press = name => hasTouch ? square(name).tap() : square(name).click();
                const touch = hasTouch && browserName === 'chromium' ? await context.newCDPSession(page) : null;
                for (const target of targets) {
                    await dragQueen(page, queen, target, touch);
                    await expect(page.locator('#status')).toContainText('Move cancelled.');
                    await expect.poll(() => chessPosition(page)).toEqual(before);

                    await press(queen);
                    await expect(square(queen)).toHaveAttribute('aria-pressed', 'true');
                    for (const [name, label] of Object.entries(labels)) {
                        await expect(square(name)).toHaveAttribute('aria-label', label);
                    }
                    await press(target);
                    await expect(page.locator('#status')).toContainText('That move is not legal.');
                    expect(await chessPosition(page)).toEqual(before);
                    await square(queen).press('Escape');
                }

                // A legal move from the same square must still commit.
                const [to, notation] = control;
                if (touch) await dragQueen(page, queen, to, touch);
                else {
                    await press(queen);
                    await press(to);
                }
                await expect(page.locator('#moves button')).toHaveCount(moves.length + 1);
                await expect(page.locator('#moves button').last()).toHaveText(notation);
                await expect.poll(queens).toEqual([to]);
            });
        }
    });
}
