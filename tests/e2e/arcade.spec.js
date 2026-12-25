const { test, expect } = require('./fixtures');

// Hit-test the actual click point. This avoids waiting on unrelated WebKit
// compositor frames while still rejecting hidden, disabled, or covered controls.
async function clickVisibleControl(page, control) {
    await expect(control).toBeVisible();
    await expect(control).toBeEnabled();
    const point = await control.evaluate(element => {
        const { x, y, width, height } = element.getBoundingClientRect();
        const center = { x: x + width / 2, y: y + height / 2 };
        const hit = document.elementFromPoint(center.x, center.y);
        return { ...center, canClick: element === hit || element.contains(hit) };
    });
    expect(point.canClick).toBe(true);
    await page.mouse.click(point.x, point.y);
}

test('clean hosted game URLs keep canonical records and the return-to-arcade control', async ({ page }) => {
    const files = ['TurdAnoid.html', 'turdtris.html', 'turdomania.html', 'turdjack.html', 'crapeights.html', 'turdrummy.html', 'turdspades.html', 'chess.html', 'turdrush.html'];
    for (const file of files) {
        const clean = '/play/' + file.replace(/\.html$/, '');
        await page.route('**' + clean, async route => {
            const html = await page.request.get('/play/' + file);
            expect(html.ok()).toBe(true);
            await route.fulfill({ status: 200, contentType: 'text/html', body: await html.text() });
        });
        await page.goto(clean, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.suite-back-pill, .chess-hub')).toBeVisible();
        await expect(page.locator('body')).not.toHaveClass(/suite-hub-door/);
        expect(await page.evaluate(() => localStorage.getItem('turdsuite_last_game'))).toBe(file);
        await page.unroute('**' + clean);
    }
    await clickVisibleControl(page, page.locator('.suite-back-pill, .chess-hub'));
    await expect(page.locator('h1')).toHaveText('Rad Dad Arcade');
});

test('a slow first game load shows a disabled action until the game can start', async ({ page }) => {
    let release;
    const ready = new Promise(resolve => { release = resolve; });
    await page.route('**/play/games/turdanoid-theme-core.js', async route => { await ready; await route.continue(); });
    try {
        await page.goto('/play/TurdAnoid.html', { waitUntil: 'commit' });
        await expect(page.locator('#btnStart')).toBeDisabled();
        await expect(page.locator('#btnStart')).toHaveText('Loading game…');
        await expect(page.locator('#btnBoss')).toBeDisabled();
        release();
        await page.waitForLoadState('load');
        await expect(page.locator('#btnStart')).toBeEnabled();
        await page.locator('#btnStart').click();
        await expect(page.locator('#titleScreen')).toHaveAttribute('aria-hidden', 'true');
        expect(await page.evaluate(() => window.__turdanoid.state)).toBe('playing');
    } finally { release(); }
});

test('homework, hero video and arcade art work from the homepage', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto('/');
    await page.locator('.hero-performance').click();
    const dialog = page.locator('#live-video-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-video-frame]')).toHaveAttribute('src', /iMrxzCQ7lVs/);
    await page.keyboard.press('Escape');
    await expect(page.locator('.hero-performance')).toBeFocused();
    await expect(dialog.locator('[data-video-frame]')).not.toHaveAttribute('src');
    await page.getByRole('navigation', { name: 'Primary navigation', exact: true }).getByRole('link', { name: 'Videos' }).click();
    await expect(page.getByRole('heading', { name: 'Do your homework.' })).toBeInViewport();
    const previews = page.locator('.arcade-pick');
    await expect(previews).toHaveCount(4);
    for (const [href, name, description] of [
        ['play/TurdAnoid.html', 'Turdanoid', 'Bricks, bosses & a bouncing ball.'],
        ['play/turdtris.html', 'Turdtris', 'Stack blocks. Clear lines. Keep going.'],
        ['play/turdomania.html', 'Turdomania', 'Match tiles. Clear the board.'],
        ['play/chess.html', 'Royal Flush Chess', 'Play the computer or 2 players on one device.'],
    ]) {
        const link = page.locator('.arcade-pick[href="' + href + '"]');
        // The visible description is part of the name so voice control can use those words.
        await expect(link).toHaveAccessibleName(name + ' ' + description);
    }
    for (const img of await page.locator('.arcade-pick img').all()) {
        await img.scrollIntoViewIfNeeded();
        await expect.poll(() => img.evaluate(node => node.complete && node.naturalWidth > 0)).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.locator('.arcade-ticket a').click();
    await expect(page.locator('h1')).toHaveText('Rad Dad Arcade');
    await expect(page.locator('.game-card')).toHaveCount(9);
    expect((await page.locator('.shell').boundingBox()).width).toBeGreaterThanOrEqual(272);
    expect((await page.locator('.game-card').first().boundingBox()).width).toBeGreaterThan(110);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await expect(page.locator('.subtitle')).toHaveText('Nine single-player games. In Royal Flush Chess, choose 2 players to share one device.');
    await page.getByRole('link', { name: /Royal Flush Chess/ }).click();
    await expect(page.getByRole('radio', { name: /1 player/ })).toBeChecked();
    await expect(page.getByRole('radio', { name: /2 players.*Share this device/ })).toBeVisible();
});

