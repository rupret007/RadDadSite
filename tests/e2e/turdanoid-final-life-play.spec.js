const { test, expect } = require('./fixtures');

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, showTime: null });

async function expectGameOver(page) {
    const snapshot = await page.evaluate(() => {
        const game = window.__turdanoid;
        return { state: game.state, lives: game.lives, balls: game.balls.length, waitingLaunch: game.waitingLaunch };
    });
    expect(snapshot).toEqual({ state: 'gameover', lives: 0, balls: 0, waitingLaunch: false });
    await expect(page.locator('#endScreen.show')).toBeVisible();
    await expect(page.locator('#mobileLaunch')).not.toHaveClass(/\bshow\b/);
    await expect(page.locator('#mobileLaunch')).toBeHidden();
}

for (const [site, prefix] of [['band domain', ''], ['GitHub Pages', '/RadDadSite']]) {
    for (const cause of ['missed ball', 'falling drip']) {
        test(`Turdanoid ends play after a final-life ${cause} on ${site}`, async ({ page, baseURL }) => {
            if (prefix) {
                await page.route(`${baseURL}${prefix}/**`, route => {
                    const source = new URL(route.request().url());
                    source.pathname = source.pathname.slice(prefix.length);
                    return route.continue({ url: source.href });
                });
            }
            await page.addInitScript(() => localStorage.setItem('turdanoid_v3_coach_v1', '1'));
            await page.clock.install();
            await page.goto(`${prefix}/play/TurdAnoid.html`);
            await page.locator('#btnStart').tap();
            await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
            await page.evaluate(cause => {
                const game = window.__turdanoid;
                game.lives = 1;
                game.launch();
                const ball = game.balls[0];
                if (cause === 'missed ball') {
                    ball.x = ball.r + 2;
                    ball.y = game.paddle.y - ball.r;
                    ball.vx = 0;
                    ball.vy = 12;
                } else {
                    const paddle = game.paddle;
                    game.sludges.push({ x: paddle.x, y: paddle.y - 40, vy: 8, r: 9 });
                }
            }, cause);

            await page.clock.runFor(500);
            await expectGameOver(page);
            await page.clock.runFor(5000);
            await expectGameOver(page);
        });
    }
}
