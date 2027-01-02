const { test, expect } = require('./fixtures');
const { CHESS_CASTLING_FIXTURES, chessSave } = require('../fixtures/chess-castling');

async function start(page, mode = 'computer') {
    await page.goto('/play/chess.html');
    await page.getByRole('radio', { name: mode === 'local' ? /2 players/ : /1 player/ }).check();
    await page.locator('#new-game button[type=submit]').click();
}
async function move(page, from, to) {
    await page.locator(`[data-square=${from}]`).click();
    await page.locator(`[data-square=${to}]`).click();
}

test('the replacement board drags under Rad Dad CSP, serves licensed art and resumes the same game', async ({ page }) => {
    const errors = [], failed = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (response.status() >= 400) failed.push(response.url()); });
    await start(page, 'local');
    await expect(page.locator('#board')).toHaveAttribute('data-renderer', 'chessground');
    const from = await page.locator('[data-square=e2]').boundingBox(), to = await page.locator('[data-square=e4]').boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2); await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    await page.mouse.up(); await expect(page.locator('#moves button')).toHaveCount(1);
    await expect.poll(() => page.locator('cg-board piece.pawn.white').evaluateAll(pieces => pieces.some(p => p.cgKey === 'e4'))).toBe(true);
    const piece = page.locator('cg-board piece.pawn.white').first();
    await expect(piece).toHaveCSS('background-image', /royal-flush-pieces\.webp/);
    const license = await page.request.get('/play/assets/chess/Spatial-LICENSE.txt');
    expect(license.status()).toBe(200); expect(await license.text()).toContain('Maurizio Monge');
    const source = await page.request.get('/play/assets/chess/chessground-10.5.0-source.tar.gz'); expect(source.status()).toBe(200);
    await page.route('**/assets/chess/royal-flush-pieces.webp', route => route.abort());
    await page.reload(); await page.locator('#continue').click();
    await expect(piece).toHaveCSS('background-image', /spatial-wp\.svg/);
    await expect(page.locator('#moves button')).toHaveCount(1); await move(page, 'e7', 'e5');
    await expect(page.locator('#moves button')).toHaveCount(2);
    expect(errors).toEqual([]); expect(failed).toEqual([]);
});

for (const asset of ['pieces/spatial-wk.svg', 'chessground.js']) {
    test(`missing ${asset} keeps saved play safe and recovers deliberately`, async ({ page }) => {
        await start(page, 'local'); await move(page, 'e2', 'e4'); await expect(page.locator('#moves button')).toHaveCount(1);
        const saved = await page.evaluate(() => localStorage.getItem('arcade_chess_save_v1'));
        await page.route(`**/assets/chess/${asset}`, route => route.abort()); await page.reload();
        await expect(page.locator('#suite-load-state')).toBeVisible();
        await expect(page.locator('#new-game button[type=submit]')).toBeDisabled();
        expect(await page.evaluate(() => localStorage.getItem('arcade_chess_save_v1'))).toBe(saved);
        await page.unroute(`**/assets/chess/${asset}`); await page.getByRole('button', { name: 'Try again', exact: true }).click();
        await page.locator('#continue').click(); await expect(page.locator('#moves button')).toHaveCount(1);
        await move(page, 'e7', 'e5'); await expect(page.locator('#moves button')).toHaveCount(2);
    });
}

test('chess runs the self-hosted computer under Rad Dad CSP and keeps its own save', async ({ page }) => {
    const errors = [], music = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (/\.(mp3|m4a)(?:\?|$)|suite-music\.js/.test(request.url())) music.push(request.url()); });
    await page.goto('/');
    await page.evaluate(() => localStorage.setItem('turdtrisHighScore', '321'));
    await start(page);
    await move(page, 'e2', 'e4');
    await expect(page.locator('#moves button')).toHaveCount(2);
    await page.locator('#hint').click();
    await expect(page.locator('#status')).toHaveText(/^Try /);
    await page.locator('#undo').click();
    await expect(page.locator('#moves button')).toHaveCount(0);
    await move(page, 'd2', 'd4');
    await expect(page.locator('#moves button')).toHaveCount(2);
    await page.locator('#mute').click();
    await page.reload();
    await page.locator('#continue').click();
    await expect(page.locator('#moves button')).toHaveCount(2);
    expect(await page.evaluate(() => Suite.isMuted())).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem('turdtrisHighScore'))).toBe('321');
    await page.locator('.chess-hub').click();
    await expect(page.locator('.game-card[href="chess.html"] .play')).toContainText('Continue');
    await expect(page.locator('.game-card')).toHaveCount(9);
    expect(errors).toEqual([]);
    expect(music).toEqual([]);
});

test('chess local checkmate, result review and PGN export work without a server opponent', async ({ page }) => {
    await start(page, 'local');
    for (const [from, to] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) await move(page, from, to);
    await expect(page.locator('#turn')).toHaveText('Black wins!');
    await expect(page.locator('#status')).toHaveText('Checkmate');
    await page.reload();
    await expect(page.locator('#continue')).toHaveText('Review last game');
    await page.locator('#continue').click();
    await page.locator('#game-options > summary').click();
    const download = page.waitForEvent('download');
    await page.locator('#export').click();
    expect((await download).suggestedFilename()).toBe('royal-flush-chess.pgn');
    const stats = await page.evaluate(() => JSON.parse(localStorage.getItem('arcade_chess_results_v1')));
    expect(stats.local).toBe(1);
    await page.locator('.chess-hub').click();
    await expect(page.locator('.game-card[href="chess.html"] .play')).not.toContainText('Continue');
    const card = page.locator('.game-card[href="chess.html"]');
    await expect(card.locator('.suite-hub-stat')).toContainText('1 completed');
    await expect(card).toHaveAccessibleName('Royal Flush Chess');
    await expect(card).toHaveAccessibleDescription(/1 completed/);
    await page.evaluate(() => localStorage.removeItem('arcade_chess_results_v1'));
    await page.reload();
    await expect(card.locator('.suite-hub-stat')).toHaveCount(0);
    await expect(card).toHaveClass(/\blast-played\b/);
    await expect(card).toHaveAccessibleDescription('Play the computer or 2 players on one device. Play again — last played');
});

