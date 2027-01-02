import { expect, it } from 'vitest';
import { Chess, DEFAULT_POSITION, restore, snapshot } from '../../play/games/chess-core.js';

// 1. e4 d5 2. exd5 Nh6 3. d4 e5 4. Nf3 exd4 5. Qxd4 Bd6 6. Ke2 O-O 7. Ke3 a6 8. Ke4 Rfe8+
// White's king on e4 is checked by the Black rook on e8 down the open e-file.
const moves = ['e2e4', 'd7d5', 'e4d5', 'g8h6', 'd2d4', 'e7e5', 'g1f3', 'e5d4', 'd1d4',
    'f8d6', 'e1e2', 'e8g8', 'e2e3', 'a7a6', 'e3e4', 'f8e8'];
const saved = JSON.stringify({
    version: 1, id: 'king-vacated-line-proof', mode: 'local', side: 'w', level: 'casual',
    start: DEFAULT_POSITION, moves, flipped: false, hints: 0, undos: 0, result: null, updated: 1
});
const kingMoves = chess => chess.moves({ piece: 'k', verbose: true }).map(move => move.to);

it('a checked king cannot step to either square still on the rook line it just left', () => {
    const game = restore(saved);
    expect(game).not.toBeNull();
    expect(game.chess.fen()).toBe('rnbqr1k1/1pp2ppp/p2b3n/3P4/3QK3/5N2/PPP2PPP/RNB2B1R w - - 2 9');
    expect(game.chess.inCheck()).toBe(true);
    expect(game.chess.isAttacked('e3', 'b')).toBe(false);
    // e3 is behind the king and e5 is toward the rook; both stay on the e-file.
    // d5 holds White's own pawn, d4 and f3 its own pieces, and f4 and f5 are covered.
    expect(kingMoves(game.chess)).toEqual(['d3']);
    expect(kingMoves(game.chess)).not.toContain('e3');
    expect(kingMoves(game.chess)).not.toContain('e5');

    const before = snapshot(game);
    expect(() => game.chess.move({ from: 'e4', to: 'e3' })).toThrow();
    expect(snapshot(game)).toEqual(before);
    expect(game.chess.fen()).toBe('rnbqr1k1/1pp2ppp/p2b3n/3P4/3QK3/5N2/PPP2PPP/RNB2B1R w - - 2 9');
});

it('the same rule holds for Black when a White rook checks down the open file', () => {
    const chess = new Chess('4k3/8/8/8/8/8/8/4RK2 b - - 0 1');
    expect(chess.inCheck()).toBe(true);
    expect(kingMoves(chess)).toEqual(expect.arrayContaining(['d7', 'f7', 'd8', 'f8']));
    expect(kingMoves(chess)).not.toContain('e7');
    expect(() => chess.move({ from: 'e8', to: 'e7' })).toThrow();
    expect(chess.fen()).toBe('4k3/8/8/8/8/8/8/4RK2 b - - 0 1');
});

it('Black cannot retreat from e5 to e6 when moving would expose e6 to the rook on e1', () => {
    // Mirror the saved position so d6 is the only safe king move.
    const position = 'rnb2b1r/ppp2ppp/5n2/3qk3/3p4/P2B3N/1PP2PPP/RNBQR1K1 b - - 2 9';
    const chess = new Chess(position);
    expect(chess.inCheck()).toBe(true);
    expect(chess.isAttacked('e6', 'w')).toBe(false);
    expect(kingMoves(chess)).toEqual(['d6']);
    expect(() => chess.move({ from: 'e5', to: 'e6' })).toThrow();
    expect(chess.fen()).toBe(position);
    expect(chess.move({ from: 'e5', to: 'd6' }).san).toBe('Kd6');
});