const games = [
    ['TurdAnoid.html', '#btnStart', '#btnStart'],
    ['turdtris.html', '#attractPlay', '#welcomeGuide'],
    ['turdomania.html', '#newBtn', null],
    ['turdjack.html', '#quickGuideBtn', '#welcomeGuide'],
    ['crapeights.html', '#quickStartBtn', '#welcomeGuide'],
    ['turdrummy.html', '#startRoundBtn', '#guideOverlay'],
    ['turdspades.html', '#quickStart', '#guide'],
    ['chess.html', '#new-game button[type=submit]', '#setup'],
    ['turdrush.html', '#rush-start', '#rush-intro']
];

for (const width of [390, 1280]) {
    for (const [file, action, dismissed] of games) {
        test(`${file} starts with sound effects and returns to Rad Dad Arcade at ${width}px`, async ({ page }) => {
            await page.setViewportSize({ width, height: 844 });
            const errors = [], missing = [], music = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('response', response => { if (response.status() >= 400) missing.push(response.url()); });
            page.on('request', request => { if (/\.(m4a|mp3)(?:\?|$)|suite-music\.js/.test(request.url())) music.push(request.url()); });
            await page.goto('/play/' + file);
            await expect.poll(() => page.evaluate(() => typeof window.Suite)).toBe('object');
            if (file === 'turdjack.html' && width === 1280) {
                await clickVisibleControl(page, page.locator(action));
            } else await page.locator(action).click();
            if (dismissed) await expect(page.locator(dismissed)).toBeHidden();
            if (file === 'TurdAnoid.html') { await expect(page.locator('canvas#game')).toBeVisible(); await page.keyboard.press('Space'); }
            if (file === 'turdtris.html') await expect(page.locator('canvas#game')).toBeVisible();
            if (file === 'turdomania.html' || file === 'chess.html') await expect(page.locator('#board')).toBeVisible();
            await expect(page.locator('#suite-music-toggle, #suite-listen-manic, #suite-music-status, #musicToggle')).toHaveCount(0);
            expect(await page.evaluate(async () => ({ player: await Suite.music(), enabled: Suite.isMusicEnabled() }))).toEqual({ player: null, enabled: false });
            expect(music).toEqual([]);
            const back = page.locator('.suite-back-pill, .chess-hub');
            await expect(back).toBeVisible();
            if (width === 1280) {
                await back.focus();
                await page.keyboard.press('Enter');
            } else await back.click();
            await expect(page.locator('h1')).toHaveText('Rad Dad Arcade');
            expect(errors).toEqual([]);
            expect(missing).toEqual([]);
        });
    }
}