test.describe('Mobile chess', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test("Fool's Mate ends play with Black as winner and further taps leave the board unchanged at 390x844", async ({ page }) => {
        const tap = square => page.locator(`[data-square=${square}]`).tap();
        await start(page, 'local');
        for (const square of ['f2', 'f3', 'e7', 'e5', 'g2', 'g4', 'd8', 'h4']) await tap(square);
        await expect(page.locator('#turn')).toBeVisible();
        await expect(page.locator('#turn')).toHaveText('Black wins!');
        await expect(page.locator('#status')).toBeVisible();
        await expect(page.locator('#status')).toHaveText('Checkmate');
        await expect(page.locator('#result')).toBeVisible();
        await expect(page.locator('#board')).toHaveAttribute('aria-label', /Black wins\. Checkmate\. Game finished\./);
        for (const id of ['#hint', '#undo', '#claim', '#resign']) await expect(page.locator(id)).toBeDisabled();

        const snapshot = () => page.evaluate(() => ({
            save: localStorage.getItem('arcade_chess_save_v1'),
            results: localStorage.getItem('arcade_chess_results_v1'),
            turn: document.getElementById('turn').textContent,
            status: document.getElementById('status').textContent,
            resultHidden: document.getElementById('result').hidden,
            controls: [...document.querySelectorAll('#hint, #undo, #claim, #resign')].map(button => [button.id, button.disabled]),
            boardLabel: document.getElementById('board').getAttribute('aria-label'),
            moves: [...document.querySelectorAll('#moves button')].map(button => button.textContent),
            squares: [...document.querySelectorAll('#board [data-square]')].map(button => [
                button.dataset.square, button.className, button.getAttribute('aria-label'), button.getAttribute('aria-pressed')
            ]),
            markers: [...document.querySelectorAll('#board cg-board square')].map(square => [square.className, square.cgKey]).sort(),
            pieces: [...document.querySelectorAll('#board cg-board piece')].map(piece => [piece.className, piece.cgKey]).sort()
        }));

        // Wait for the mating queen and the rest of the artwork to finish moving.
        await expect(page.locator('#board cg-board piece.black.queen')).toHaveJSProperty('cgKey', 'h4');
        await expect(page.locator('#board cg-board piece:is(.anim, .fading, .dragging)')).toHaveCount(0);
        const before = await snapshot();
        expect(before.squares).toHaveLength(64);
        expect(before.pieces).toHaveLength(32);
        expect(before.moves).toEqual(['f3', 'e5', 'g4', 'Qh4#']);
        const save = JSON.parse(before.save);
        expect(save.result).toEqual({ winner: 'b', reason: 'Checkmate' });
        expect(JSON.parse(before.results)).toMatchObject({ local: 1, ids: [save.id] });

        for (const square of ['f3', 'f4', 'g4', 'g5', 'h4', 'e1', 'e2', 'd1']) {
            await tap(square);
            // Let Chessground process the tap and paint before the next tap can clear a selection.
            await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
            expect(await snapshot(), `After tapping ${square}`).toEqual(before);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
});

test('phone visitors can select two players immediately without downloading the computer', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const engine = [];
    page.on('request', request => { if (/stockfish.*\.(js|wasm)/.test(request.url())) engine.push(request.url()); });
    await page.goto('/play/chess.html');
    await expect(page.getByRole('radio', { name: /1 player/ })).toBeVisible();
    await page.getByRole('radio', { name: /2 players/ }).check();
    await expect(page.locator('#computer-options')).toBeHidden();
    const play = page.getByRole('button', { name: 'Play 2-player chess →' });
    const box = await play.boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0); expect(box.y + box.height).toBeLessThanOrEqual(568);
    await play.click(); await move(page, 'e2', 'e4'); await move(page, 'e7', 'e5');
    await expect(page.locator('#moves button')).toHaveCount(2);
    await page.reload(); await page.locator('#continue').click();
    await expect(page.locator('#game-label')).toContainText('PASS & PLAY');
    await expect(page.locator('#moves button')).toHaveCount(2);
    expect(engine).toEqual([]);
});

test('the optional visual guide starts at the heading and closes without changing the board', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await start(page, 'local'); await move(page, 'e2', 'e4');
    await page.locator('#game-options > summary').click(); await page.locator('#help').click();
    expect(await page.locator('#guide').evaluate(el => el.scrollTop)).toBe(0);
    await page.locator('#piece-guide summary').click();
    await expect(page.locator('#piece-reference dt')).toHaveCount(6);
    await page.getByRole('button', { name: 'Close how to play' }).click();
    await expect(page.locator('#guide')).not.toBeVisible();
    await expect(page.locator('#moves button')).toHaveCount(1);
    await move(page, 'e7', 'e5'); await expect(page.locator('#moves button')).toHaveCount(2);
});

