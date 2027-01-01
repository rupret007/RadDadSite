import { expect, it } from 'vitest';
import { Chess } from '../../play/games/chess-core.js';

// A knight on a board edge must reach only real squares. A board that wraps
// would offer extra destinations on the opposite edge, so each list below is
// the complete set of destinations, not just the ones that should be present.
const positions = [
    ['a1', 'w', '7k/8/8/8/8/8/8/N6K w - - 0 1', ['b3', 'c2']],
    ['h1', 'w', '7k/8/8/8/8/8/8/K6N w - - 0 1', ['f2', 'g3']],
    ['a8', 'w', 'N6k/8/8/8/8/8/8/K7 w - - 0 1', ['b6', 'c7']],
    ['h8', 'w', 'k6N/8/8/8/8/8/8/K7 w - - 0 1', ['f7', 'g6']],
    ['a1', 'b', '7K/8/8/8/8/8/8/n6k b - - 0 1', ['b3', 'c2']],
    ['h1', 'b', '7K/8/8/8/8/8/8/k6n b - - 0 1', ['f2', 'g3']],
    ['a8', 'b', 'n6K/8/8/8/8/8/8/k7 b - - 0 1', ['b6', 'c7']],
    ['h8', 'b', 'K6n/8/8/8/8/8/8/k7 b - - 0 1', ['f7', 'g6']],
    ['a4', 'w', '7k/8/8/8/N7/8/8/K7 w - - 0 1', ['b2', 'b6', 'c3', 'c5']],
    ['h5', 'b', 'K7/8/8/7n/8/8/8/7k b - - 0 1', ['f4', 'f6', 'g3', 'g7']]
];

it.each(positions)('a %s knight (%s) reaches only its real squares', (square, side, fen, expected) => {
    const chess = new Chess(fen);
    expect(chess.turn()).toBe(side);
    expect(chess.get(square)).toEqual({ type: 'n', color: side });
    const destinations = chess.moves({ square, verbose: true }).map(move => move.to).sort();
    expect(destinations).toEqual([...expected].sort());
    // Every destination is a real square on the 8x8 board, on the knight's own side of the edge.
    for (const to of destinations) expect(to).toMatch(/^[a-h][1-8]$/);
    // Playing the move lands on the destination and nowhere else.
    const move = chess.move({ from: square, to: expected[0] });
    expect(move.to).toBe(expected[0]);
    expect(chess.get(square)).toBeUndefined();
    expect(chess.get(expected[0])).toEqual({ type: 'n', color: side });
});