test('arcade hub works with denied storage and keeps its band return link', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('Denied', 'SecurityError'); } });
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/play/');
    await expect(page.locator('.game-card')).toHaveCount(9);
    await expect(page.locator('.suite-skip-link')).toHaveAttribute('tabindex', '0');
    await expect(page.locator('.suite-skip-link')).not.toBeInViewport();
    await page.keyboard.press('Tab');
    await expect(page.locator('.suite-skip-link')).toBeFocused();
    await expect(page.locator('.suite-skip-link')).toBeInViewport();
    await expect(page.locator('.rad-arcade-nav a').first()).toHaveAttribute('href', '../');
    await page.locator('.game-card[href="turdomania.html"]').click();
    await expect(page.locator('#board')).toBeVisible();
    await page.locator('#newBtn').click();
    expect(errors).toEqual([]);
});

test('score sharing identifies Rad Dad and links back to the game on the review origin', async ({ page, baseURL }) => {
    await page.goto('/play/turdomania.html');
    await expect.poll(() => page.evaluate(() => !!window.SuiteShare)).toBe(true);
    const result = await page.evaluate(() => SuiteShare.describe('turdomania', { score: 123, level: 'normal', left: 0, cleared: true }, location.href));
    expect(result.text).toContain('Rad Dad Arcade');
    expect(result.text).not.toContain('Stalemate');
    expect(result.url).toBe(new URL('/play/turdomania.html?level=normal', baseURL).href);
});

test('Turdtris Ultra shortcut opens the actual mode and Play honors a changed selection', async ({ page }) => {
    await page.goto('/play/');
    const shortcut = page.getByRole('link', { name: 'Turdtris · 2-minute Ultra →', exact: true });
    await expect(shortcut).toHaveAttribute('href', 'turdtris.html?mode=ultra');
    expect(await shortcut.evaluate((a) => a.closest('.game-card'))).toBeNull();
    await shortcut.click();
    const modePicker = page.locator('#attractModeSetting');
    await expect(modePicker).toHaveValue('ultra');
    await expect(modePicker).toHaveCSS('appearance', 'none');
    await expect(modePicker).toHaveCSS('background-color', 'rgb(25, 42, 41)');
    await expect(page.locator('.hud[data-mode="ultra"]')).toHaveCount(1);
    await modePicker.selectOption('sprint');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.locator('.hud[data-mode="sprint"]')).toHaveCount(1);
    await expect(page.locator('#welcomeGuide')).toBeHidden();
    await expect(page.locator('#highLabel')).toHaveText('Best time');
    await page.evaluate(() => { score = 123; showWelcomeGuide(); });
    await page.getByRole('button', { name: 'Resume run', exact: true }).click();
    expect(await page.evaluate(() => ({ mode: runMode, score }))).toEqual({ mode: 'sprint', score: 123 });
    await page.goto('/play/turdtris.html?mode=invalid');
    await expect(page.locator('#attractModeSetting')).toHaveValue('classic');
});

test('Turdtris keeps keyboard focus in the start guide and moves it to the board when play starts', async ({ page }) => {
    await page.goto('/play/turdtris.html');
    const guide = page.getByRole('dialog', { name: 'Start Turdtris' });
    const play = guide.getByRole('button', { name: 'Play', exact: true });
    await expect(play).toBeEnabled();
    await expect(guide).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(play).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(guide.locator('#attractModeSetting')).toBeFocused();
    await play.focus();
    await page.keyboard.press('Enter');
    await expect(guide).toBeHidden();
    await expect(page.locator('#game')).toBeFocused();
    await expect(page.locator('.layout')).not.toHaveAttribute('inert');
});