for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }, { width: 480, height: 430 }, { width: 440, height: 280 }, { width: 480, height: 320 }, { width: 568, height: 320 }, { width: 667, height: 375 }]) {
    test(`chess board stays square and its controls remain reachable at ${viewport.width}×${viewport.height}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await start(page, 'local');
        const board = await page.locator('#board').boundingBox();
        expect(Math.abs(board.height - board.width)).toBeLessThan(1);
        if (viewport.width > viewport.height) {
            expect(board.y).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height).toBeLessThanOrEqual(viewport.height);
            const table = await page.locator('.chess-table').boundingBox();
            expect(table.y).toBeGreaterThanOrEqual(0);
            expect(table.y + table.height).toBeLessThanOrEqual(viewport.height);
            if (viewport.width >= 640) {
                const header = await page.locator('.chess-header').boundingBox();
                expect(header.x).toBeGreaterThanOrEqual(table.x + table.width);
                expect(board.width).toBeGreaterThan(viewport.height - 90);
            }
        }
        const square = await page.locator('[data-square=e2]').boundingBox();
        expect(Math.abs(square.height - square.width)).toBeLessThan(1);
        await page.locator('[data-square=e2]').focus();
        await page.keyboard.press('Enter');
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('Enter');
        await expect(page.locator('#moves button')).toHaveCount(1);
        await page.locator('#game-options > summary').click();
        await page.locator('#suite-arcade-a11y-toggle').click();
        await expect(page.locator('#suite-arcade-a11y-toggle')).toHaveText('Contrast on');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
}

test('computer play keeps both player strips and board visible through rotation and flipping', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await start(page); await move(page, 'e2', 'e4'); await expect(page.locator('#moves button')).toHaveCount(2);
    for (const viewport of [{ width: 440, height: 280 }, { width: 480, height: 320 }, { width: 568, height: 320 }, { width: 667, height: 375 }, { width: 844, height: 390 }]) {
        await page.setViewportSize(viewport);
        for (const flip of [false, true]) {
            if (flip) await page.locator('#flip').click();
            const table = await page.locator('.chess-table').boundingBox();
            expect(table.y).toBeGreaterThanOrEqual(0); expect(table.y + table.height).toBeLessThanOrEqual(viewport.height);
        }
    }
});

test('chess exposes intentional retry when its computer request fails', async ({ page }) => {
    let blocked = 0;
    await page.context().route('**/stockfish-19-lite-single.wasm', route => { blocked++; return route.abort(); });
    await start(page);
    await move(page, 'e2', 'e4');
    await expect(page.locator('#engine-recovery')).toBeVisible({ timeout: 20000 });
    expect(blocked).toBeGreaterThan(0);
    await expect(page.locator('#moves button')).toHaveCount(1);
    await page.context().unroute('**/stockfish-19-lite-single.wasm');
    await page.locator('#retry').click();
    await expect(page.locator('#moves button')).toHaveCount(2);
    await expect(page.locator('#engine-recovery')).toBeHidden();
});

test('a delayed engine reply cannot survive undo or restart', async ({ page }) => {
    let release;
    const ready = new Promise(resolve => { release = resolve; });
    let blocked = 0;
    await page.context().route('**/stockfish-19-lite-single.wasm', async route => {
        blocked++;
        await ready;
        await route.continue().catch(() => {});
    });
    try {
        await start(page);
        await move(page, 'e2', 'e4');
        await expect.poll(() => blocked).toBeGreaterThan(0);
        await page.locator('#undo').click();
        await expect(page.locator('#moves button')).toHaveCount(0);
        release();
        await page.waitForTimeout(800);
        await expect(page.locator('#moves button')).toHaveCount(0);
        await page.context().unroute('**/stockfish-19-lite-single.wasm');
        await move(page, 'd2', 'd4');
        await expect(page.locator('#moves button')).toHaveCount(2);
    } finally { release(); }
});

test('local play works offline and computer failure preserves the position for retry', async ({ page }) => {
    await start(page, 'local');
    await page.context().setOffline(true);
    await move(page, 'e2', 'e4');
    await expect(page.locator('#moves button')).toHaveCount(1);
    await page.context().setOffline(false);
    await page.locator('#game-options > summary').click();
    await page.locator('#new').click();
    await page.locator('input[name=mode][value=computer]').check();
    await page.locator('#new-game button[type=submit]').click();
    await page.locator('#confirm-yes').click();
    await page.context().setOffline(true);
    await move(page, 'd2', 'd4');
    await expect(page.locator('#engine-recovery')).toBeVisible({ timeout: 20000 });
    await expect(page.locator('#moves button')).toHaveCount(1);
    await page.context().setOffline(false);
    await page.locator('#retry').click();
    await expect(page.locator('#moves button')).toHaveCount(2);
});

for (const [width, height] of [[320, 568], [640, 375], [812, 375]]) {
    test(`chess setup keeps Start in view on a ${width} by ${height} phone`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto('/play/chess.html');
        await expect(page.getByRole('region', { name: 'Your next move?', exact: true })).toBeVisible();
        const startGame = page.locator('#new-game button[type=submit]');
        await expect(startGame).toBeEnabled();
        await expect(startGame).toBeInViewport({ ratio: 1 });
        const help = page.getByRole('button', { name: 'How to play', exact: true });
        await expect(help).toBeInViewport({ ratio: 1 });
        const [startBox, helpBox] = await Promise.all([startGame.boundingBox(), help.boundingBox()]);
        expect(startBox.x + startBox.width).toBeLessThanOrEqual(helpBox.x);
        await expect(page.getByRole('combobox', { name: 'Opponent' })).toBeInViewport({ ratio: 1 });
        await expect(page.getByRole('combobox', { name: 'Your pieces' })).toBeInViewport({ ratio: 1 });

        await page.getByRole('radio', { name: /2 players/ }).check();
        await expect(page.getByText(/White goes first. Pass the device/)).toBeVisible();
        await expect(startGame).toBeInViewport({ ratio: 1 });
        await startGame.click();
        await expect(page.locator('#board')).toBeVisible();
        await move(page, 'e2', 'e4');
        await expect(page.locator('#moves button')).toHaveCount(1);
        await page.reload();
        const resume = page.getByRole('button', { name: 'Continue game', exact: true });
        await expect(resume).toBeInViewport({ ratio: 1 });
        await resume.click();
        await expect(page.locator('#moves button')).toHaveCount(1);
    });
}

test('Chess skip link targets the visible setup or board', async ({ page }) => {
    await page.goto('/play/chess.html');
    const setupSkip = page.getByRole('link', { name: 'Skip to match setup', exact: true });
    const boardSkip = page.getByRole('link', { name: 'Skip to chessboard', exact: true });
    await expect(setupSkip).toHaveAttribute('href', '#new-game');
    await expect(boardSkip).toHaveCount(0);
    await setupSkip.focus();
    await expect(setupSkip).toBeInViewport({ ratio: 1 });
    await setupSkip.press('Enter');
    await expect(page.locator('#new-game')).toBeFocused();

    await page.getByRole('radio', { name: /2 players/ }).check();
    await page.locator('#new-game button[type=submit]').click();
    await expect(setupSkip).toHaveCount(0);
    await expect(boardSkip).toHaveAttribute('href', '#board');
    await boardSkip.focus();
    await expect(boardSkip).toBeInViewport({ ratio: 1 });
    await boardSkip.press('Enter');
    await expect(page.locator('#board')).toBeFocused();
});

test('the Arcade skips chess modules until there is a saved game to check', async ({ page }) => {
    const chessRequests = [];
    page.on('request', request => {
        const path = new URL(request.url()).pathname;
        if (path.endsWith('/games/chess-core.js') || path.endsWith('/assets/chess/chess.js')) {
            chessRequests.push(path);
        }
    });
    await page.goto('/play/', { waitUntil: 'networkidle' });
    await expect(page.locator('.game-card[href="chess.html"]')).toBeVisible();
    expect(chessRequests).toEqual([]);
});

test('pawns capture diagonally and cannot capture straight ahead at 390x844', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await start(page, 'local');
    const square = key => page.locator(`[data-square=${key}]`);
    const press = key => test.info().project.use.hasTouch ? square(key).tap() : square(key).click();
    const moves = page.locator('#moves button');
    const expectSquare = async (key, piece) => {
        await expect(square(key)).toHaveAttribute('aria-label', new RegExp(`^${key}, ${piece}\\b`));
        // Wait for captured artwork to fade, then check the board independently of its labels.
        await expect.poll(() => page.locator('cg-board piece').evaluateAll((pieces, key) =>
            pieces.filter(p => p.cgKey === key).map(p => p.cgPiece), key
        )).toEqual(piece === 'empty' ? [] : [piece.toLowerCase()]);
    };

    // White can take on d5 from e4, then Black can recapture there from c6.
    for (const [from, to] of [['c2', 'c4'], ['e7', 'e5'], ['c4', 'c5'], ['c7', 'c6'], ['e2', 'e4'], ['d7', 'd5']]) {
        await press(from);
        await press(to);
    }
    const history = ['c4', 'e5', 'c5', 'c6', 'e4', 'd5'];
    await expect(moves).toHaveText(history);
    for (const [side, enemy, from, blocked, san] of [
        ['White', 'Black', 'e4', 'e5', 'exd5'],
        ['Black', 'White', 'c6', 'c5', 'cxd5']
    ]) {
        await press(from);
        await expect(square('d5')).toHaveAttribute('aria-label', /\blegal capture\b/);
        await expect(square(blocked)).not.toHaveAttribute('aria-label', /legal/);
        await expectSquare(blocked, `${enemy} pawn`);
        await expectSquare('d5', `${enemy} pawn`);

        await press(blocked);
        await expect(page.locator('#status')).toContainText('That move is not legal.');
        await expect(moves).toHaveText(history);
        await expect(page.locator('#turn')).toHaveText(`${side} to move`);
        await expect(square(from)).toHaveAttribute('aria-pressed', 'true');
        await expectSquare(from, `${side} pawn`);
        await expectSquare(blocked, `${enemy} pawn`);
        await expectSquare('d5', `${enemy} pawn`);

        await press('d5');
        history.push(san);
        await expect(moves).toHaveText(history);
        await expect(page.locator('#turn')).toHaveText(`${enemy} to move`);
        await expectSquare(from, 'empty');
        await expectSquare('d5', `${side} pawn`);
        await expectSquare(blocked, `${enemy} pawn`);
    }
});

test('shows captured Chess pieces in play, review and a recovered game', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await start(page, 'local');
    for (const [from, to] of [['e2', 'e4'], ['d7', 'd5'], ['e4', 'd5'], ['c7', 'c6'], ['d5', 'c6']]) {
        await move(page, from, to);
    }
    const shelf = page.locator('#bottom-captured');
    await expect(shelf.locator('.capture-tray svg')).toHaveCount(1);
    await expect(shelf.locator('.capture-tray b')).toHaveText('×2');
    await expect(shelf.locator('.capture-detail')).toHaveText('Captured: 2 pawns');
    const previous = page.locator('#previous');
    if (!await previous.isVisible()) await page.locator('#moves-panel > summary').click();
    await previous.click();
    await expect(shelf.locator('.capture-detail')).toHaveText('Captured: 1 pawn');
    await expect(shelf.locator('.capture-tray b')).toHaveCount(0);
    await page.locator('#live').click();
    await expect(shelf.locator('.capture-tray b')).toHaveText('×2');
    await page.reload();
    await page.locator('#continue').click();
    await expect(shelf.locator('.capture-detail')).toHaveText('Captured: 2 pawns');
});

test('mobile Chess keeps shaded artwork without filtering every resting piece', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await start(page, 'local');
    const pieces = page.locator('#board piece:not(.ghost)');
    await expect(pieces).toHaveCount(32);
    await expect.poll(() => pieces.evaluateAll(nodes => nodes.every(node => {
        const style = getComputedStyle(node);
        return style.filter === 'none' && style.backgroundImage.includes('royal-flush-pieces.webp')
            && style.backgroundImage.includes('blob:');
    }))).toBe(true);
    // Each of the twelve cells must carry a visible shadow, even on WebKit.
    const shaded = await page.evaluate(async () => {
        const image = new Image();
        image.src = document.body.style.getPropertyValue('--chess-rest-shadow').split('"')[1];
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0);
        return Array.from({ length: 12 }, (_, i) => {
            const pixels = ctx.getImageData(i % 6 * 80, i < 6 ? 0 : 80, 80, 80).data;
            return pixels.some((value, index) => index % 4 === 3 && value > 128
                && (i < 6 ? pixels[index - 3] < 64 : pixels[index - 3] > 192));
        });
    });
    expect(shaded).toEqual(Array(12).fill(true));
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(pieces.first()).toHaveCSS('filter', /drop-shadow/);
});

test('Chess retains both original outlines when shadow caching is unavailable', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
        const encode = HTMLCanvasElement.prototype.toBlob;
        HTMLCanvasElement.prototype.toBlob = function (...args) {
            if (this.width === 480 && this.height === 160) throw new Error('Canvas export unavailable');
            return encode.apply(this, args);
        };
    });
    await start(page, 'local');
    for (const color of ['black', 'white']) {
        const piece = page.locator('#board piece.' + color).first();
        await expect(piece).toHaveCSS('background-image', /royal-flush-pieces\.webp/);
        await expect(piece).toHaveCSS('filter', /drop-shadow.*drop-shadow/);
    }
    await expect(page.locator('body')).not.toHaveAttribute('data-chess-shadows', '');
});

test('opposing kings cannot move onto adjacent squares at 390x844', async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width: 390, height: 844 });
    await start(page, 'local');
    const activate = locator => test.info().project.use.hasTouch ? locator.tap() : locator.click();
    const square = name => page.locator(`[data-square="${name}"]`);
    const moves = page.locator('#moves button');
    const play = async (from, to) => {
        await activate(square(from));
        await activate(square(to));
    };
    const savedGame = () => page.evaluate(() => localStorage.getItem('arcade_chess_save_v1'));
    const expectKing = (color, at) => expect.poll(() => page
        .locator(`cg-board piece.king.${color.toLowerCase()}:not(.fading):not(.anim)`)
        .evaluateAll(kings => kings.map(king => king.cgKey))).toEqual([at]);
    const expectRejected = async (from, to, plies, turn, opponent) => {
        const before = await savedGame();
        expect(JSON.parse(before)?.moves).toHaveLength(plies);
        await expect(square(from)).toHaveAttribute('aria-pressed', 'false');
        await activate(square(from));
        // Without the king selected, no square is marked and the check below
        // would pass for the wrong reason.
        await expect(square(from)).toHaveAttribute('aria-pressed', 'true');
        await expect(square(to)).not.toHaveClass(/\blegal\b/);
        await expect(page.locator('#status')).toContainText(`${turn} king at ${from}.`);
        await activate(square(to));
        await expect(page.locator('#status')).toContainText('That move is not legal.');
        // The rejection message alone cannot distinguish two different illegal targets.
        await expect(square(to)).toHaveAttribute('tabindex', '0');
        await expect(page.locator('#turn')).toHaveText(`${turn} to move`);
        await expectKing(turn, from);
        await expectKing(turn === 'Black' ? 'White' : 'Black', opponent);
        await expect(moves).toHaveCount(plies);
        await expect(square(from)).toHaveAttribute('aria-label', new RegExp(`^${from}, ${turn} king`, 'i'));
        await expect(square(to)).toHaveAttribute('aria-label', new RegExp(`^${to}, empty`, 'i'));
        expect(await savedGame()).toBe(before);
        await activate(square(from));
    };
    const expectLegal = async (from, to, plies, piece) => {
        await activate(square(from));
        await expect(square(to)).toHaveClass(/\blegal\b/);
        await activate(square(to));
        await expect(moves).toHaveCount(plies);
        await expectKing(piece, to);
        await expect(square(to)).toHaveAttribute('aria-label', new RegExp(`^${to}, ${piece} king`, 'i'));
        await expect(square(from)).toHaveAttribute('aria-label', new RegExp(`^${from}, empty`, 'i'));
    };

    // Stop the pawn on e3 so only White's king on g4 guards f5 and g5.
    for (const [from, to] of [['e2', 'e3'], ['e7', 'e6'], ['e1', 'e2'], ['e8', 'e7'],
        ['e2', 'f3'], ['e7', 'f6'], ['f3', 'g4']]) { await play(from, to); }
    await expect(moves).toHaveCount(7);

    // Black cannot step to f5 or g5, which touch White's king on g4.
    await expectRejected('f6', 'f5', 7, 'Black', 'g4');
    await expectRejected('f6', 'g5', 7, 'Black', 'g4');
    await expectLegal('f6', 'e5', 8, 'Black');

    // White cannot step to f4, which touches Black's king on e5, but f3 is legal.
    await expectRejected('g4', 'f4', 8, 'White', 'e5');
    await expectLegal('g4', 'f3', 9, 'White');

    // Once Black moves away, f4 is safe. Only the king on f4 guards e4 horizontally.
    await expectLegal('e5', 'd5', 10, 'Black');
    await expectLegal('f3', 'f4', 11, 'White');
    await expectRejected('d5', 'e4', 11, 'Black', 'f4');
    await expectLegal('d5', 'c5', 12, 'Black');
    await page.screenshot({ path: test.info().outputPath('chess-king-adjacency-390x844.png') });
});

test('castling rejects attacked squares and moves king and rook when legal at 390x844', async ({ page }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width: 390, height: 844 });
    const activate = locator => test.info().project.use.hasTouch ? locator.tap() : locator.click();
    const square = name => page.locator(`[data-square="${name}"]`);
    const renderedPiece = name => page.locator('#board piece').evaluateAll((nodes, key) => {
        const node = nodes.find(item => item.cgKey === key && !item.classList.contains('ghost') && !item.classList.contains('fading'));
        return node ? node.className : '';
    }, name);
    const loadFixture = async fixture => {
        // Leave the chess page first: its pagehide handler persists the previous
        // game, which would otherwise overwrite the next fixture's save.
        await page.goto('/play/');
        await page.evaluate(save => localStorage.setItem('arcade_chess_save_v1', JSON.stringify(save)), chessSave(fixture.moves));
        await page.goto('/play/chess.html');
        await page.locator('#continue').click();
        await expect(page.locator('#board')).toBeVisible();
        await expect(page.locator('#moves button')).toHaveCount(fixture.moves.length);
    };
    const expectPiece = async (name, color, role) => {
        await expect(square(name)).toHaveAttribute('aria-label', new RegExp(`^${name}, ${color} ${role}`, 'i'));
        await expect.poll(() => renderedPiece(name)).toMatch(new RegExp(`\\b${color} ${role}\\b`));
    };
    const expectEmpty = async name => {
        await expect(square(name)).toHaveAttribute('aria-label', new RegExp(`^${name}, empty`));
        await expect.poll(() => renderedPiece(name)).toBe('');
    };
    for (const fixture of CHESS_CASTLING_FIXTURES) {
        await loadFixture(fixture);
        if (fixture.casts) {
            let expectedMoves = fixture.moves.length;
            for (const cast of fixture.casts) {
                await activate(square(cast.from));
                await expect(square(cast.to)).toHaveClass(/\blegal\b/);
                await activate(square(cast.to));
                expectedMoves++;
                await expect(page.locator('#moves button')).toHaveCount(expectedMoves);
                await expect(page.locator('#moves button').last()).toHaveText(cast.san);
                await expectPiece(cast.king, cast.color, 'king');
                await expectPiece(cast.rook, cast.color, 'rook');
                await expectEmpty(cast.kingFrom);
                await expectEmpty(cast.rookFrom);
            }
        } else {
            await activate(square(fixture.select));
            await expect(square(fixture.select)).toHaveAttribute('aria-pressed', 'true');
            await expect(square(fixture.target)).not.toHaveClass(/\blegal\b/);
            await activate(square(fixture.target));
            await expect(page.locator('#moves button')).toHaveCount(fixture.moves.length);
            await expectPiece(fixture.king, 'white', 'king');
            await expectPiece(fixture.rook, 'white', 'rook');
            await expectEmpty(fixture.target);
        }
        await page.screenshot({ path: test.info().outputPath(`${fixture.name.replace(/[^a-z0-9]+/gi, '-')}.png`) });
    }
});

test('stalemate is a draw at 375x812', async ({ page }) => {
    const fixture = require('../fixtures/chess-stalemate.js');
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/play/chess.html');
    await page.evaluate(save => localStorage.setItem('arcade_chess_save_v1', JSON.stringify(save)), fixture.save);
    await page.reload();
    await page.locator('#continue').click();
    await expect(page.locator('#moves button')).toHaveCount(fixture.save.moves.length);
    await move(page, ...fixture.finalMove);
    await expect(page.locator('#turn')).toHaveText('A well-fought draw');
    await expect(page.locator('#status')).toHaveText('Stalemate');
    await expect(page.locator('#result')).toBeVisible();
    await expect(page.locator('#board')).toHaveAttribute('aria-label', /Draw\. Stalemate\. Game finished\./);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('arcade_chess_save_v1')));
    expect(saved.result).toEqual({ winner: null, reason: 'Stalemate' });
    const stats = await page.evaluate(() => JSON.parse(localStorage.getItem('arcade_chess_results_v1')));
    expect(stats.local).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a replacement rook on h1 does not restore white kingside castling at 390x844', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // 1. g4 b5 2. a4 Bb7 3. h4 Bxh1 4. d4 Bd5 5. Nf3 a6 6. Bg2 h6 7. Ng5 h5
    // 8. Ra3 Nf6 9. Rh3 a5 10. Rh1 g6: Black captured the original h1 rook with
    // Bxh1, then White's a1 rook walked to h1. f1 and g1 are empty and unattacked,
    // so only the lost castling right can stop e1-g1.
    await page.addInitScript(() => {
        try {
            localStorage.setItem('arcade_chess_save_v1', JSON.stringify({
                version: 1, id: 'captured-rook-rights-proof', mode: 'local', side: 'w', level: 'casual',
                start: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
                moves: ['g2g4', 'b7b5', 'a2a4', 'c8b7', 'h2h4', 'b7h1', 'd2d4', 'h1d5',
                    'g1f3', 'a7a6', 'f1g2', 'h7h6', 'f3g5', 'h6h5', 'a1a3', 'g8f6',
                    'a3h3', 'a6a5', 'h3h1', 'g7g6'],
                flipped: false, hints: 0, undos: 0, result: null, updated: 1
            }));
        } catch {}
    });
    await page.goto('/play/chess.html');
    await page.locator('#continue').click();
    await expect(page.locator('#board')).toHaveAttribute('data-renderer', 'chessground');
    await expect(page.locator('#moves button')).toHaveCount(20);
    const moveButtons = page.locator('#moves button');
    await expect(moveButtons.nth(5)).toHaveText('Bxh1');
    await expect(moveButtons.nth(18)).toHaveText('Rh1');
    const saved = await page.evaluate(() => localStorage.getItem('arcade_chess_save_v1'));
    const rooks = () => page.locator('cg-board piece.white.rook').evaluateAll(pieces => pieces.map(piece => piece.cgKey));
    expect(await rooks()).toEqual(['h1']);
    await expect(page.locator('[data-square=h1]')).toHaveAccessibleName('h1, White rook');
    await expect(page.locator('[data-square=e1]')).toHaveAccessibleName('e1, White king');
    // Selecting the king offers the one-square step to f1 but not castling to g1.
    await page.locator('[data-square=e1]').click();
    await expect(page.locator('[data-square=f1]')).toHaveAccessibleName('f1, empty, legal move');
    await expect(page.locator('[data-square=g1]')).toHaveAccessibleName('g1, empty');
    await page.locator('#board').dispatchEvent('keydown', { key: 'Escape' });
    // Drag and tap attempts to castle kingside are refused; position and save stay unchanged.
    const from = await page.locator('[data-square=e1]').boundingBox();
    const to = await page.locator('[data-square=g1]').boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2); await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    await page.mouse.up();
    await move(page, 'e1', 'g1');
    await expect(page.locator('#moves button')).toHaveCount(20);
    await expect(page.locator('#turn')).toHaveText('White to move');
    expect(await rooks()).toEqual(['h1']);
    await expect(page.locator('[data-square=e1]')).toHaveAccessibleName('e1, White king');
    expect(await page.evaluate(() => localStorage.getItem('arcade_chess_save_v1'))).toBe(saved);
});

test('knights can jump intervening pieces with g1 to f3 at 390x844', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await start(page, 'local');
    await expect(page.locator('#board piece:not(.ghost)')).toHaveCount(32);
    await expect(page.locator('[data-square=f2]')).toHaveAttribute('aria-label', /White pawn/);
    await expect(page.locator('[data-square=g2]')).toHaveAttribute('aria-label', /White pawn/);
    await page.locator('[data-square=g1]').click();
    await expect(page.locator('[data-square=f3]')).toHaveAttribute('aria-label', /legal move/);
    await expect(page.locator('[data-square=h3]')).toHaveAttribute('aria-label', /legal move/);
    await expect(page.locator('[data-square=g1]')).toHaveAttribute('class', /selected/);
    await page.locator('[data-square=f3]').click();
    await expect(page.locator('#moves button')).toHaveCount(1);
    await expect(page.locator('#moves button')).toHaveText('Nf3');
    await expect(page.locator('[data-square=f3]')).toHaveAttribute('aria-label', /White knight/);
    await expect(page.locator('[data-square=g1]')).toHaveAttribute('aria-label', /empty/);
    await expect(page.locator('[data-square=f2]')).toHaveAttribute('aria-label', /White pawn/);
    await expect(page.locator('[data-square=g2]')).toHaveAttribute('aria-label', /White pawn/);
    await expect(page.locator('#board')).toHaveAttribute('aria-label', /Black to move\./);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('arcade_chess_save_v1')).moves)).toEqual(['g1f3']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a starting pawn cannot jump over an occupied square at 390x844', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const activate = locator => test.info().project.use.hasTouch ? locator.tap() : locator.click();
    await start(page, 'local');
    // A black pawn walks down the e-file to e3, blocking the white pawn on e2.
    for (const [from, to] of [['d2', 'd4'], ['e7', 'e5'], ['d4', 'd5'], ['e5', 'e4'], ['d5', 'd6'], ['e4', 'e3']]) {
        await activate(page.locator(`[data-square=${from}]`));
        await activate(page.locator(`[data-square=${to}]`));
    }
    await expect(page.locator('#moves button')).toHaveCount(6);
    await expect(page.locator('#board piece.pawn.black').evaluateAll(pieces => pieces.some(p => p.cgKey === 'e3'))).resolves.toBe(true);
    await activate(page.locator('[data-square=e2]'));
    await expect(page.locator('#status')).toContainText(/no legal moves/i);
    await expect(page.locator('[data-square=e4]')).not.toHaveClass(/legal/);
    await activate(page.locator('[data-square=e4]'));
    await expect(page.locator('#moves button')).toHaveCount(6);
    await expect(page.locator('#board piece.pawn.white').evaluateAll(pieces => pieces.some(p => p.cgKey === 'e2'))).resolves.toBe(true);
    await expect(page.locator('#board piece.pawn.white').evaluateAll(pieces => pieces.some(p => p.cgKey === 'e4'))).resolves.toBe(false);
});

test('a pinned rook cannot move sideways and expose the king to check', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // The page saves its in-memory game when it is unloaded, so the fixture is
    // seeded before each document's scripts run rather than written from the page.
    await page.addInitScript(() => {
        const seed = sessionStorage.getItem('pinned-rook-seed');
        if (seed) { localStorage.setItem('arcade_chess_save_v1', seed); }
    });
    const load = async (id, moves) => {
        await page.goto('/play/chess.html');
        await page.evaluate(([id, moves]) => sessionStorage.setItem('pinned-rook-seed', JSON.stringify({
            version: 1, id, mode: 'local', side: 'w', level: 'casual',
            start: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
            moves, flipped: false, hints: 0, undos: 0, result: null, updated: 1
        })), [id, moves]);
        await page.goto('/play/chess.html');
        await page.locator('#continue').click();
        await expect(page.locator('#moves button')).toHaveCount(moves.length);
    };
    const rooks = () => page.locator('cg-board piece.white.rook').evaluateAll(pieces => pieces.map(piece => piece.cgKey).sort());
    const drag = async (from, to) => {
        const a = await page.locator(`[data-square=${from}]`).boundingBox(), b = await page.locator(`[data-square=${to}]`).boundingBox();
        await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
        await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
        await page.mouse.up();
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    };
    const destination = page.locator('[data-square=e2]');

    // Control: with Black's bishop still on f8 nothing pins the rook, so the same
    // sideways move onto the same empty square is accepted. Only the pin differs.
    await load('free-rook-control', ['a2a4', 'e7e5', 'a1a3', 'b8c6', 'd2d4', 'g8f6', 'a3d3', 'h7h6', 'd3d2', 'a7a6', 'e2e3', 'a6a5']);
    expect(await rooks()).toEqual(['d2', 'h1']);
    await expect(destination).toHaveAccessibleName('e2, empty');
    await drag('d2', 'e2');
    await expect(page.locator('#moves button')).toHaveCount(13);
    expect(await rooks()).toEqual(['e2', 'h1']);

    // Pinned: White's rook on d2 stands between the bishop on b4 and the king on e1.
    await load('pinned-rook-proof', ['a2a4', 'e7e5', 'a1a3', 'b8c6', 'd2d4', 'g8f6', 'a3d3', 'f8b4', 'd3d2', 'a7a6', 'e2e3', 'a6a5']);
    const saved = await page.evaluate(() => localStorage.getItem('arcade_chess_save_v1'));
    expect(await rooks()).toEqual(['d2', 'h1']);
    await expect(destination).toHaveAccessibleName('e2, empty');
    // Tapping the rook marks no destination at all: every square it reaches
    // leaves the b4–e1 diagonal, and e2 is never offered.
    await page.locator('[data-square=d2]').click();
    await expect(page.locator('#status')).toContainText(/no legal moves/i);
    await expect(destination).not.toHaveClass(/legal/);
    await destination.click();
    await expect(page.locator('#moves button')).toHaveCount(12);
    expect(await rooks()).toEqual(['d2', 'h1']);
    // Dragging the same rook to the same square is refused as well.
    await page.locator('[data-square=d2]').click();
    await drag('d2', 'e2');
    await expect(page.locator('#moves button')).toHaveCount(12);
    expect(await rooks()).toEqual(['d2', 'h1']);
    expect(await page.evaluate(() => localStorage.getItem('arcade_chess_save_v1'))).toBe(saved);
    await expect(destination).toHaveAccessibleName('e2, empty');
    await expect(page.locator('[data-square=d2]')).toHaveAccessibleName('d2, White rook');
});

test('returning a moved rook to its corner permanently removes castling rights at 390x844', async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width: 390, height: 844 });
    await start(page, 'local');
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
        await expect(square(from)).toHaveAttribute('aria-pressed', 'false');
        await activate(square(from));
        await expect(square(from)).toHaveAttribute('aria-pressed', 'true');
        await expect(square(to)).not.toHaveClass(/\blegal\b/);
        await activate(square(to));
        await expect(page.locator('#status')).toContainText('That move is not legal.');
        await expect(moves).toHaveCount(plies);
        await expect(square(king)).toHaveAttribute('aria-label', new RegExp(`^${king}, White king`, 'i'));
        await expect(square(rook)).toHaveAttribute('aria-label', new RegExp(`^${rook}, White rook`, 'i'));
    };

    // Kingside: clear g1 and f1, then move the h1 rook away and back.
    for (const [from, to] of [['g2', 'g3'], ['a7', 'a6'], ['f1', 'g2'], ['a6', 'a5'],
        ['g1', 'f3'], ['a5', 'a4'], ['h2', 'h3'], ['b7', 'b6']]) { await play(from, to); }
    await expect(moves).toHaveCount(8);
    await expectCastleOffered('e1', 'g1');
    for (const [from, to] of [['h1', 'h2'], ['b6', 'b5'], ['h2', 'h1'], ['b5', 'b4']]) { await play(from, to); }
    await expect(moves).toHaveCount(12);
    await expectCastleRejected('e1', 'g1', 12, 'e1', 'h1');

    // Queenside: clear b1, c1 and d1, then move the a1 rook away and back.
    for (const [from, to] of [['a2', 'a3'], ['c7', 'c6'], ['d2', 'd3'], ['c6', 'c5'],
        ['c1', 'f4'], ['h7', 'h6'], ['b1', 'c3'], ['h6', 'h5'], ['d1', 'd2'], ['g7', 'g6']]) { await play(from, to); }
    await expect(moves).toHaveCount(22);
    await expectCastleOffered('e1', 'c1');
    for (const [from, to] of [['a1', 'a2'], ['g6', 'g5'], ['a2', 'a1'], ['f7', 'f6']]) { await play(from, to); }
    await expect(moves).toHaveCount(26);
    await expectCastleRejected('e1', 'c1', 26, 'e1', 'a1');

    // The revoked rights survive saving and continuing the same game.
    await page.reload();
    await page.locator('#continue').click();
    await expect(moves).toHaveCount(26);
    await expectCastleRejected('e1', 'c1', 26, 'e1', 'a1');
    // A rejected move leaves the king selected. Clear it before the next attempt.
    await activate(square('e1'));
    await expectCastleRejected('e1', 'g1', 26, 'e1', 'h1');
    await page.screenshot({ path: test.info().outputPath('chess-rook-return-390x844.png') });
});

async function friendlyCaptureAttempt(page, touch) {
    await page.setViewportSize({ width: 390, height: 844 });
    await start(page, 'local');
    const square = name => page.locator(`[data-square=${name}]`);
    const activate = locator => touch ? locator.tap() : locator.click();
    const board = () => page.locator('#board').evaluate(host => [...host.querySelectorAll('piece')]
        .filter(piece => piece.cgKey).map(piece => `${piece.className}@${piece.cgKey}`).sort());
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('arcade_chess_save_v1')));
    await expect(page.locator('#board cg-board piece')).toHaveCount(32);
    const initialPieces = await board();
    const initialSave = await saved();
    expect(initialPieces).toHaveLength(32);
    expect(initialSave).toMatchObject({ mode: 'local', moves: [] });
    const expectUnchanged = async () => {
        await expect(page.locator('#moves button')).toHaveCount(0);
        await expect(page.locator('#turn')).toHaveText('White to move');
        expect(await board()).toEqual(initialPieces);
        expect(await saved()).toEqual(initialSave);
    };

    // Clicking or tapping a friendly target selects it instead of capturing it.
    await activate(square('d1'));
    await expect(square('d1')).toHaveAttribute('aria-pressed', 'true');
    for (const target of ['e1', 'd2']) {
        await expect(square(target)).not.toHaveClass(/\blegal\b/);
        await activate(square(target));
        await expect(square(target)).toHaveAttribute('aria-pressed', 'true');
        await expectUnchanged();
    }

    if (!touch) {
        // Keep the pawn drop and also try a knight move blocked only by a friendly pawn.
        for (const [source, target] of [['e2', 'd2'], ['g1', 'e2']]) {
            const from = await square(source).boundingBox();
            const to = await square(target).boundingBox();
            await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
            await page.mouse.down();
            await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
            await expect(square(source)).toHaveAttribute('aria-pressed', 'true');
            await expect(page.locator('#board piece.dragging')).toHaveCount(1);
            await page.mouse.up();
            await expect(page.locator('#status')).toContainText('Move cancelled.');
            await expect(page.locator('#board piece.dragging')).toHaveCount(0);
            await expectUnchanged();
        }
    }

    // Keyboard path: knight b1 onto its own pawn d2.
    await square('b1').press('Enter');
    await expect(square('b1')).toHaveAttribute('aria-pressed', 'true');
    await expect(square('d2')).not.toHaveClass(/\blegal\b/);
    await square('d2').press('Enter');
    await expect(square('d2')).toHaveAttribute('aria-pressed', 'true');
    await expectUnchanged();

    // The board still accepts a legal move afterwards.
    await activate(square('e2'));
    await activate(square('e4'));
    await expect(page.locator('#moves button')).toHaveCount(1);
    await expect(page.locator('#moves button')).toHaveText('e4');
    await expect(page.locator('#turn')).toHaveText('Black to move');
}

test('a friendly capture attempt at phone size leaves the board and turn unchanged', async ({ page }) => {
    await friendlyCaptureAttempt(page, false);
});

test.describe('touch input', () => {
    test.use({ hasTouch: true, isMobile: true });
    test('a tapped friendly capture at phone size leaves the board and turn unchanged', async ({ page }) => {
        await friendlyCaptureAttempt(page, true);
    });
});

async function doubleCheckEscape(page, touch) {
    await page.setViewportSize({ width: 390, height: 844 });
    const save = {
        version: 1, id: 'double-check-proof-1230', mode: 'local', side: 'w', level: 'casual',
        start: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        moves: ['d2d4', 'e7e5', 'e2e3', 'g8f6', 'f1e2', 'f6e4', 'a2a3', 'e4d2', 'a3a4', 'f8b4', 'h2h3', 'd2f3'],
        flipped: false, hints: 0, undos: 0, result: null, updated: 1767100000000
    };
    const saved = JSON.stringify(save);
    await page.addInitScript(value => localStorage.setItem('arcade_chess_save_v1', value), saved);
    await page.goto('/play/chess.html');
    await page.locator('#continue').click();
    const moves = page.locator('#moves button');
    const square = name => page.locator(`[data-square=${name}]`);
    const legal = page.locator('[data-square].legal');
    const stored = () => page.evaluate(() => localStorage.getItem('arcade_chess_save_v1'));
    await expect(moves).toHaveCount(12);
    const before = await stored();
    expect(JSON.parse(before).moves).toEqual(save.moves);
    await expect(square('e1')).toHaveAttribute('aria-label', /White king, in check/);
    await expect(square('b4')).toHaveAttribute('aria-label', /Black bishop/);
    await expect(square('f3')).toHaveAttribute('aria-label', /Black knight/);
    await expect(page.locator('#turn')).toHaveText('White to move · CHECK');
    const activate = locator => touch ? locator.tap() : locator.click();
    const expectRejected = async to => {
        await expect(square(to)).not.toHaveClass(/\blegal\b/);
        await activate(square(to));
        // Wait for the board to handle the input before checking unchanged state.
        await expect(page.locator('#status')).toContainText('That move is not legal');
        await expect(page.locator('#turn')).toHaveText('White to move · CHECK');
        await expect(moves).toHaveCount(12);
        expect(await stored()).toBe(before);
    };
    // c2-c3 blocks the bishop on b4 but leaves the knight check.
    await activate(square('c2'));
    await expect(square('c2')).toHaveClass(/selected/);
    await expectRejected('c3');
    await expect(square('c2')).toHaveAttribute('aria-label', /White pawn/);
    await expect(square('c3')).toHaveAttribute('aria-label', /empty/);
    // Taking the knight on f3 still leaves the bishop check.
    for (const from of ['g2', 'e2', 'g1']) {
        await activate(square(from));
        await expect(square(from)).toHaveClass(/selected/);
        await expectRejected('f3');
        await expect(square('f3')).toHaveAttribute('aria-label', /Black knight/);
    }
    // No other White piece has a legal destination while both checks stand.
    for (const from of ['a1', 'b1', 'c1', 'd1', 'e2', 'g1', 'h1', 'a4', 'b2', 'c2', 'd4', 'e3', 'f2', 'g2', 'h3']) {
        await activate(square(from));
        await expect(square(from)).toHaveClass(/selected/);
        await expect(legal).toHaveCount(0);
    }
    // Only the king may move; e1-f1 is the single legal escape. d2 is empty but
    // still attacked by both checkers, and d1, e2 and f2 hold White's own pieces.
    await activate(square('e1'));
    await expect(legal).toHaveCount(1);
    await expect(square('f1')).toHaveClass(/legal/);
    await expect(square('f1')).toHaveAttribute('aria-label', /legal move/);
    for (const to of ['d1', 'e2', 'f2']) {
        await expect(square(to)).not.toHaveClass(/legal/);
    }
    await expect(square('d2')).toHaveAttribute('aria-label', /empty/);
    await expectRejected('d2');
    await expect(square('e1')).toHaveAttribute('aria-label', /White king, in check/);
    await activate(square('f1'));
    await expect(moves).toHaveCount(13);
    await expect(moves.last()).toHaveText('Kf1');
    await expect(square('f1')).toHaveAttribute('aria-label', /White king/);
    await expect(square('e1')).toHaveAttribute('aria-label', /empty/);
    // The escape is safe: the check is over and the turn passes to Black.
    await expect(square('f1')).not.toHaveAttribute('aria-label', /in check/);
    await expect(page.locator('#turn')).toHaveText('Black to move');
    await expect.poll(() => page.locator('cg-board piece.king.white').evaluateAll(pieces =>
        pieces.some(piece => piece.cgKey === 'f1'))).toBe(true);
    expect(JSON.parse(await stored()).moves).toEqual([...save.moves, 'e1f1']);
}

test('double check allows only the legal king escape at 390x844', async ({ page }) => {
    await doubleCheckEscape(page, false);
});

test.describe('double check with touch input', () => {
    test.use({ hasTouch: true, isMobile: true });
    test('only the safe king escape can be tapped at 390x844', async ({ page }) => {
        await doubleCheckEscape(page, true);
    });
});
