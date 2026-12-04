const { test, expect } = require('./fixtures');

const destination = 'https://rad-dad-songbook.jeffstory007.chatgpt.site/';

for (const javaScriptEnabled of [true, false]) {
    test.describe(javaScriptEnabled ? 'Songbook with JavaScript' : 'Songbook without JavaScript', () => {
        test.use({ javaScriptEnabled });

        for (const path of ['/songbook', '/songbook/']) {
            test(path + ' opens the public Songbook at its clean address', async ({ page }) => {
                await page.route(destination + '**', route => route.fulfill({
                    contentType: 'text/html',
                    body: '<title>Songbook destination</title>'
                }));

                await page.goto(path + '?source=shortcut-test#example');
                await expect(page).toHaveURL(destination);
                await expect(page).toHaveTitle('Songbook destination');
            });
        }
    });
}
