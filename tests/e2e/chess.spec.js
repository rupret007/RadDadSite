const { test, expect } = require('./fixtures');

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
                await page.addInitScript(moves => {
                    localStorage.setItem('arcade_chess_save_v1', JSON.stringify({
                        version: 1, id: 'queen-obstruction-proof', mode: 'local', side: 'w', level: 'casual',
                        start: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
                        moves, flipped: false, hints: 0, undos: 0, result: null, updated: 1
                    }));
                }, moves);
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
                else await move(page, queen, to);
                await expect(page.locator('#moves button')).toHaveCount(moves.length + 1);
                await expect(page.locator('#moves button').last()).toHaveText(notation);
                await expect.poll(queens).toEqual([to]);
            });
        }
    });
}
