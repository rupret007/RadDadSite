import { expect, it } from 'vitest';
import { createGame, playMove } from '../../play/games/chess-core.js';

// A pawn captures only on a forward diagonal occupied by an enemy piece. An
// occupied square straight ahead blocks it. Both colours are checked so a
// one-sided regression cannot pass. The chess page offers and accepts moves
// from the same `chess.moves()` list this test reads.
const cases = [
    {
        title: 'a white pawn captures the occupied diagonal and is blocked straight ahead',
        opening: ['e2e4', 'e7e5', 'a2a3', 'd7d5'],
        from: 'e4', blocked: 'e5', capture: 'd5',
        san: 'exd5'
    },
    {
        title: 'a black pawn captures the occupied diagonal and is blocked straight ahead',
        opening: ['e2e4', 'e7e5', 'd2d4', 'd7d5', 'h2h3'],
        from: 'e5', blocked: 'e4', capture: 'd4',
        san: 'exd4'
    }
];

it.each(cases)('$title', ({ opening, from, blocked, capture, san }) => {
    const game = createGame({ mode: 'local' });
    for (const move of opening) playMove(game, move);
    const piece = square => game.chess.get(square);

    // Only the occupied diagonal is offered for this pawn.
    const offered = game.chess.moves({ verbose: true }).filter(move => move.from === from);
    expect(offered.map(move => `${move.from}${move.to}`)).toEqual([`${from}${capture}`]);
    expect(offered[0].san).toBe(san);
    expect(offered[0].captured).toBe('p');
    expect(piece(from).color).toBe(game.chess.turn());
    expect(piece(blocked)).toEqual({ type: 'p', color: piece(from).color === 'w' ? 'b' : 'w' });
    expect(piece(capture)).toEqual({ type: 'p', color: piece(from).color === 'w' ? 'b' : 'w' });

    // The occupied square straight ahead is refused and changes nothing.
    const before = game.chess.fen();
    expect(() => playMove(game, `${from}${blocked}`)).toThrow();
    expect(game.chess.fen()).toBe(before);
    expect(game.chess.history()).toHaveLength(opening.length);
    expect(piece(from).type).toBe('p');
    expect(piece(blocked).color).not.toBe(piece(from).color);

    // The occupied diagonal is a capture: the enemy pawn leaves the board.
    const played = playMove(game, `${from}${capture}`);
    expect(played.san).toBe(san);
    expect(played.captured).toBe('p');
    expect(piece(from)).toBeUndefined();
    expect(piece(capture)).toEqual({ type: 'p', color: played.color });
    expect(piece(blocked).type).toBe('p');
    expect(game.chess.history()).toHaveLength(opening.length + 1);
});
