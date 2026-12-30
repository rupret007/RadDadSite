const { test, expect } = require('./fixtures');

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

test('rapidly double-tapping one playable card consumes exactly one move', async ({ page }) => {
    // Freeze the table's timers so the AI seats cannot take their 760 ms turns between the
    // taps and the state read. The clock only moves where this test asks it to.
    await page.clock.install({ time: new Date('2026-12-04T20:00:00Z') });
    await page.clock.pauseAt(new Date('2026-12-04T20:00:01Z'));
    await page.goto('/play/crapeights.html');
    await page.locator('#quickStartBtn').tap();
    await expect(page.locator('#playerHand button')).toHaveCount(7);

    const before = await page.evaluate(() => ({
        hand: players[0].hand.length,
        discard: discard.length,
        plays: historyLog.filter(line => line.includes('You played')).length,
        currentPlayer
    }));
    expect(before).toEqual({ hand: 7, discard: 1, plays: 0, currentPlayer: 0 });

    // Tap a card a player can actually reach on the phone: shown on the hand's current page,
    // playable, and free of turn effects. A 2, J or Q would move the turn marker past the next
    // seat and an 8 opens the suit chooser, so none of them can prove a one-seat hand-off.
    let id = null;
    for (let attempt = 0; id === null && attempt < 3; attempt++) {
        id = await page.evaluate(() => {
            const hand = players[0].hand;
            const handEl = document.getElementById('playerHand');
            const plain = (card) => isPlayable(card) && !cardEffect(card);
            const shown = (card) => {
                const el = handEl.querySelector(`[data-card-id="${card.id}"]`);
                return !!el && !el.hidden;
            };
            let card = hand.find(candidate => plain(candidate) && shown(candidate));
            if (!card) {
                // Put a matching effect-free card in the fan without duplicating any card.
                const piles = [deck, ...players.map(player => player.hand)];
                const source = piles.find(pile => pile.some(plain));
                const at = source.findIndex(plain);
                [hand[0], source[at]] = [source[at], hand[0]];
                updateAll();
                card = hand.find(candidate => plain(candidate) && shown(candidate));
            }
            return card ? card.id : null;
        });
        if (id === null) await page.getByRole('button', { name: 'Next cards' }).tap();
    }
    expect(id).not.toBeNull();

    const card = page.locator(`#playerHand [data-card-id="${id}"]`);
    await expect(card).toBeVisible();
    const box = await card.boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);

    // Exactly one card left the hand and entered the discard on the human's one move,
    // and the turn passed to the next seat, which has not acted yet.
    await expect(page.locator('#playerHand button')).toHaveCount(6);
    await expect(card).toHaveCount(0);
    const afterDoubleTap = await page.evaluate(() => ({
        hand: players[0].hand.length,
        discard: discard.length,
        plays: historyLog.filter(line => line.includes('You played')).length,
        currentPlayer
    }));
    expect(afterDoubleTap).toEqual({ hand: 6, discard: 2, plays: 1, currentPlayer: 1 });
    await expect(page.locator('#statusText')).toContainText('You played');

    // Turn progression continues normally: let the AI seats take their turns one timer at a
    // time until it is the human's turn again.
    await expect.poll(async () => {
        await page.clock.runFor(800);
        return page.evaluate(() => currentPlayer);
    }, { timeout: 12000 }).toBe(0);

    // Still exactly one human move. Every logged play put its card on the discard, and only a
    // draw-two aimed at the human can change the hand size, by the two cards it adds.
    const afterRoundTrip = await page.evaluate(() => ({
        humanTurn: isHumanTurn(),
        hand: players[0].hand.length,
        plays: historyLog.filter(line => line.includes('You played')).length,
        discard: discard.length,
        loggedPlays: historyLog.filter(line => line.includes(' played ')).length,
        humanDrawTwos: historyLog.filter(line => line.includes('You draws ')).length
    }));
    expect(afterRoundTrip.humanTurn).toBe(true);
    expect(afterRoundTrip.plays).toBe(1);
    expect(afterRoundTrip.discard).toBe(1 + afterRoundTrip.loggedPlays);
    expect(afterRoundTrip.hand).toBe(6 + 2 * afterRoundTrip.humanDrawTwos);
});
