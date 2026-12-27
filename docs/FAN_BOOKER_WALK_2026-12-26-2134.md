# Fan and booker walk, 2026-12-26, 21:34 session (simulated)

Simulated, read-only walk of the public pages on the local test server (`http://127.0.0.1:4317`). Nothing was sent or submitted: no form, no message, no room. The fan used a 390x844 phone viewport with touch; the booker used a 1366x800 desktop viewport. Each person got a fresh browser context. This is a scripted browser, not a real person.

This note continues `FAN_BOOKER_WALK_2026-12-26.md`. Only the steps named below were run in this session; anything from an earlier note that is not named here was not checked again.

## Rad Dad

Fan (phone, simulated), path `/` -> `/songbook/` -> `/qr/` -> `/play/` -> `/play/assets/chess/credits.html`:

1. `/` find the next show: the three show cards are dated 2026-09-19, 2026-05-16 and 2026-04-11 and each is labeled "Past show", so there is no upcoming show to find. Reproduced. Not fixed: this is a content gap and needs real dates from the owner. The section says "Past shows 2026" and offers "Follow Rad Dad for new dates", so the fan is not left guessing.
2. `/play/assets/chess/credits.html`: the 17 credit links were 22 px high. Reproduced. **Fixed** in that page's stylesheet: links are now at least 24 px tall. Test: `tests/e2e/fan-booker-targets.spec.js`, "chess credits links are at least 24x24 px on a phone".
3. `/` first watch control: the featured card in `#watch` (358x333 px) opens the YouTube video in a new tab instead of the inline player. Not counted as a stop: it is a link to the video and it opens.

Passed: the hero video card opens the inline player ("The Middle") with a 46x46 px close button, and the close button closes it; the song finder opens and its 6 links resolve; no control or link on `/`, `/songbook/`, `/qr/`, `/play/`, `/nfc/` or `/tap/` is under 24 px in either direction; no sideways scrolling; no console errors; no failed requests; every in-page link resolves.

Booker (desktop, simulated), path `/` -> `#contact` -> `#press-kit` -> `/play/assets/chess/credits.html`:

1. `/` find the next show: no upcoming date, same as the fan. Reproduced. Not fixed.
2. `/play/assets/chess/credits.html`: the credit links were 22 px high at 1366x800 too. Same fix as above.

Passed: `#press-kit` exists and holds the short bio and the lineup; both "View band press kit" and "Press kit for venues" point at it; "Copy bio", "Copy press kit link" and "Print / Save PDF" are present; the booking email link carries a subject and a body; the phone link is `tel:+12146970584`.

## Result

One stop was fixed: the chess credits link tap target on Rad Dad. It has a test that failed before the fix (height 22, expected at least 24) and passes after it. Stalemate's copy of the same page was fixed earlier today; Rad Dad's copy had not been, which is why it reproduced here.

The other stops are recorded as found. The worst one on this site, no upcoming show, is a content gap that only the owner can close.
