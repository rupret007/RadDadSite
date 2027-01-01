// @vitest-environment node
// A browser-free guardrail for the rule the 390x844 proof in
// tests/e2e/chess.spec.js demonstrates: a knight ignores every piece between
// its square and its destination. It runs in `npm run test:unit`, so a
// cancelled or unreadable CI run can no longer leave the rule unchecked.
import { describe, expect, it } from 'vitest';
import { createGame, playMove } from '../../play/games/chess-core.js';

const targets = (chess, square) => chess.moves({ square, verbose: true }).map(move => move.to).sort();
const board = chess => Object.fromEntries(chess.board().flat().filter(Boolean).map(piece => [piece.square, `${piece.color}${piece.type}`]));

describe('knights jump intervening pieces', () => {
    it('offers g1-f3 and g1-h3 over the f2 and g2 pawns and plays g1 to f3', () => {
        const game = createGame({ mode: 'local' });
        const pieces = board(game.chess);
        expect(pieces.f2).toBe('wp');
        expect(pieces.g2).toBe('wp');
        expect(targets(game.chess, 'g1')).toEqual(['f3', 'h3']);

        const played = playMove(game, 'g1f3');
        expect(played.san).toBe('Nf3');
        const after = board(game.chess);
        expect(after.f3).toBe('wn');
        expect(after.g1).toBeUndefined();
        expect(after.f2).toBe('wp');
        expect(after.g2).toBe('wp');
        expect(game.chess.turn()).toBe('b');
        expect(game.chess.history()).toEqual(['Nf3']);
    });

    it('offers the black knights the same jumps once it is their turn', () => {
        const game = createGame({ mode: 'local' });
        playMove(game, 'g1f3');
        expect(targets(game.chess, 'g8')).toEqual(['f6', 'h6']);
        expect(targets(game.chess, 'b8')).toEqual(['a6', 'c6']);
        expect(playMove(game, 'g8f6').san).toBe('Nf6');
        expect(board(game.chess).f6).toBe('bn');
    });

    it('keeps every jump for a knight hemmed in on all eight neighbouring squares', () => {
        const game = createGame({ mode: 'local', fen: '4k3/8/8/2ppp3/2pNp3/2ppp3/8/4K3 w - - 0 1' });
        expect(board(game.chess)).toMatchObject({
            c5: 'bp', d5: 'bp', e5: 'bp',
            c4: 'bp', d4: 'wn', e4: 'bp',
            c3: 'bp', d3: 'bp', e3: 'bp'
        });
        expect(targets(game.chess, 'd4')).toEqual(['b3', 'b5', 'c2', 'c6', 'e2', 'e6', 'f3', 'f5']);
    });

    it('still stops a sliding piece at the first intervening piece', () => {
        const game = createGame({ mode: 'local' });
        expect(targets(game.chess, 'f1')).toEqual([]);
        expect(targets(game.chess, 'c1')).toEqual([]);

        // The same bishop with e2 open reaches e2 and stops at its own d3 pawn.
        const open = createGame({ mode: 'local', fen: '4k3/8/8/8/8/3P4/8/4KB2 w - - 0 1' });
        expect(targets(open.chess, 'f1')).toEqual(['e2', 'g2', 'h3']);
    });
});
