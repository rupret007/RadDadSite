const { test, expect } = require('./fixtures');

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

test('an unmatched draw keeps a previously playable card available', async ({ page }) => {
    await page.goto('/play/crapeights.html');
    await page.locator('#quickStartBtn').tap();
    // Arrange one ordinary match and an unplayable draw without duplicating cards.
    const id = await page.evaluate(() => {
        const hand = players[0].hand;
        const piles = [deck, discard, ...players.map(player => player.hand)];
        function put(target, index, predicate) {
            const source = piles.find(pile => pile.some(predicate));
            const at = source.findIndex(predicate);
            [target[index], source[at]] = [source[at], target[index]];
        }
        // The king of clubs sorts last, so an unmatched draw pushes it onto page two.
        put(discard, 0, card => card.rank === 'K' && card.suit === 'S');
        activeSuit = topCard().suit;
        put(hand, 0, card => card.rank === 'K' && card.suit === 'C');
        put(deck, deck.length - 1, card => !isPlayable(card));
        updateAll();
        return hand[0].id;
    });
    const match = page.locator('#playerHand [data-card-id="' + id + '"]');
    await expect(match).toBeVisible();
    await expect(match).toHaveClass(/\bplayable\b/);
    await page.locator('#drawBtn').tap();
    await expect(page.locator('#playerHand button')).toHaveCount(8);
    // Wait beyond the automatic pass delay for hands with no legal play.
    await page.waitForTimeout(650);
    await expect(page.locator('#turnText')).toHaveText('You', { timeout: 500 });
    await expect(page.locator('#passBtn')).toBeEnabled();
    // The phone hand shows seven cards per page. The card is still available;
    // reach its page through the pager the way a player does.
    const pager = page.getByRole('navigation', { name: 'Browse your hand' });
    await expect(pager).toContainText('1–7 / 8');
    await expect(match).toBeHidden();
    await pager.getByRole('button', { name: 'Next cards' }).tap();
    await expect(pager).toContainText('8–8 / 8');
    await expect(match).toBeVisible();
    await expect(match).toHaveClass(/\bplayable\b/);
    await match.tap();
    await page.locator('#playBtn').tap();
    await expect(match).toHaveCount(0);
});
