# Rad Dad arcade endings · December 28, 2026

Both games replayed from their end screens in Chromium and WebKit at 390 × 844 with touch enabled. Game revision `08d300b3f7dd766f92dce67b4552b75508b0fd3e`.

| Game and finish | Score in both browsers | Replay |
| --- | ---: | --- |
| Turd Rush · first obstacle, entered from the arcade | 1,144 | Run again reset picks and distance. The next run moved, and returning from the hub retained the best score. |
| Neon Arkanoid · three lost balls, entered by direct link | 39 | Play Again restored three lives, level 1 and zero points. Launch served a new ball. |
| Neon Arkanoid · last brick of level 69 | 8,520 | Play Again cleared the win state. The new ball launched, and reloading retained the high score. |

Turd Rush ends on an unshielded crash. The HUD and result counted 994 distance points and 150 points for three picks. Neon’s loss counted three 13-point bricks. The final-brick check set up one surviving brick, then launched through the normal collision path. Its 60 points, 8,280 level bonus and 180 perfect-wave bonus matched the result.

Reproduce with the local test server and `node_modules/.bin/playwright test arcade-endings-play --browser=chromium --workers=1`. Use `--browser=webkit` for the WebKit run.

## Neon Arkanoid from level 1 through 69

Two fresh 390 × 844 sessions opened the direct link and tapped Quick Start. The browser driver steered the paddle and served each ball while advancing the game's physics ticks in batches. The game generated every wave and handled every collision and level transition.

| Browser | Score before the winning hit | Points awarded on the winning tick | HUD and final score |
| --- | ---: | ---: | ---: |
| Chromium | 753,096 | 181 + 8,280 + 180 | 761,737 |
| WebKit | 753,770 | 122 + 8,280 + 180 | 762,352 |

Both runs displayed **Level 69 Cleared**. Tapping **Play Again** restored level 1, three lives and zero points. Tapping **Launch** served the next ball.
