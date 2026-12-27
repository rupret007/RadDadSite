const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

async function startFromPicker(page, mode) {
    const play = page.locator('#attractPlay');
    await expect(play).toBeEnabled();
    if (mode) await page.selectOption('#attractModeSetting', mode);
    if (await play.isVisible()) await play.click();
    await expect.poll(() => page.evaluate(() => hasStartedRun && !!tetromino && !onboardingOpen)).toBe(true);
}

test('a later Turdtris visit from the hub still lets the player choose Sprint', async ({ page }) => {
    await page.goto('/play/turdtris.html');
    await startFromPicker(page, 'classic');
    await page.goto('/play/#hub-games');
    await page.locator('a.game-card[href="turdtris.html"]').click();
    await expect(page.locator('#welcomeGuide')).toBeVisible();
    await expect(page.locator('#attractModeSetting')).toBeVisible();
    await page.selectOption('#attractModeSetting', 'sprint');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.locator('.hud')).toHaveAttribute('data-mode', 'sprint');
    await expect.poll(() => page.evaluate(() => runMode)).toBe('sprint');
});

test('reloading a Sprint run keeps Sprint instead of starting Classic', async ({ page }) => {
    await page.goto('/play/turdtris.html');
    await startFromPicker(page, 'sprint');
    await expect.poll(() => page.evaluate(() => runMode)).toBe('sprint');
    await page.reload();
    await expect(page.locator('#attractPlay')).toBeEnabled();
    const afterReload = await page.evaluate(() => ({
        mode: runMode,
        picker: document.getElementById('attractModeSetting')?.value,
        guideOpen: document.getElementById('welcomeGuide')?.classList.contains('is-open')
    }));
    expect(afterReload.mode === 'sprint' || (afterReload.guideOpen && afterReload.picker === 'sprint')).toBe(true);
    if (afterReload.guideOpen) {
        await page.getByRole('button', { name: 'Play', exact: true }).click();
    }
    await expect.poll(() => page.evaluate(() => runMode)).toBe('sprint');
    await expect(page.locator('.hud')).toHaveAttribute('data-mode', 'sprint');
});

test('Ultra overflow is reached by play and does not claim the two-minute run finished', async ({ page }) => {
    await page.goto('/play/turdtris.html?mode=ultra');
    await startFromPicker(page);
    await expect.poll(() => page.evaluate(() => runMode)).toBe('ultra');
    // Hard-drop every piece where it spawns until the real overflow ends the run.
    // No row can fill there, so the stack tops out long before the clock does.
    for (let piece = 0; piece < 80; piece += 1) {
        if (await page.evaluate(() => gameOver)) break;
        await page.keyboard.press('Space');
    }
    await expect.poll(() => page.evaluate(() => gameOver)).toBe(true);
    await expect(page.locator('#endTitle')).toHaveText('Ultra overflow');
    await expect(page.locator('#endKicker')).toHaveText('Ultra · 2 minutes');
    await expect(page.locator('#endFlavor')).toHaveText('The stack overflowed before the two minutes were up.');
    expect(await page.evaluate(() => runStats.elapsedMs)).toBeLessThan(120000);
});

test('Ultra time-up still reports the finished two minutes', async ({ page }) => {
    await page.goto('/play/turdtris.html?mode=ultra');
    await startFromPicker(page);
    // Run the challenge clock past two minutes through its own sync.
    await page.evaluate(() => { challengeClockTime = performance.now() - 120001; syncChallengeClock(); });
    await expect(page.locator('#endTitle')).toHaveText('Time’s up!');
    await expect(page.locator('#endFlavor')).toHaveText('Two minutes. One bowl. Every point counts.');
});

test('a returning player can still start Classic when the modes script fails to load', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('turdsuite_guides_seen_v1', JSON.stringify({ 'turdtris.html': true })));
    await page.route('**/play/games/turdtris-modes.js', route => route.abort());
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/play/turdtris.html');
    await expect(page.locator('#welcomeGuide')).toBeVisible();
    await expect(page.locator('#suite-load-state')).toHaveCount(0);
    await expect(page.locator('#attractModeNote')).toBeVisible();
    await expect(page.locator('#attractModeSetting option[value="sprint"]')).toHaveAttribute('disabled', '');
    await expect(page.locator('#attractModeSetting option[value="ultra"]')).toHaveAttribute('disabled', '');
    await expect(page.locator('#attractModeSetting')).toHaveValue('classic');
    const play = page.locator('#attractPlay');
    await expect(play).toBeEnabled();
    await play.click();
    await expect(page.locator('#welcomeGuide')).toBeHidden();
    await expect.poll(() => page.evaluate(() => hasStartedRun && !!tetromino && !onboardingOpen && !paused && runMode === 'classic')).toBe(true);
    await expect(page.locator('.hud')).toHaveAttribute('data-mode', 'classic');
    expect(errors).toEqual([]);
});

