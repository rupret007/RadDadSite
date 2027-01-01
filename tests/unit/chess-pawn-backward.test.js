import { expect, it } from 'vitest';
import { Chess } from '../../play/games/chess-core.js';

// The board UI only accepts destinations that the page's own chess engine
// offers, so the engine must never offer or play a pawn move toward its own
// side of the board. These checks need no browser.
const unchanged = (chess, fen, turn) => {
    expect(chess.fen()).toBe(fen);
    expect(chess.turn()).toBe(turn);
};

it('a white pawn on e4 has no backward destination and cannot be played backward', () => {
    const chess = new Chess();
    chess.move({ from: 'e2', to: 'e4' });
    chess.move({ from: 'e7', to: 'e5' });
    const fen = chess.fen();

    // The complete destination list for the moved pawn. The black pawn on e5
    // blocks the square straight ahead, and nothing behind is offered.
    expect(chess.moves({ square: 'e4', verbose: true }).map(move => move.to)).toEqual([]);
    expect(chess.moves({ verbose: true }).some(move => move.from === 'e4' && move.to === 'e3')).toBe(false);

    for (const to of ['e3', 'd3', 'f3']) {
        expect(() => chess.move({ from: 'e4', to })).toThrow();
        unchanged(chess, fen, 'w');
    }
    expect(chess.get('e4')).toEqual({ type: 'p', color: 'w' });
    expect(chess.get('e3')).toBeUndefined();
    expect(chess.history()).toEqual(['e4', 'e5']);
});

it('a black pawn on e5 has no backward destination and cannot be played backward', () => {
    const chess = new Chess();
    for (const [from, to] of [['e2', 'e4'], ['e7', 'e5'], ['a2', 'a3']]) chess.move({ from, to });
    const fen = chess.fen();

    // The white pawn on e4 blocks the square straight ahead for Black.
    expect(chess.moves({ square: 'e5', verbose: true }).map(move => move.to)).toEqual([]);
    expect(chess.moves({ verbose: true }).some(move => move.from === 'e5' && move.to === 'e6')).toBe(false);

    for (const to of ['e6', 'd6', 'f6']) {
        expect(() => chess.move({ from: 'e5', to })).toThrow();
        unchanged(chess, fen, 'b');
    }
    expect(chess.get('e5')).toEqual({ type: 'p', color: 'b' });
    expect(chess.get('e6')).toBeUndefined();
    expect(chess.history()).toEqual(['e4', 'e5', 'a3']);
});

it('a pawn cannot capture backward onto an enemy piece behind it', () => {
    // White pawn on e4 with an empty square ahead and black pawns on d3 and f3.
    const chess = new Chess('4k3/8/8/8/4P3/3p1p2/8/4K3 w - - 0 1');
    const fen = chess.fen();

    expect(chess.moves({ square: 'e4', verbose: true }).map(move => move.to)).toEqual(['e5']);
    for (const to of ['d3', 'f3']) {
        expect(() => chess.move({ from: 'e4', to })).toThrow();
        unchanged(chess, fen, 'w');
    }
    expect(chess.get('d3')).toEqual({ type: 'p', color: 'b' });
    expect(chess.get('f3')).toEqual({ type: 'p', color: 'b' });
});
