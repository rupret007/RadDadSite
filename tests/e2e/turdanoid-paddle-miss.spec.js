const { test, expect } = require('./fixtures');

// Turdanoid ships twice in this repository: the public arcade copy under
// play/ and the vendored snapshot the unlisted band lab serves. Players on
// both sites get the same promise, so the same probe runs against each copy.
// The two copies expose different start hooks, so the caller names the one
// its copy provides ('qaJumpLevel' or 'startGame'). This runs in the page.
function probeMisses({ startHook }) {
    const game = window.__turdanoid;
    const frame = 1000 / 60;
    const sides = [];

    for (const side of [-1, 1]) {
        game.quitToMenu();
        game[startHook](1);
        const paddle = game.paddle;
        paddle.x = game.W / 2;
        paddle.aimX = paddle.x;
        paddle.recoil = 0;
        paddle.squash = 0;

        const ball = game.balls[0];
        const startLives = game.lives;
        const startX = paddle.x + side * (paddle.w / 2 + ball.r * 2);
        const startY = paddle.y - 60;
        ball.stuck = false;
        ball.x = startX;
        ball.y = startY;
        ball.vx = 0;
        ball.vy = ball.speed;

        const startDx = Math.abs(ball.x - paddle.x);
        const fullyOutside = startDx - ball.r > paddle.w / 2;
        let sawBelowPaddle = false;
        let rebounded = false;
        let paddleHit = false;
        let keptLane = true;
        let lostAtBottom = false;
        let lastY = startY;
        let lastVy = ball.vy;

        for (let i = 0; i < 180; i++) {
            const beforeY = ball.y;
            const beforeVy = ball.vy;
            game.step(frame);
            if (paddle.squash > 0 || paddle.recoil > 0) paddleHit = true;
            if (!game.balls.includes(ball)) {
                // Removed only after crossing the bottom of the playfield.
                lostAtBottom = beforeY + beforeVy - ball.r > game.H;
                break;
            }
            if (Math.abs(ball.x - startX) > 0.001) keptLane = false;
            if (ball.vy < 0) rebounded = true;
            lastY = ball.y;
            lastVy = ball.vy;
            if (ball.y > paddle.y + paddle.h) sawBelowPaddle = true;
        }

        sides.push({
            side,
            startDx,
            paddleHalf: paddle.w / 2,
            ballR: ball.r,
            fullyOutside,
            sawBelowPaddle,
            rebounded,
            paddleHit,
            keptLane,
            lostAtBottom,
            livesLost: startLives - game.lives,
            lastVy,
            paddleTop: paddle.y,
            paddleBottom: paddle.y + paddle.h,
            lastY
        });
    }
    return { sides, state: game.state, width: game.W, height: game.H };
}

const SITES = [
    { name: 'the public arcade', path: '/play/TurdAnoid.html', startHook: 'qaJumpLevel' },
    { name: 'the band lab', path: '/private/garage-rehearsal-k7m2n9/turdanoid/TurdAnoid.html', startHook: 'startGame' }
];

for (const site of SITES) {
    test('Turdanoid ball a diameter beyond the paddle edge keeps descending past the paddle at phone size on ' + site.name, async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.addInitScript(() => {
            window.requestAnimationFrame = () => 0;
            localStorage.setItem('turdanoid_v3_coach_v1', '1');
        });
        await page.goto(site.path);
        await expect(page.locator('#btnStart')).toBeEnabled();

        const results = await page.evaluate(probeMisses, { startHook: site.startHook });

        expect(results.width).toBeGreaterThan(300);
        expect(results.state).toBe('playing');
        for (const side of results.sides) {
            expect(side.fullyOutside, JSON.stringify(side)).toBe(true);
            expect(side.sawBelowPaddle, JSON.stringify(side)).toBe(true);
            expect(side.rebounded, JSON.stringify(side)).toBe(false);
            expect(side.paddleHit, JSON.stringify(side)).toBe(false);
            expect(side.keptLane, JSON.stringify(side)).toBe(true);
            expect(side.lastVy, JSON.stringify(side)).toBeGreaterThan(0);
            expect(side.lostAtBottom, JSON.stringify(side)).toBe(true);
            expect(side.livesLost, JSON.stringify(side)).toBe(1);
        }
    });
}
