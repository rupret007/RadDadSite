const { test, expect } = require('./fixtures');

const destination = 'https://rad-dad-songbook.jeffstory007.chatgpt.site/';

async function stubDestination(page) {
    await page.route(url => url.href.startsWith(destination), route => route.fulfill({
        contentType: 'text/html',
        body: '<title>Songbook destination</title>'
    }));
}

for (const javaScriptEnabled of [true, false]) {
    test.describe(javaScriptEnabled ? 'Songbook with JavaScript' : 'Songbook without JavaScript', () => {
        test.use({ javaScriptEnabled });

        for (const path of ['/songbook', '/songbook/']) {
            test(path + ' opens the public Songbook at its clean address', async ({ page }) => {
                await stubDestination(page);
                await page.goto(path + '?source=shortcut-test#example');
                await expect(page).toHaveURL(destination);
                await expect(page).toHaveTitle('Songbook destination');
            });

            test(path + ' keeps allowlisted campaigns and drops other parameters', async ({ page }) => {
                await stubDestination(page);
                await page.goto(path + '?utm_content=hero+spot&email=fan%40example.com&utm_source=ig&fbclid=abc&utm_campaign=rockin%26roll&utm_medium=social&utm_term=secret#the-middle');
                if (javaScriptEnabled) {
                    await expect.poll(() => page.url()).toContain('utm_source=ig');
                    const landed = new URL(page.url());
                    expect(landed.origin + landed.pathname).toBe(destination);
                    expect(landed.hash).toBe('');
                    expect(landed.searchParams.get('utm_source')).toBe('ig');
                    expect(landed.searchParams.get('utm_medium')).toBe('social');
                    expect(landed.searchParams.get('utm_campaign')).toBe('rockin&roll');
                    expect(landed.searchParams.get('utm_content')).toBe('hero spot');
                    expect(landed.search).not.toMatch(/email|fbclid|utm_term|fan@|the-middle/);
                } else {
                    await expect(page).toHaveURL(destination);
                }
                await expect(page).toHaveTitle('Songbook destination');
            });
        }
    });
}

test('the homepage links to the Songbook from the hero, covers, and footer', async ({ page }) => {
    await page.goto('/');
    const songbook = page.getByRole('link', { name: 'Songbook', exact: true });
    await expect(songbook).toHaveCount(3);
    for (const link of await songbook.all()) await expect(link).toHaveAttribute('href', 'songbook/');
    await expect(page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Songbook', exact: true })).toHaveCount(0);
    await expect(page.locator('.band-hero__note a[href="songbook/"]')).toHaveCount(1);
    await expect(page.locator('.covers-poster__paths a[href="songbook/"]')).toHaveCount(1);
    await expect(page.getByRole('navigation', { name: 'Footer navigation' }).getByRole('link', { name: 'Songbook', exact: true })).toHaveAttribute('href', 'songbook/');
});
