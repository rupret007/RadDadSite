// @vitest-environment node
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { afterAll, expect, it } from 'vitest';

// The browser proof for this guard lives in tests/e2e/turdtris-incomplete-row.spec.js.
// This runs the page's own lockPiece with no browser, so the invariant is also
// checked on every `npm run test:unit`.
const html = readFileSync(new URL('../../play/turdtris.html', import.meta.url), 'utf8');
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map((match) => match[1])
    .find((text) => text.includes('function lockPiece'));
if (!script) throw new Error('play/turdtris.html has no inline script that defines lockPiece.');

const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://127.0.0.1/play/turdtris.html' });
const { window } = dom;
afterAll(() => window.close());

// The page only needs these to finish loading; nothing here is drawn or animated.
window.HTMLCanvasElement.prototype.getContext = () => null;
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
window.requestAnimationFrame = () => 1;
window.cancelAnimationFrame = () => {};

function lockOnSeededBoard(filledColumns) {
    const probe = `
    ;(() => {
        const ROWS = rows, COLS = cols;
        cancelAnimationFrame(rAF);
        paused = false;
        gameOver = false;
        for (let row = 0; row < ROWS; row++) playfield[row].fill(0);
        for (let col = 0; col < ${filledColumns}; col++) playfield[ROWS - 1][col] = 'Z';
        playfield[ROWS - 3][0] = 'T';
        const before = { lines: linesCleared, row: playfield[ROWS - 1].slice() };
        // An O piece far above the bottom row; it touches no full row.
        tetromino = { name: 'O', matrix: [[1, 1], [1, 1]], row: ROWS - 8, col: 2, rotation: 0 };
        lockPiece();
        return {
            before,
            lines: linesCleared,
            board: playfield.map((row) => row.slice())
        };
    })()`;
    return window.eval(script + probe);
}

it('keeps a row with one empty cell and the line count when an unrelated piece locks', () => {
    const result = lockOnSeededBoard(9);
    const { board, before } = result;
    const rows = board.length;
    const cols = board[0].length;

    // The incomplete row still has its one empty cell and did not clear.
    expect(before.row.filter(Boolean)).toHaveLength(cols - 1);
    expect(board[rows - 1]).toEqual(before.row);
    expect(board[rows - 1][cols - 1]).toBe(0);
    // The lock really happened: the O piece is on the board where it was placed.
    expect(board[rows - 8][2]).toBe('O');
    expect(board[rows - 8][3]).toBe('O');
    expect(board[rows - 7][2]).toBe('O');
    expect(board[rows - 7][3]).toBe('O');
    // Nothing above it collapsed, and no line was counted.
    expect(board[rows - 3][0]).toBe('T');
    expect(result.lines).toBe(before.lines);
});

it('still clears a row that has no empty cell on the same lock', () => {
    const result = lockOnSeededBoard(10);
    const { board, before } = result;
    const rows = board.length;
    const cols = board[0].length;

    // The full row cleared, the marker above it dropped one row, and one line counted.
    expect(before.row.filter(Boolean)).toHaveLength(cols);
    expect(board[rows - 1].every((cell) => !cell)).toBe(true);
    expect(board[rows - 2][0]).toBe('T');
    expect(result.lines).toBe(before.lines + 1);
});
