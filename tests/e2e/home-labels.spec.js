const { brandVisibleWords } = require('../helpers/brand-name');
const { test, expect } = require('./fixtures');

test.use({ viewport: { width: 390, height: 844 } });

async function homeLabelIssues(page) {
    return page.evaluate(() => {
        const norm = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        const hidden = (el) => el.closest('[hidden], [aria-hidden="true"]')
            || getComputedStyle(el).display === 'none'
            || getComputedStyle(el).visibility === 'hidden';
        const visibleText = (el) => {
            const parts = [];
            const walk = (node) => {
                if (node.nodeType === Node.TEXT_NODE) {
                    parts.push(node.textContent);
                    return;
                }
                if (node.nodeType !== Node.ELEMENT_NODE) return;
                if (node.getAttribute('aria-hidden') === 'true' || node.hasAttribute('hidden')) return;
                const style = getComputedStyle(node);
                if (style.display === 'none' || style.visibility === 'hidden') return;
                for (const child of node.childNodes) walk(child);
            };
            walk(el);
            return parts.join(' ').replace(/\s+/g, ' ').trim();
        };
        const missingHref = [];
        const mismatches = [];
        for (const el of document.querySelectorAll('a, button')) {
            if (el.tagName === 'A' && !el.getAttribute('href')) {
                missingHref.push(el.outerHTML.slice(0, 180));
            }
            if (hidden(el)) continue;
            const visible = visibleText(el);
            if (!visible) continue;
            const labelledBy = (el.getAttribute('aria-labelledby') || '')
                .split(/\s+/)
                .filter(Boolean)
                .map((id) => document.getElementById(id)?.innerText || '')
                .join(' ');
            const accessible = el.getAttribute('aria-label') || labelledBy || visible;
            const visibleNorm = norm(visible);
            const accessibleNorm = norm(accessible);
            // Label in Name: the visible words must appear in the name as one
            // unbroken phrase, so "Rad Dad home DFW cover band" cannot pass for
            // a logo that shows "Rad Dad DFW cover band".
            if (visibleNorm && !accessibleNorm.includes(visibleNorm)) {
                mismatches.push({ visible, accessible });
            }
        }
        return { missingHref, mismatches };
    });
}

for (const path of ['/', '/qr/']) {
    test(`${path} every link has an address`, async ({ page }) => {
        await page.goto(path);
        const issues = await homeLabelIssues(page);
        expect(issues.missingHref, 'links without an address').toEqual([]);
    });

    test(`${path} logo home link contains its visible words as one phrase`, async ({ page }) => {
        // The tagline beside the logo is hidden on phones, so use a desktop width.
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto(path);
        const brand = await page.evaluate(() => {
            const el = document.querySelector('a.brand');
            const visible = [...el.querySelectorAll('strong, small')]
                .filter((node) => getComputedStyle(node).display !== 'none')
                .map((node) => node.textContent)
                .join(' ');
            return { visible, name: el.getAttribute('aria-label') };
        });
        const norm = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        expect(brand.visible).toBe(brandVisibleWords);
        expect(norm(brand.name), 'logo name must contain its visible words unbroken').toContain(norm(brand.visible));
    });

    test(`${path} accessible names contain the visible words in order`, async ({ page }) => {
        await page.goto(path);
        if (path === '/') await expect(page.locator('[data-arcade-pick]')).toBeVisible();
        const issues = await homeLabelIssues(page);
        expect(issues.mismatches, 'accessible names missing visible words in order').toEqual([]);
    });
}
