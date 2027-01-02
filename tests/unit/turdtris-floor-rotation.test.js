// @vitest-environment node
// Browser-free proof of the floor-rotation invariant in play/turdtris.html.
// The Playwright spec tests/e2e/turdtris-floor-rotation-play.spec.js proves
// the same claim through real key presses; this check needs no browser, so
// the invariant can still be verified when a browser job does not run.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';

const source = readFileSync(new URL('../../play/turdtris.html', import.meta.url), 'utf8');

// Take the real declarations from the page instead of restating them, so a
// changed kick table or board size fails here instead of passing on a copy.
function block(name) {
    const start = source.search(new RegExp(`^(?:function ${name}\\(|const ${name} = \\{)`, 'm'));
    if (start < 0) throw new Error(`play/turdtris.html no longer defines ${name}`);
    const open = source.indexOf('{', start);
    let depth = 0;
    for (let i = open; i < source.length; i++) {
        if (source[i] === '{') depth++;
        else if (source[i] === '}' && --depth === 0) {
            return source.slice(start, source[i + 1] === ';' ? i + 2 : i + 1);
        }
    }
    throw new Error(`play/turdtris.html has an unclosed ${name} declaration`);
}

function number(name) {
    const match = source.match(new RegExp(`^const ${name} = (\\d+);`, 'm'));
    if (!match) throw new Error(`play/turdtris.html no longer defines ${name}`);
    return match[1];
}

const context = {
    tetromino: null,
    rotationBuffer: null,
    runMode: 'classic',
    performance,
    gameOver: false,
    paused: false
};

// `tetromino` lives on the context, so the page's own tryRotate reads the
// piece the test placed rather than a copy held outside the game.
const game = runInNewContext([
    `const rows = ${number('rows')};`,
    `const cols = ${number('cols')};`,
    'const playfield = [];',
    block('tetrominos'),
    block('srsJlstz'),
    block('copyMatrix'),
    block('rotateCW'),
    block('rotateCCW'),
    block('isValidMove'),
    block('getKickData'),
    block('syncChallengeClock'),
    block('tryRotate'),
    'var recentMoveWasRotate, lastKickUsed;',
    'function resetLockDelayOnAction() {}',
    'function playSfx() {}',
    '({ rows, cols, playfield, tetrominos, copyMatrix, rotateCW, isValidMove, tryRotate })'
].join('\n'), context);

for (let r = 0; r < game.rows; r++) game.playfield.push(new Array(game.cols).fill(null));

function occupiedCells(piece) {
    const cells = [];
    for (let r = 0; r < piece.matrix.length; r++) {
        for (let c = 0; c < piece.matrix[r].length; c++) {
            if (piece.matrix[r][c]) cells.push([piece.row + r, piece.col + c]);
        }
    }
    return cells;
}

it('keeps every L-piece cell inside the board when rotated on the floor', () => {
    for (const rotation of [0, 1, 2, 3]) {
        for (const direction of [1, -1]) {
            for (const col of [0, 4, 7]) {
                let matrix = game.copyMatrix(game.tetrominos.L);
                for (let i = 0; i < rotation; i++) matrix = game.rotateCW(matrix);
                const bottom = matrix.reduce((last, line, r) => line.some(Boolean) ? r : last, 0);
                context.tetromino = {
                    name: 'L',
                    matrix,
                    row: game.rows - 1 - bottom,
                    col,
                    rotation,
                    lastActionRotate: false,
                    lastKick: false
                };
                game.tryRotate(direction);

                const label = `L rotation ${rotation} at floor col ${col}, direction ${direction}`;
                const piece = context.tetromino;
                const cells = occupiedCells(piece);
                expect(cells.length, `${label}: occupied cells`).toBe(4);
                expect(piece.rotation, `${label}: rotation committed`).toBe((rotation + direction + 4) % 4);
                for (const [row, cellCol] of cells) {
                    expect(row, `${label}: cell (${row},${cellCol}) row`).toBeGreaterThanOrEqual(0);
                    expect(row, `${label}: cell (${row},${cellCol}) row`).toBeLessThan(game.rows);
                    expect(cellCol, `${label}: cell (${row},${cellCol}) col`).toBeGreaterThanOrEqual(0);
                    expect(cellCol, `${label}: cell (${row},${cellCol}) col`).toBeLessThan(game.cols);
                }
            }
        }
    }
});

it('rejects any cell below the floor, beside the walls, or in a filled cell', () => {
    expect(game.isValidMove([[1]], game.rows, 0)).toBe(false);
    expect(game.isValidMove([[1]], 0, -1)).toBe(false);
    expect(game.isValidMove([[1]], 0, game.cols)).toBe(false);
    expect(game.isValidMove([[1]], game.rows - 1, game.cols - 1)).toBe(true);
    game.playfield[game.rows - 1][game.cols - 1] = 'I';
    expect(game.isValidMove([[1]], game.rows - 1, game.cols - 1)).toBe(false);
});