function boxesOverlap(a, b) {
    return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

async function startTurdtris(page) {
    await page.goto('/play/turdtris.html');
    const play = page.getByRole('button', { name: 'Play', exact: true });
    await expect(play).toBeEnabled();
    await play.click();
    await expect(page.locator('#welcomeGuide')).toBeHidden();
}

for (const viewport of [
    { width: 320, height: 568, label: '320px' },
    { width: 844, height: 390, label: 'landscape' },
    { width: 1280, height: 800, label: 'desktop' }
]) {
    test(`Arcade hub game cards and band controls stay on screen at ${viewport.label}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.goto('/play/');
        await expect(page.locator('h1')).toHaveText('Rad Dad Arcade');
        await expect(page.locator('.game-card')).toHaveCount(9);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        const mute = page.locator('#suite-hub-mute');
        const muteBox = await mute.boundingBox();
        expect(muteBox.height).toBeGreaterThanOrEqual(44);
        expect(muteBox.x + muteBox.width).toBeLessThanOrEqual(viewport.width);
        for (const link of await page.locator('.rad-arcade-nav a').all()) {
            const box = await link.boundingBox();
            expect(box.height).toBeGreaterThanOrEqual(44);
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
        }
        const firstCard = await page.locator('.game-card').first().boundingBox();
        expect(firstCard.height).toBeGreaterThanOrEqual(44);
        expect(firstCard.x + firstCard.width).toBeLessThanOrEqual(viewport.width + 1);
    });
}

test.describe('Turdtris phone and landscape controls', () => {
    test.use({ hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

    test('Run Menu stays a 44px target at 320px and hiding buttons keeps gestures', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await startTurdtris(page);
        const menu = page.locator('.mobile-menu summary');
        await expect(menu).toBeVisible();
        const menuBox = await menu.boundingBox();
        expect(menuBox.height).toBeGreaterThanOrEqual(44);
        expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(320);
        await expect(page.locator('#touchButtonsMeta [data-action="pause"]')).toBeVisible();
        await menu.tap();
        await page.locator('#touchButtonsToggle').tap();
        await expect(page.locator('#touchButtonsMain')).toBeHidden();
        await expect(page.locator('#touchButtonsMeta')).toBeHidden();
        await expect(page.locator('#touchButtonsToggle')).toHaveText('Show touch buttons');
        await expect(page.locator('#gesturesToggle')).toBeDisabled();
        await menu.tap();
        await expect(page.locator('#game')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    });

    for (const [width, height] of [[568, 320], [844, 390]]) {
        test(`the landscape well stays usable at ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await startTurdtris(page);
            const board = page.locator('#game');
            await expect(board).toBeInViewport({ ratio: 1 });
            const box = await board.boundingBox();
            expect(box.width).toBeGreaterThanOrEqual(115);
            expect(box.height / box.width).toBeCloseTo(2, 1);
            const dock = await page.locator('#mobileControls').boundingBox();
            expect(boxesOverlap(box, dock)).toBe(false);
            for (const button of await page.locator('#touchButtonsMain button, #touchButtonsMeta button').all()) {
                await expect(button).toBeInViewport({ ratio: 1 });
                const target = await button.boundingBox();
                expect(target.width).toBeGreaterThanOrEqual(44);
                expect(target.height).toBeGreaterThanOrEqual(44);
            }
        });
    }

    test('landscape contrast control stays clear of Pause, and hiding buttons shrinks the dock', async ({ page }) => {
        await page.setViewportSize({ width: 844, height: 390 });
        await startTurdtris(page);
        const pause = page.locator('#touchButtonsMeta [data-action="pause"]');
        const contrast = page.locator('#suite-arcade-a11y-toggle');
        await expect(pause).toBeVisible();
        await expect(contrast).toBeVisible();
        const pauseBox = await pause.boundingBox();
        const contrastBox = await contrast.boundingBox();
        expect(pauseBox.height).toBeGreaterThanOrEqual(44);
        expect(contrastBox.height).toBeGreaterThanOrEqual(44);
        expect(boxesOverlap(pauseBox, contrastBox), 'Contrast must not cover Pause').toBe(false);
        expect(contrastBox.x + contrastBox.width).toBeLessThanOrEqual(844);
        expect(pauseBox.x + pauseBox.width).toBeLessThanOrEqual(844);
        const pauseHit = await page.evaluate(({ x, y }) => {
            const hit = document.elementFromPoint(x, y);
            return hit && (hit.closest('[data-action="pause"]') !== null);
        }, { x: pauseBox.x + pauseBox.width / 2, y: pauseBox.y + pauseBox.height / 2 });
        expect(pauseHit).toBe(true);
        const board = await page.locator('#game').boundingBox();
        expect(boxesOverlap(contrastBox, board), 'Contrast must not cover the well').toBe(false);
        const dockBefore = await page.locator('#mobileControls').boundingBox();
        const menu = page.locator('.mobile-menu summary');
        await menu.tap();
        await page.locator('#touchButtonsToggle').tap();
        await menu.tap();
        await expect(page.locator('#touchButtonsMain')).toBeHidden();
        const dockAfter = await page.locator('#mobileControls').boundingBox();
        expect(dockAfter.height).toBeLessThan(dockBefore.height - 40);
        expect(dockAfter.y).toBeGreaterThan(80);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    });
});

