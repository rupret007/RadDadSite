// @vitest-environment node
import { expect, it } from 'vitest';
import { CHESS_MATCH_VERSION, ChessMatch } from '../../play/games/chess-match.js';
import { createGame, playMove } from '../../play/games/chess-core.js';

// The 390x844 browser proof is in tests/e2e/chess.spec.js. These checks lock
// the same rule without a browser, so the result stays provable locally when a
// CI run is cancelled and its log cannot be read.

it('the rules layer refuses a second move by the side that just moved', () => {
    const game = createGame({ mode: 'local' });
    playMove(game, 'e2e4');
    const before = game.chess.fen();
    expect(game.chess.turn()).toBe('b');

    expect(() => playMove(game, 'd2d4')).toThrow(/Invalid move/);

    expect(game.chess.fen()).toBe(before);
    expect(game.chess.history()).toEqual(['e4']);
    expect(game.result).toBeNull();

    playMove(game, 'e7e5');
    expect(game.chess.turn()).toBe('w');
    expect(game.chess.history()).toEqual(['e4', 'e5']);
});

it('the match service refuses a second move command from the seat that just moved', () => {
    const id = 'turn-order-proof';
    const match = new ChessMatch(id, 0);
    const move = (seat, text) => match.command(seat, {
        version: CHESS_MATCH_VERSION,
        id,
        revision: match.view(0).revision,
        action: 'move',
        move: text
    }, 0);

    expect(move('w', 'e2e4')).toEqual({ ok: true });
    const before = match.view(0);
    expect(before.turn).toBe('b');

    expect(move('w', 'd2d4')).toEqual({ ok: false, reason: 'wrong-turn' });

    expect(match.view(0)).toEqual(before);

    expect(move('b', 'e7e5')).toEqual({ ok: true });
    expect(match.view(0).moves).toEqual(['e2e4', 'e7e5']);
    expect(match.view(0).turn).toBe('w');
});
