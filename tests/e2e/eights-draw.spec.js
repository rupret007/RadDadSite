const { test, expect } = require('./fixtures');

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

test('an unmatched draw keeps a previously playable card available', async ({ page }) => {
    await page.goto('/play/crapeights.html');
    await page.locator('#quickStartBtn').tap();
    // Arrange one ordinary match and an unplayable draw without duplicating cards.
    const id = await page.evaluate(() => {
        const hand = players[0].hand;
        const piles = [deck, ...players.map(player => player.hand)];
        function put(target, index, predicate) {
            const source = piles.find(pile => pile.some(predicate));
            const at = source.findIndex(predicate);
            [target[index], source[at]] = [source[at], target[index]];
        }
        put(hand, 0, card => isPlayable(card) && card.rank !== '8');
        put(deck, deck.length - 1, card => !isPlayable(card));
        updateAll();
        return hand[0].id;
    });
    await page.locator('#drawBtn').tap();
    await expect(page.locator('#playerHand button')).toHaveCount(8);
    // Wait beyond the automatic pass delay for hands with no legal play.
    await page.waitForTimeout(650);
    await expect(page.locator('#turnText')).toHaveText('You', { timeout: 500 });
    await expect(page.locator('#passBtn')).toBeEnabled();
    const match = page.locator('#playerHand [data-card-id="' + id + '"]');
    // The phone hand shows one page of cards at a time and sorts by suit, so a
    // random deal can leave the match on a page the player is not looking at.
    // Browse to it through the pager, as a player would, instead of assuming
    // it is on the first page.
    const pager = page.getByRole('navigation', { name: 'Browse your hand' });
    const previous = pager.getByRole('button', { name: 'Previous cards' });
    const next = pager.getByRole('button', { name: 'Next cards' });
    const cards = await page.locator('#playerHand button').count();
    for (let step = 0; step < cards && await previous.isEnabled(); step++) await previous.tap();
    for (let step = 0; step < cards && await match.isHidden(); step++) await next.tap();
    await expect(match).toBeVisible();
    await match.tap();
    await page.locator('#playBtn').tap();
    await expect(match).toHaveCount(0);
});