test('desktop Turdanoid keeps its HUD clear of the Rad Dad effects controls', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('turdanoid_v3_coach_v1', '1'));
    for (const viewport of [{ width: 1280, height: 850 }, { width: 981, height: 900 }]) {
        await page.setViewportSize(viewport);
        await page.goto('/play/TurdAnoid.html');
        await page.locator('#btnStart').click();
        await expect(page.locator('#titleScreen')).toHaveAttribute('aria-hidden', 'true');
        const audio = page.getByRole('button', { name: 'Audio settings' });
        await expect(audio).toBeVisible();
        const hud = await page.locator('#playShell .hud').boundingBox();
        const controls = await page.locator('#playShell .topbtns-icons').boundingBox();
        expect(controls.x, 'The controls must clear the HUD').toBeGreaterThanOrEqual(hud.x + hud.width);
        expect(controls.x + controls.width, 'All effects controls must stay on screen').toBeLessThanOrEqual(viewport.width);
        await audio.click();
        const dialog = page.getByRole('dialog', { name: 'Sound effects' });
        await expect(dialog).toBeVisible();
        await expect.poll(() => page.evaluate(() => Suite.getSoundState().paused)).toBe(true);
        await dialog.getByRole('button', { name: 'Done' }).click();
        await expect(dialog).toBeHidden();
        // Audio owns focus first. Closing it restores the pause dialog and its tab order.
        const pause = page.locator('#pauseScreen');
        const resume = pause.getByRole('button', { name: 'RESUME', exact: true });
        await expect(resume).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(pause.getByRole('button', { name: 'QUIT TO MENU', exact: true })).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(resume).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(resume).toBeHidden();
        await expect.poll(() => page.evaluate(() => Suite.getSoundState().paused)).toBe(false);
        await expect(audio).toBeVisible();
    }
});

test('Crapjack keyboard users can skip the cabinet controls to the table', async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem('turdsuite_guides_seen_v1', JSON.stringify({ 'turdjack.html': true }));
    });
    await page.goto('/play/turdjack.html');
    await expect(page.locator('#welcomeGuide')).toBeHidden();
    const skip = page.getByRole('link', { name: 'Skip to blackjack table', exact: true });
    await expect(skip).toHaveAttribute('tabindex', '0');
    await page.keyboard.press('Tab');
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    const table = page.getByRole('region', { name: 'Blackjack table', exact: true });
    await expect(table).toBeFocused();
    await expect(table.getByRole('heading', { name: 'Dealer, Toilet Boss', exact: true })).toBeVisible();
});

test.describe('Turdtris short landscape', () => {
    test.use({ hasTouch: true, reducedMotion: 'reduce' });

    test('keeps the well and all seven touch controls usable at 440 by 280', async ({ page }) => {
        await page.setViewportSize({ width: 440, height: 280 });
        await page.goto('/play/turdtris.html');
        await page.locator('#attractPlay').tap();
        const well = page.locator('#game');
        await expect(well).toBeInViewport({ ratio: 1 });
        expect((await well.boundingBox()).height).toBeGreaterThanOrEqual(120);

        const controls = page.locator('#touchButtonsMain button, #touchButtonsMeta button');
        await expect(controls).toHaveCount(7);
        for (const control of await controls.all()) {
            const target = await control.evaluate(button => {
                const { x, y, width, height } = button.getBoundingClientRect();
                const usable = [y + 2, y + height / 2, y + height - 2]
                    .every(at => button.contains(document.elementFromPoint(x + width / 2, at)));
                return { width, height, usable };
            });
            expect(target.width).toBeGreaterThanOrEqual(44);
            expect(target.height).toBeGreaterThanOrEqual(44);
            expect(target.usable).toBe(true);
        }
        await page.locator('#touchButtonsMeta [data-action="pause"]').tap();
        await expect(page.locator('#pauseOverlay')).toBeVisible();
    });
});
