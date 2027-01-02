const { test, expect } = require('./fixtures');

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

function replayBrick() {
    const game = window.__turdanoid;
    const hud = document.getElementById('hudScore');
    const frame = 1000 / 60;
    // Keep another brick off the ball's path so clearing the target cannot end the level.
    const target = { x: 120, y: 120, w: 60, h: 14, hp: 1, c1: '#abc', c2: '#def' };
    const keeper = { x: 300, y: 30, w: 20, h: 10, hp: 9, c1: '#abc', c2: '#def' };
    game.bricks = [target, keeper];
    const ball = game.balls[0];
    const start = { x: 150, y: 150, vx: 0, vy: -6, stuck: false };
    Object.assign(ball, start);
    for (let i = 0; i < 30 && game.bricks.includes(target); i++) game.step(frame);
    const cleared = !game.bricks.includes(target);
    const hitScore = game.score;
    const hitHud = hud.textContent;

    Object.assign(ball, start);
    let insideCell = false;
    const scores = new Set();
    const displayed = new Set();
    for (let i = 0; i < 24; i++) {
        game.step(frame);
        scores.add(game.score);
        displayed.add(hud.textContent);
        if (ball.x > target.x && ball.x < target.x + target.w &&
            ball.y > target.y && ball.y < target.y + target.h) insideCell = true;
    }
    return {
        width: innerWidth, height: innerHeight, cleared, hitScore, hitHud,
        crossedCell: insideCell && ball.y + ball.r < target.y,
        keeperIntact: game.bricks.includes(keeper),
        level: game.level, scores: [...scores], displayed: [...displayed]
    };
}

for (const [site, path] of [
    ['public arcade', '/play/TurdAnoid.html'],
    ['band lab', '/private/garage-rehearsal-k7m2n9/turdanoid/TurdAnoid.html']
]) {
    test(`Turdanoid scores a destroyed brick only once when the ball crosses its cleared cell on the ${site}`, async ({ page }) => {
        await page.addInitScript(() => {
            window.requestAnimationFrame = () => 0;
            localStorage.setItem('turdanoid_v3_coach_v1', '1');
        });
        await page.goto(path);
        await expect(page.locator('#btnStart')).toBeEnabled();
        await page.locator('#btnStart').tap();
        await expect(page.locator('#hudScore')).toBeVisible();
        await expect(page.locator('#hudScore')).toHaveText('0');
        const result = await page.evaluate(replayBrick);
        expect({ width: result.width, height: result.height }).toEqual({ width: 375, height: 812 });
        expect(result.cleared).toBe(true);
        expect(result.crossedCell).toBe(true);
        expect(result.keeperIntact).toBe(true);
        expect(result.level).toBe(1);
        // Level one awards 12 for the hit and 5 for destroying the brick.
        expect(result.hitScore).toBe(17);
        expect(result.hitHud).toBe('17');
        expect(result.scores).toEqual([result.hitScore]);
        expect(result.displayed).toEqual([result.hitHud]);
    });
}
