# Royal Flush Chess play check

Open **Royal Flush Chess** from the Arcade in a fresh browser profile. Use board taps and check the move list. For a computer game, let the bundled engine play all its own moves.

| Game | Moves to try | Expected result |
| --- | --- | --- |
| 1 player, Sharp, White | Play `f3`. If Black replies `e5`, play `g4` to allow `Qh4#`. | After `Qh4#`, the screen shows **Black wins!** and **Checkmate**. Game options shows one computer loss. |
| 2 players, WebKit | Play both sides of `1. f3 e5 2. g4 Qh4#` on one device. | The same winner and reason appear. Only the local game count increases. |

Stockfish can choose another opening. In that case play on to a finish and compare the result with the final position. In either mode, return to the Arcade, reopen Chess and choose **Review last game**. The result should still appear exactly once in the records. **Play again** should clear the result and start a fresh board. After the computer game above, the computer takes White and opens.

On 2026-12-25 both lines finished as shown on local revision `dd68e9a98e2e`. The computer game used Chromium with Pixel 5 emulation and the shared board used WebKit with iPhone 15 emulation. Both passed review and replay without page or console errors.
