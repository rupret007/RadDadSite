import { describe, expect, it } from 'vitest';
import { createGame, playMove, restore, snapshot } from '../../play/games/chess-core.js';

// A king that leaves its home square and comes back keeps neither castling right,
// for either colour, and the revoked rights survive the saved-game restore path.
const play = (game, moves) => {
    for (const move of moves) { expect(playMove(game, move), move).toBeTruthy(); }
};
const castles = (game, from) => game.chess.moves({ verbose: true }).map(move => move.lan)
    .filter(lan => lan.startsWith(from) && ['g', 'c'].includes(lan[2]) && lan[3] === from[1]);
const expectBothCastlesOffered = (game, from) => expect(castles(game, from).sort()).toEqual([`${from}c${from[1]}`, `${from}g${from[1]}`]);
const expectBothCastlesRejected = (game, color, home) => {
    const kingSide = `${home}g${home[1]}`, queenSide = `${home}c${home[1]}`;
    const plies = game.chess.history().length;
    expect(game.chess.getCastlingRights(color)).toEqual({ k: false, q: false });
    expect(castles(game, home)).toEqual([]);
    for (const castle of [kingSide, queenSide]) {
        expect(() => playMove(game, castle)).toThrow(/Invalid move/);
        expect(game.chess.history()).toHaveLength(plies);
    }
    expect(game.chess.get(home)).toMatchObject({ type: 'k', color });
    expect(game.chess.get(`a${home[1]}`)).toMatchObject({ type: 'r', color });
    expect(game.chess.get(`h${home[1]}`)).toMatchObject({ type: 'r', color });
    expect(game.chess.fen().split(' ')[2]).not.toMatch(color === 'w' ? /[KQ]/ : /[kq]/);
};
const sides = [
    {
        color: 'w', home: 'e1', name: 'White',
        clear: ['g2g3', 'a7a6', 'f1g2', 'a6a5', 'g1f3', 'a5a4', 'd2d3', 'b7b6', 'c1f4', 'b6b5', 'b1c3', 'b5b4', 'd1d2', 'c7c6'],
        away: ['e1f1', 'c6c5', 'f1e1', 'd7d6']
    },
    {
        color: 'b', home: 'e8', name: 'Black',
        clear: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'd2d3', 'g8f6', 'b1c3', 'd7d6', 'c1e3', 'c8e6', 'd1d2', 'd8d7', 'h2h3'],
        away: ['e8f8', 'h3h4', 'f8e8', 'h4h5']
    }
];

describe.each(sides)('a returned $name king', ({ color, home, clear, away }) => {
    const expectRevoked = game => expectBothCastlesRejected(game, color, home);

    it('is offered both castles first, then loses both when it moves away and back', () => {
        const game = createGame({ mode: 'local' });
        play(game, clear);
        expectBothCastlesOffered(game, home);
        play(game, away);
        expect(game.chess.turn()).toBe(color);
        expectRevoked(game);
    });

    it('keeps both castles rejected after the saved game is restored', () => {
        const game = createGame({ mode: 'local' });
        play(game, [...clear, ...away]);
        const restored = restore(JSON.stringify(snapshot(game)));
        expect(restored).not.toBeNull();
        expect(restored.chess.fen()).toBe(game.chess.fen());
        expectRevoked(restored);
    });
});
