# Royal Flush Chess play check

Open **Royal Flush Chess** from the Arcade in a fresh browser profile. Use board taps and check the move list. For a computer game, let the bundled engine play all its own moves.

| Game | Moves to try | Expected result |
| --- | --- | --- |
| 1 player, Sharp, White | Play `f3`. If Black replies `e5`, play `g4` to allow `Qh4#`. | After `Qh4#`, the screen shows **Black wins!** and **Checkmate**. The record under **Game options & help** shows one computer loss. |
| 2 players, WebKit | Play both sides of `1. f3 e5 2. g4 Qh4#` on one device. | The same winner and reason appear. Only the local game count increases. |

Stockfish can choose another opening. In that case play on to a finish and compare the result with the final position. In either mode, return to the Arcade, reopen Chess and choose **Review last game**. The result should still appear exactly once in the records. **Play again** should clear the result and start a fresh board. After the computer game above, the computer takes White and opens.

On 2026-12-25 both lines finished as shown on local revision `dd68e9a98e2e`. The computer game used Chromium with Pixel 5 emulation and the shared board used WebKit with iPhone 15 emulation. Both passed review and replay without page or console errors.

## Checking sides and levels

In a fresh game at each level, pick White and play `e4`. Then start as Black, wait for the computer's opening and play `e5`. Check that your pieces face you, that the reply is legal for the position and that the turn comes back to you. Leave through **Arcade**, reopen Chess and choose **Continue game**. Check the side, turn and move list again.

These were the observed Chromium phone games. Each computer move was checked against the legal moves from a separate chess.js board replaying the displayed history. Other legal openings also pass.

| Level | You play White | You play Black |
| --- | --- | --- |
| Friendly | `1. e4 c5` | `1. e4 e5 2. Nc3` |
| Casual | `1. e4 e5` | `1. e4 e5 2. Nc3` |
| Club | `1. e4 e6` | `1. e4 e5 2. Nf3` |
| Sharp | `1. e4 e5` | `1. e4 e5 2. Nc3` |

**Surprise me** passed the same checks with both assignments. For those two runs, the random value was fixed only during form submission (0.25 for White and 0.75 for Black). A third run used normal randomness and assigned White. All eleven games reopened with the original side, turn and moves.

## Checking castling out of check

A king in check cannot castle. Play `1. e4 d5 2. exd5 Qxd5 3. Nf3 Nf6 4. Bd3 Qe6+` to give White a check with the black queen on e6 while White still holds kingside castling rights. Tap the king on e1. `g1` is not marked as a legal destination, `f1` is, and the status line says the king is in check. Tap or drag the king onto `g1`: nothing happens, the king stays on e1, the rook stays on h1 and the move list does not grow.

The automated check is `tests/e2e/chess.spec.js`, "a king in check cannot castle on the phone board", at 390x844. It passed on 2026-12-30 in Chromium on local revision `59ed329`.
