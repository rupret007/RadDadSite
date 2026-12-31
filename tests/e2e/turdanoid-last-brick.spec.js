const { test, expect } = require('./fixtures');

// Turdanoid ships on two sites: the public arcade page and the vendored
// snapshot the unlisted band lab serves. Both have to count the final brick
// once, so the same proof runs against each path at the phone viewport.
const SITES = [
    { label: 'public arcade', path: '/play/TurdAnoid.html', tally: true },
    { label: 'band lab snapshot', path: '/private/garage-rehearsal-k7m2n9/turdanoid/TurdAnoid.html', tally: false }
];

// Level 1 with no combo or Gold Rush: one hit award (10 + 1 * 2) plus the
// brick's destroy award (5 * 1) = 17 points, counted exactly once.
const BRICK_POINTS = 10 + 2 + 5;
const CLEAR_BONUS = 200 + 50;

const hudNumber = (text) => Number(String(text).replace(/,/g, ''));

for (const site of SITES) {
    test(`Turdanoid clearing the last brick counts its points exactly once on the ${site.label}`, async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
        await page.goto(site.path);
        await expect(page.locator('#btnStart')).toBeEnabled();
        const result = await page.evaluate(() => {
            const game = window.__turdanoid;
            const frame = 1000 / 60;
            const breakableLeft = () => (game.remainingBreakable !== undefined
                ? game.remainingBreakable
                : game.bricks.length);
            if (game.qaJumpLevel) {
                game.qaJumpLevel(1);
            } else {
                game.startGame();
                game.level = 1;
                game.newLevel();
            }
            game.score = 0;
            const brick = game.bricks.find(item => !item.indestructible);
            brick.hp = 1;
            game.bricks = [brick];
            const ball = game.balls[0];
            ball.stuck = false;
            ball.x = brick.x + brick.w / 2;
            ball.y = brick.y + brick.h + ball.r + 2;
            ball.vx = 0;
            ball.vy = -ball.speed;
            const before = game.score;
            const history = [];
            let frames = 0;
            while (breakableLeft() > 0 && frames < 30) {
                game.step(frame);
                history.push(game.score);
                frames += 1;
            }
            const remaining = breakableLeft();
            // The public page holds the clear bonus back for its tally; the
            // band lab snapshot banks it on the frame the wall empties.
            const banked = game.score;
            const hudScore = document.getElementById('hudScore').textContent;
            const tally = game.clearTally && {
                bonus: game.clearTally.bonus,
                scoreFrom: game.clearTally.scoreFrom,
                scoreTo: game.clearTally.scoreTo
            };
            if (game.skipClearTally) game.skipClearTally();
            // A frame that counted the brick or the bonus twice would show up
            // as a second rise in the score history.
            let extraFrames = 0;
            if (!game.skipClearTally) {
                while (extraFrames < 12) {
                    game.step(frame);
                    history.push(game.score);
                    extraFrames += 1;
                }
            }
            return {
                before,
                banked,
                hudScore,
                tally,
                history,
                afterClear: game.score,
                level: game.level,
                remaining,
                width: innerWidth,
                height: innerHeight
            };
        });
        expect({ width: result.width, height: result.height }).toEqual({ width: 390, height: 844 });
        expect(result.remaining).toBe(0);
        expect(result.level).toBe(2);

        if (site.tally) {
            expect(result.banked - result.before).toBe(BRICK_POINTS);
            expect(result.hudScore).toBe(String(result.banked));
            expect(result.tally).toEqual({
                bonus: CLEAR_BONUS,
                scoreFrom: result.banked,
                scoreTo: result.banked + CLEAR_BONUS
            });
            expect(result.afterClear - result.before).toBe(BRICK_POINTS + CLEAR_BONUS);
            // Exactly one frame paid the brick, and it paid the brick's value.
            const rises = result.history.map((value, index) => value - (index ? result.history[index - 1] : result.before));
            expect(rises.filter(rise => rise > 0)).toEqual([BRICK_POINTS]);
        } else {
            expect(result.afterClear - result.before).toBe(BRICK_POINTS + CLEAR_BONUS);
            expect(hudNumber(result.hudScore)).toBe(result.afterClear);
            const rises = result.history.map((value, index) => value - (index ? result.history[index - 1] : result.before));
            // One frame paid the brick and the clear bonus together, and no
            // later frame paid either of them again.
            expect(rises.filter(rise => rise > 0)).toEqual([BRICK_POINTS + CLEAR_BONUS]);
        }

        // Neither the brick nor the bonus was counted a second time.
        expect(result.afterClear - result.before).not.toBe(BRICK_POINTS * 2 + CLEAR_BONUS);
        expect(result.afterClear - result.before).not.toBe(BRICK_POINTS + CLEAR_BONUS * 2);
    });
}
