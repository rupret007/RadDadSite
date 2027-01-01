const { test, expect } = require('./fixtures');

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

for (const [site, prefix] of [['band domain', ''], ['GitHub Pages', '/RadDadSite']]) {
    test(`Turdanoid side hits reverse horizontal travel only on ${site}`, async ({ page, baseURL }) => {
        if (prefix) {
            await page.route(`${baseURL}${prefix}/**`, route => {
                const source = new URL(route.request().url());
                source.pathname = source.pathname.slice(prefix.length);
                return route.continue({ url: source.href });
            });
        }
        await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
        await page.goto(`${prefix}/play/TurdAnoid.html`);
        await expect(page.locator('#btnStart')).toBeEnabled();
        const strike = await page.evaluate(() => {
            const game = window.__turdanoid;
            const frame = 1000 / 60;
            game.quitToMenu();
            game.qaJumpLevel(1);
            const topRow = game.bricks.filter(brick => Math.abs(brick.y - game.bricks[0].y) < 1);
            const brick = topRow[2];
            const neighbor = topRow[1];
            // Keep the target intact so the next step is a moving frame, without hit-stop.
            brick.hp = 2;
            const radius = game.balls[0].r;
            const ball = {
                x: brick.x - radius - 1,
                y: brick.y + brick.h / 2,
                r: radius,
                vx: 6,
                vy: -2,
                speed: Math.hypot(6, 2),
                stuck: false,
                trail: []
            };
            game.balls = [ball];
            const snapshot = () => ({ x: ball.x, vx: ball.vx, vy: ball.vy, neighborHp: neighbor.hp });
            const before = snapshot();
            game.step(frame);
            const after = snapshot();
            game.step(frame);
            return { before, after, next: snapshot(), contactX: brick.x - radius, targetHp: brick.hp };
        });
        const { before, after, next } = strike;
        expect(after.vx).toBe(-before.vx);
        expect(after.vx).toBeLessThan(0);
        expect(after.vy).toBe(before.vy);
        expect(after.x - before.x).toBeCloseTo(strike.contactX - before.x);
        expect(next.vx).toBeLessThan(0);
        expect(next.vy).toBe(before.vy);
        expect(next.x - after.x).toBeCloseTo(after.vx);
        expect(strike.targetHp).toBe(1);
        expect(next.neighborHp).toBe(before.neighborHp);
    });
}
