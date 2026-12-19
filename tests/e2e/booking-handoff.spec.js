const { test, expect } = require('./fixtures');
const { readFile } = require('node:fs/promises');

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });

test('booking keeps edited draft, long Unicode and header-like text local', async ({ page }) => {
    const leaks = [];
    page.on('request', request => {
        if ((request.url() + request.postData()).includes('DemoVenue')) leaks.push(request.method());
    });
    await page.goto('/#contact');
    await page.evaluate(() => {
        window.drafts = [];
        const click = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () {
            if (this.protocol === 'mailto:') window.drafts.push(this.href);
            else click.call(this);
        };
        document.addEventListener('click', event => {
            const a = event.target.closest('a[href^="mailto:"]');
            if (a && !event.defaultPrevented) {
                event.preventDefault();
                window.drafts.push(a.href);
            }
        });
    });
    const summary = page.locator('.booking-draft summary');
    await summary.click();
    const direct = page.locator('[data-analytics-action="booking-email-click"]');
    const message = page.locator('#booking-message');
    const status = page.locator('[data-message-status]');
    const ending = '';
    const open = page.getByRole('button', { name: 'Open email draft' });
    const download = page.locator('[data-download-draft]');
    const text = 'DemoVenue &bcc=ignored? #50% + café\n第二行 🎶';
    await message.fill(text);
    await open.press('Enter');
    const draft = new URL(await page.evaluate(() => window.drafts[0]));
    expect(draft.protocol).toBe('mailto:');
    expect(draft.pathname).toBe('rad.dad.band@gmail.com');
    expect([...draft.searchParams.entries()]).toEqual([
        ['subject', 'Rad Dad booking'], ['body', (text + ending).replaceAll('\n', '\r\n')]
    ]);
    const long = text + '🎶'.repeat(200);
    await message.fill(long);
    await summary.click();
    await direct.click();
    await expect(status).toContainText('keep every line');
    expect(await page.evaluate(() => window.drafts.length)).toBe(1);
    expect((await download.boundingBox()).height).toBeGreaterThanOrEqual(44);
    const pending = page.waitForEvent('download');
    await download.click();
    const file = await pending;
    expect(file.suggestedFilename()).toBe('rad-dad-inquiry.txt');
    expect(await readFile(await file.path(), 'utf8')).toBe('To: rad.dad.band@gmail.com\nSubject: Rad Dad booking\n\n' + long + ending);
    await expect(message).toHaveValue(long);
    await message.fill('DemoVenue revised');
    await expect(status).toBeEmpty();
    await direct.click();
    const revised = new URL(await page.evaluate(() => window.drafts[1]));
    expect(revised.searchParams.get('body')).toBe(('DemoVenue revised' + ending).replaceAll('\n', '\r\n'));
    expect(await page.evaluate(() => [location.href, JSON.stringify(localStorage), JSON.stringify(sessionStorage)].join(' '))).not.toContain('DemoVenue');
    expect(leaks).toEqual([]);
});