test('a stalled modes download lets a returning player start Classic before the retry dialog', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('turdsuite_guides_seen_v1', JSON.stringify({ 'turdtris.html': true })));
    await page.clock.install();
    const modes = '**/play/games/turdtris-modes.js';
    let release;
    const held = new Promise(resolve => { release = resolve; });
    await page.route(modes, async route => {
        await held;
        await route.continue();
    });
    const requested = page.waitForRequest(modes);
    let finished;
    try {
        await page.goto('/play/turdtris.html', { waitUntil: 'commit' });
        await requested;
        await page.clock.fastForward(11000);
        await expect(page.locator('#attractPlay')).toBeEnabled();
        await expect(page.locator('#attractModeNote')).toBeVisible();
        await expect(page.locator('#suite-load-state')).toHaveCount(0);
        await page.locator('#attractPlay').tap();
        await expect(page.locator('#welcomeGuide')).toBeHidden();
        await expect(page.locator('.hud')).toHaveAttribute('data-mode', 'classic');
        finished = page.waitForEvent('requestfinished', r => r.url().endsWith('/turdtris-modes.js'));
    } finally {
        release();
    }
    // A late response must not reopen the picker or interrupt an active game.
    await finished;
    await page.clock.fastForward(2000);
    await expect(page.locator('#suite-load-state')).toHaveCount(0);
    expect(await page.evaluate(() => runMode === 'classic' && hasStartedRun && !paused && !onboardingOpen)).toBe(true);
});

test('a modes download that fails after the wait leaves the Classic run alone and error-free', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('turdsuite_guides_seen_v1', JSON.stringify({ 'turdtris.html': true })));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.install();
    const modes = '**/play/games/turdtris-modes.js';
    const { promise: intercepted, resolve: hold } = Promise.withResolvers();
    await page.route(modes, route => hold(route));
    await page.goto('/play/turdtris.html', { waitUntil: 'commit' });
    const route = await intercepted;
    try {
        await page.clock.fastForward(11000);
        const play = page.locator('#attractPlay');
        await expect(play).toBeEnabled();
        await play.tap();
        await expect(page.locator('#welcomeGuide')).toBeHidden();
        await expect(page.locator('.hud')).toHaveAttribute('data-mode', 'classic');
        // Observe the same pending module in the page so assertions run after
        // the browser delivers the rejection, even on a slow CI worker.
        await page.evaluate(() => {
            window.modesDownloadFailed = import('./games/turdtris-modes.js').then(() => false, () => true);
        });
    } finally {
        await route.abort();
    }
    expect(await page.evaluate(() => window.modesDownloadFailed)).toBe(true);
    await expect(page.locator('#suite-load-state')).toHaveCount(0);
    expect(await page.evaluate(() => runMode === 'classic' && hasStartedRun && !paused && !onboardingOpen)).toBe(true);
    expect(errors).toEqual([]);
});

// The item's proof for point 2 asks for both halves: with the modes script
// blocked, a returning player can play Classic (above) and can close the guide.
test.describe('on a desktop-sized screen', () => {
    test.use({ viewport: { width: 1280, height: 844 }, hasTouch: false, isMobile: false });

    test('a returning player can close the guide and resume a Classic run when the modes script fails to load', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('turdsuite_guides_seen_v1', JSON.stringify({ 'turdtris.html': true })));
        await page.route('**/play/games/turdtris-modes.js', route => route.abort());
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('/play/turdtris.html');
        await page.locator('#attractPlay').click();
        await expect.poll(() => page.evaluate(() => hasStartedRun && !!tetromino && !onboardingOpen && !paused)).toBe(true);
        await page.getByRole('button', { name: /How To Play/ }).click();
        await expect(page.locator('#welcomeGuide')).toBeVisible();
        await expect(page.locator('#guideResume')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('#welcomeGuide')).toBeHidden();
        await expect.poll(() => page.evaluate(() => hasStartedRun && !onboardingOpen && !paused && !gameOver)).toBe(true);
        expect(await page.evaluate(() => runMode)).toBe('classic');
        expect(errors).toEqual([]);
    });
});

// The hub's stat badges read the same modes module. A failed download of it
// must not take the hub's own controls down with it.
test('the arcade hub keeps its skip link and progress panel when the modes script fails to load', async ({ page }) => {
    await page.route('**/play/games/turdtris-modes.js', route => route.abort());
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/play/');
    await expect(page.getByRole('link', { name: 'Skip to play options' })).toHaveCount(1);
    await expect(page.locator('#suite-progress-hub')).not.toBeEmpty();
    expect(errors).toEqual([]);
});
