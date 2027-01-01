// @vitest-environment node
// A rook that leaves its corner loses that side's castling right for the rest of
// the game, even after it returns (FIDE Laws of Chess, Article 3.8.2.1). This
// drives the same module the chess page uses, including the saved-game restore
// path, so the rule is checked without a browser.
import { describe, expect, it } from 'vitest';
import { createGame, loadGame, playMove, saveGame } from '../../play/games/chess-core.js';

const memoryStorage = () => {
    const data = new Map();
    return { getItem: key => data.has(key) ? data.get(key) : null, setItem: (key, value) => { data.set(key, String(value)); } };
};
const castles = game => game.chess.moves({ verbose: true })
    .filter(move => move.san.startsWith('O-') && move.from === 'e1')
    .map(move => move.to);
const play = (game, moves) => { for (const move of moves) { playMove(game, move); } };

// Both flanks for White from the normal start, mirroring the 390x844 board proof.
const KINGSIDE_SETUP = ['g2g3', 'a7a6', 'f1g2', 'a6a5', 'g1f3', 'a5a4', 'h2h3', 'b7b6'];
const KINGSIDE_RETURN = ['h1h2', 'b6b5', 'h2h1', 'b5b4'];
const QUEENSIDE_SETUP = ['a2a3', 'c7c6', 'd2d3', 'c6c5', 'c1f4', 'h7h6', 'b1c3', 'h6h5', 'd1d2', 'g7g6'];
const QUEENSIDE_RETURN = ['a1a2', 'g6g5', 'a2a1', 'f7f6'];

describe('castling rights after a rook moves away and back', () => {
    it('offers castling before the rook moves, then keeps that side revoked once it returns', () => {
        const game = createGame({ mode: 'local' });
        play(game, KINGSIDE_SETUP);
        expect(castles(game)).toEqual(['g1']);
        play(game, KINGSIDE_RETURN);
        expect(game.chess.get('h1')).toEqual({ type: 'r', color: 'w' });
        expect(castles(game)).toEqual([]);

        play(game, QUEENSIDE_SETUP);
        expect(castles(game)).toEqual(['c1']);
        play(game, QUEENSIDE_RETURN);
        expect(game.chess.get('a1')).toEqual({ type: 'r', color: 'w' });
        expect(castles(game)).toEqual([]);
        expect(game.chess.getCastlingRights('w')).toEqual({ k: false, q: false });
        expect(game.chess.fen().split(' ')[2]).toBe('kq');
    });

    it('keeps both sides revoked after the saved game is loaded again', () => {
        const storage = memoryStorage();
        const game = createGame({ mode: 'local' });
        play(game, [...KINGSIDE_SETUP, ...KINGSIDE_RETURN, ...QUEENSIDE_SETUP, ...QUEENSIDE_RETURN]);
        expect(saveGame(storage, game)).toBe(true);

        const loaded = loadGame(storage);
        expect(loaded).not.toBeNull();
        expect(loaded.chess.fen()).toBe(game.chess.fen());
        expect(castles(loaded)).toEqual([]);
    });

    it('revokes only the moved side for Black and leaves the untouched rook able to castle', () => {
        const game = createGame({ mode: 'local', fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1' });
        play(game, ['a2a3', 'a8b8', 'b2b3', 'b8a8', 'c2c3']);
        expect(game.chess.get('a8')).toEqual({ type: 'r', color: 'b' });
        const blackCastles = game.chess.moves({ verbose: true })
            .filter(move => move.san.startsWith('O-') && move.from === 'e8')
            .map(move => move.to);
        expect(blackCastles).toEqual(['g8']);
        expect(game.chess.getCastlingRights('b')).toEqual({ k: true, q: false });
    });
});
