import { describe, expect, it } from 'vitest';
import { createGame, playMove } from '../../play/games/chess-core.js';

// The board proof at 390x844 lives in tests/e2e/chess-expired-en-passant.spec.js.
// This browser-free check drives the same module the page uses (chess-core.js),
// so the item's result can be verified without a browser or a CI log.
const OPENING = ['e2e4', 'a7a6', 'e4e5', 'd7d5'];
const offeredFrom = game => game.chess.moves({ square: 'e5', verbose: true }).map(move => move.to);

describe('an unused en passant chance expires after the next move', () => {
    it('offers the capture right after the double step, then rejects it once the reply is played', () => {
        const game = createGame({ mode: 'local' });
        for (const move of OPENING) playMove(game, move);

        // 2... d5 just landed beside the e5 pawn: d6 is offered as en passant.
        expect(offeredFrom(game)).toContain('d6');

        // White declines with 3. a3 and Black replies 3... a5.
        playMove(game, 'a2a3');
        playMove(game, 'a6a5');

        expect(offeredFrom(game)).not.toContain('d6');
        expect(() => playMove(game, { from: 'e5', to: 'd6' })).toThrow();
        expect(game.chess.history()).toHaveLength(6);
        expect(game.chess.get('d5')).toMatchObject({ type: 'p', color: 'b' });
        expect(game.chess.get('d6')).toBeUndefined();
    });

    it('still allows the capture when it is taken at once', () => {
        const game = createGame({ mode: 'local' });
        for (const move of OPENING) playMove(game, move);

        const played = playMove(game, { from: 'e5', to: 'd6' });

        expect(played.san).toBe('exd6');
        expect(game.chess.get('d5')).toBeUndefined();
        expect(game.chess.get('d6')).toMatchObject({ type: 'p', color: 'w' });
    });
});
