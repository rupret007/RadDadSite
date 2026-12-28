# Rad Dad phone card rounds · December 28, 2026

All six rounds finished from the arcade at revision `08d300b3f7dd766f92dce67b4552b75508b0fd3e` in a 390 × 844 touch viewport. Each run selected the difficulty, drew a card, then used New Match (Eights) or Reset Match (Rummy). Round one reopened with the original hand size and the chosen level still selected.

| Game | Level | Browser | Pause | Winner | Score from cards |
| --- | --- | --- | --- | --- | --- |
| Crappy Eights | Easy | Chromium 156 | No Pause button. Guide opened and closed. | Cameron | 16 + 27 + 28 = **71** |
| TurdRummy | Easy | Chromium 156 | No Pause button. Rules opened and closed. | Bot | Undercut, 25 + 9 − 5 = **29** |
| Crappy Eights | Normal | Chromium 156 | No Pause button. Guide opened and closed. | Alex | 41 + 20 + 21 = **82** |
| TurdRummy | Normal | Chromium 156 | No Pause button. Rules opened and closed. | Bot | Undercut, 25 + 10 − 8 = **27** |
| Crappy Eights | Sharp | WebKit 27 | No Pause button. Guide opened and closed. | Casey | 10 + 28 + 16 = **54** |
| TurdRummy | Sharp | WebKit 27 | No Pause button. Rules opened and closed. | Bot | Undercut, 25 + 9 − 9 = **25** |

Each run used the touch actions and score assertions from `tests/e2e/card-round-scores.spec.js`. The hand, turn and pile displays held steady for 1.25 seconds with the guide open. After closing it, play continued to settlement. The scoreboard credited only the winner.

## Final hands

A separate recount valued eights at 50, face cards at 10 and aces at one. For Rummy it enumerated sets, suited runs and legal layoffs after a knock, then applied the gin or undercut bonus when earned.

| Game | Level | Revealed cards |
| --- | --- | --- |
| Crappy Eights | Easy | You: 6♣ 10♠<br>Quinn: Q♣ 3♥ 4♥ 10♣<br>Casey: 9♠ A♣ 4♠ 6♠ 4♣ A♠ 3♠<br>Cameron: empty |
| TurdRummy | Easy | You: 3♦ 3♥ 3♠ 4♣ 4♦ 4♠ A♣ A♦ 5♥ 2♠<br>Bot: 2♣ 3♣ 5♣ 6♣ 7♣ 8♣ 9♣ 10♣ 2♦ A♥ |
| Crappy Eights | Normal | You: 7♦ 9♦ 5♥ K♦ K♣<br>Logan: 3♥ K♥ 7♣<br>Taylor: 3♠ K♠ 3♣ 5♦<br>Alex: empty |
| TurdRummy | Normal | You: 3♣ 4♣ 5♣ 5♥ 6♥ 7♥ 2♦ 4♦ 3♥ A♠<br>Bot: 8♣ K♣ A♦ 3♦ 8♦ K♦ A♥ 3♠ 8♠ K♠ |
| Crappy Eights | Sharp | You: K♣<br>Nico: 7♣ 9♣ Q♠ 2♠<br>Drew: Q♦ 6♦<br>Casey: empty |
| TurdRummy | Sharp | You: A♦ 2♦ 3♦ 4♦ 4♣ 5♣ 6♣ 4♥ 2♠ 3♠<br>Bot: 8♣ 8♦ 9♦ 10♦ J♦ A♥ 3♥ 8♥ 5♠ 8♠ |
