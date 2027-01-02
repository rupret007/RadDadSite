const { test, expect } = require('./fixtures');

// The public arcade and the unlisted band lab vendored copy are the two sites
// that run TurdAnoid. Both must reverse a ball that strikes a brick's underside.
// The lab hook exposes less of the game than the arcade hook (no launch, no
// remainingBreakable), so each site says how to release the ball and count the
// breakable wall; everything else is the same strike on both.
const SITES = [
    {
        label: 'the public arcade',
        path: '/play/TurdAnoid.html',
        // launch: the arcade hook releases the ball itself.
        launch: true,
        // remaining: the arcade hook counts breakable bricks for us.
        counted: true
    },
    {
        label: 'the band lab copy',
        path: '/private/garage-rehearsal-k7m2n9/turdanoid/TurdAnoid.html',
        // The lab hook has no launch; the strike releases the ball directly.
        launch: false,
        // The lab hook has no remainingBreakable; count the wall here.
        counted: false
    }
];

async function strikeBrickUnderside(page, site) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
        window.requestAnimationFrame = () => 0;
        localStorage.setItem('turdanoid_v3_coach_v1', '1');
    });
    await page.goto(site.path);
    await expect(page.locator('#btnStart')).toBeEnabled();

    const result = await page.evaluate(({ launch, counted }) => {
        const game = window.__turdanoid;
        const breakableLeft = () => game.bricks.filter(brick => !brick.indestructible).length;
        game.startGame();
        if (launch) game.launch();
        const frame = 1000 / 60;
        // Strike the underside of a bottom-row brick while the rest of the wall
        // stays up, so the round keeps playing after the bounce.
        const breakable = game.bricks.filter(brick => !brick.indestructible);
        const target = breakable.reduce((lowest, brick) => (!lowest || brick.y > lowest.y ? brick : lowest), null);
        target.hp = 2;
        target.maxHp = 2;
        const startLives = game.lives;
        const startRemaining = counted ? game.remainingBreakable : breakableLeft();
        const ball = game.balls[0];
        ball.stuck = false;
        ball.x = target.x + target.w / 2;
        ball.y = target.y + target.h + ball.r + 1;
        ball.vx = 0;
        ball.vy = -Math.abs(ball.speed || 6);
        ball.speed = Math.abs(ball.vy);

        let rebound = null;
        let sawUpward = false;
        for (let i = 0; i < 30 && !rebound; i++) {
            const beforeVy = ball.vy;
            game.step(frame);
            if (beforeVy < 0) sawUpward = true;
            if (sawUpward && beforeVy < 0 && ball.vy > 0) {
                rebound = {
                    step: i,
                    vy: ball.vy,
                    y: ball.y,
                    brickHp: target.hp,
                    brickStillThere: game.bricks.includes(target),
                    lives: game.lives
                };
            }
        }
        const yAtRebound = ball.y;
        const vyAtRebound = ball.vy;
        for (let i = 0; i < 4 && rebound; i++) game.step(frame);
        return {
            startLives,
            startRemaining,
            targetTop: target.y,
            targetBottom: target.y + target.h,
            ballRadius: ball.r,
            width: game.W,
            sawUpward,
            rebound,
            yAtRebound,
            vyAtRebound,
            yAfter: ball.y,
            vyAfter: ball.vy,
            finalLives: game.lives,
            finalRemaining: counted ? game.remainingBreakable : breakableLeft(),
            ballCount: game.balls.length,
            state: game.state
        };
    }, site);

    expect(result.width).toBeLessThanOrEqual(390);
    expect(result.startLives).toBeGreaterThan(1);
    expect(result.startRemaining).toBeGreaterThan(1);
    expect(result.sawUpward).toBe(true);
    expect(result.rebound).not.toBeNull();
    expect(result.rebound.step).toBeGreaterThan(-1);
    expect(result.rebound.vy).toBeGreaterThan(0);
    expect(result.rebound.brickHp).toBe(1);
    expect(result.rebound.brickStillThere).toBe(true);
    expect(result.rebound.lives).toBe(result.startLives);
    // The rebound carries the ball back down the playfield.
    expect(result.vyAtRebound).toBeGreaterThan(0);
    expect(result.yAfter).toBeGreaterThan(result.yAtRebound);
    expect(result.vyAfter).toBeGreaterThan(0);
    expect(result.finalLives).toBe(result.startLives);
    expect(result.finalRemaining).toBeGreaterThan(0);
    expect(result.ballCount).toBe(1);
    expect(result.state).toBe('playing');
}

for (const site of SITES) {
    test(`Turdanoid direct hit on a brick underside reverses the ball downward at phone size on ${site.label}`, async ({ page }) => {
        await strikeBrickUnderside(page, site);
    });
}
