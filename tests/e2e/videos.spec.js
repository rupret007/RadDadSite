const { test, expect } = require('./fixtures');

const EMBED_PATTERN = '**/www.youtube-nocookie.com/embed/**';

test('the Videos page loads with a current nav item and a working shared player', async ({ page }) => {
    await page.route(EMBED_PATTERN, route => route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><title>Offline player</title>'
    }));

    await page.goto('/videos/');
    await expect(page).toHaveTitle('Rad Dad | Watch Live Videos');

    const nav = page.getByRole('navigation', { name: 'Primary navigation', exact: true });
    const current = nav.getByRole('link', { name: 'Videos', exact: true });
    await expect(current).toHaveAttribute('aria-current', 'page');
    await expect(current).toHaveAttribute('href', '#videos');

    const featured = page.locator('#skullboy-rad-dad-show .video-card--placeholder');
    await expect(featured).toBeVisible();
    await expect(featured).toContainText('Skullboy Rad Dad Show');
    await expect(featured).toContainText(/coming soon/i);
    await expect(page.locator('#skullboy-rad-dad-show a')).toHaveCount(0);

    const cards = page.locator('#videos .video-grid .video-card');
    await expect(cards).toHaveCount(6);

    const channelCta = page.getByRole('link', { name: 'Subscribe on YouTube' });
    await expect(channelCta).toHaveAttribute('href', 'https://www.youtube.com/@RadDadBand');
    await expect(channelCta).toHaveAttribute('target', '_blank');

    const dialog = page.locator('#live-video-dialog');
    const firstCard = cards.first();
    await firstCard.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-video-frame]')).toHaveAttribute('src', /youtube-nocookie\.com\/embed\/4ReFoSZHL7o/);
    await dialog.getByRole('button', { name: 'Close video player' }).click();
    await expect(dialog).toBeHidden();
    await expect(firstCard).toBeFocused();
});

test('the homepage Videos nav link is unchanged while the allowlist still excludes /videos/', async ({ page }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Primary navigation', exact: true });
    await expect(nav.getByRole('link', { name: 'Videos', exact: true })).toHaveAttribute('href', '#watch');
});
