// @vitest-environment node
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';

const html = readFileSync(new URL('../../play/turdtris.html', import.meta.url), 'utf8');

// The browser proof lives in tests/e2e/turdtris-side-collision.spec.js. This
// check runs the page's own movement code without a browser, so the invariant
// is still proven when a browser run leaves no readable log.
function pageFunction(name) {
    const start = html.indexOf(`function ${name}(`);
    if (start === -1) throw new Error(`play/turdtris.html no longer defines ${name}().`);
    let depth = 0;
    for (let index = html.indexOf('{', start); index < html.length; index++) {
        if (html[index] === '{') depth++;
        else if (html[index] === '}' && --depth === 0) return html.slice(start, index + 1);
    }
    throw new Error(`Could not read ${name}() from play/turdtris.html.`);
}

const source = [
    pageFunction('isValidMove'),
    pageFunction('syncChallengeClock'),
    pageFunction('movePiece'),
    '({ isValidMove, movePiece })'
].join('\n');

function loadGame({ playfield, tetromino }) {
    const scope = {
        playfield,
        rows: playfield.length,
        cols: playfield[0].length,
        tetromino,
        runMode: 'classic',
        performance,
        gameOver: false,
        paused: false,
        playSfx() {},
        resetLockDelayOnAction() {}
    };
    return Object.assign(scope, runInNewContext(source, scope));
}

function emptyBoard() {
    return Array.from({ length: 22 }, () => new Array(10).fill(0));
}

function activeCells(tetromino) {
    const cells = [];
    tetromino.matrix.forEach((line, row) => line.forEach((filled, col) => {
        if (filled) cells.push(`${tetromino.row + row},${tetromino.col + col}`);
    }));
    return cells;
}

it('refuses a sideways move into a settled block and keeps both pieces intact', () => {
    const playfield = emptyBoard();
    const settled = [[10, 5], [10, 6], [11, 5], [11, 6]];
    for (const [row, col] of settled) playfield[row][col] = 'I';
    // O piece fills cols 3-4; the settled block fills cols 5-6 beside it.
    const tetromino = { name: 'O', matrix: [[1, 1], [1, 1]], row: 10, col: 3 };
    const game = loadGame({ playfield, tetromino });
    const before = { board: playfield.map((row) => row.slice()), active: activeCells(tetromino) };

    // Open space on the left proves the move itself works.
    game.movePiece(-1);
    expect(tetromino.col).toBe(2);
    game.movePiece(1);
    expect(tetromino.col).toBe(3);

    game.movePiece(1);
    expect(tetromino.col).toBe(3);
    expect(tetromino.row).toBe(10);
    expect(activeCells(tetromino)).toEqual(before.active);
    expect(playfield).toEqual(before.board);
    for (const [row, col] of settled) expect(playfield[row][col]).toBe('I');
});

it('refuses a sideways move when only one cell of the piece would overlap', () => {
    const playfield = emptyBoard();
    playfield[11][5] = 'T';
    const tetromino = { name: 'O', matrix: [[1, 1], [1, 1]], row: 10, col: 3 };
    const game = loadGame({ playfield, tetromino });

    game.movePiece(1);
    expect(tetromino.col).toBe(3);
    expect(activeCells(tetromino).some((cell) => cell === '11,5')).toBe(false);
    expect(playfield[11][5]).toBe('T');
});
