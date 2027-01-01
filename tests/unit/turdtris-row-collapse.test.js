// @vitest-environment node

// Deterministic, browser-free proof of the separated-row clear. The e2e spec
// (tests/e2e/turdtris-row-collapse.spec.js) needs Chromium and a CI log; this
// runs the same collapse in plain Node, so the result can be checked locally
// even when a CI run is cancelled and leaves no readable log.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TurdtrisEngine } from '../../play/games/turdtris-engine.js';

const ROWS = 22; // 20 visible + 2 hidden
const COLS = 10;

function separatedRows() {
    const board = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
    // Bottom row and the row two above it are full once the I piece lands.
    for (let col = 0; col < COLS - 1; col++) {
        board[ROWS - 1][col] = 'Z';
        board[ROWS - 3][col] = 'T';
    }
    // The rows between and above them carry one marker cell each.
    board[ROWS - 2][0] = 'S';
    board[ROWS - 4][0] = 'J';
    // A vertical I in the last column fills both gaps without filling the row
    // between, so exactly the two separated rows clear.
    for (let row = ROWS - 4; row < ROWS; row++) board[row][COLS - 1] = 'I';
    return board;
}

function expectedBoard() {
    const board = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
    // The J row sat above both cleared rows, so it drops two. The S row sat
    // between them, so it drops one. The piece's own cells ride along.
    board[ROWS - 2][0] = 'J';
    board[ROWS - 2][COLS - 1] = 'I';
    board[ROWS - 1][0] = 'S';
    board[ROWS - 1][COLS - 1] = 'I';
    return board;
}

// The page keeps its collapse loop inline in lockPiece(). Run that exact source
// so the check follows the shipped page, not a copy of it.
const page = readFileSync(fileURLToPath(new URL('../../play/turdtris.html', import.meta.url)), 'utf8');
const loop = page.match(/let linesClearedThisTurn = 0;\n(  for \(let row = rows - 1; row >= 0; row--\) \{[\s\S]*?\n  \}\n)/);

describe('clearing two separated rows', () => {
    it('keeps every remaining cell in order on the Turdtris page', () => {
        expect(loop, 'collapse loop in lockPiece() not found in play/turdtris.html').not.toBeNull();
        const collapse = new Function(
            'playfield',
            'rows',
            'cols',
            `let linesClearedThisTurn = 0;\n${loop[1]}\nreturn linesClearedThisTurn;`
        );
        const board = separatedRows();
        expect(collapse(board, ROWS, COLS)).toBe(2);
        expect(board).toEqual(expectedBoard());
    });

    it('keeps every remaining cell in order in the shipped engine', () => {
        const engine = new TurdtrisEngine(COLS, ROWS);
        engine.grid = separatedRows();
        expect(engine.clearLines()).toBe(2);
        expect(engine.lines).toBe(2);
        expect(engine.grid).toEqual(expectedBoard());
    });
});
