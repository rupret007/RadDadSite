# Fan and booker walk, 2026-12-27, 10:59 session (simulated)

Simulated, read-only walk of the public pages on the local test server. Nothing was clicked, typed or submitted: no form, no message, no room. The fan used a 390x844 phone viewport with touch; the booker used a 1366x800 desktop viewport. Each person got a fresh browser context. This is a scripted browser, not a real person. External links were not opened; the walk stayed on the local server.

The walk is `tests/e2e/fan-booker-walk.spec.js`. It loads each page, reads the rendered result and prints the places each person got stuck, grouped by kind. This session added checks the walk did not have: links to a section that is not on the page, links that go nowhere, an id used twice, labels pointing at nothing, images from this site that did not load, text cut off by its own box, a viewport tag that blocks zoom, and a missing `lang`, title or `h1`. The 12 px text limit is the walk's own threshold. It prints the first six small texts per person, not all of them.

## Rad Dad

Fan (phone, simulated), path `/` -> `/songbook/` -> `/qr/` -> `/tap/` -> `/nfc/` -> `/play/` -> `/play/hub.html` -> `/play/assets/chess/credits.html` -> `/404.html`:

1. `/`: text under 12 px on `/`, `/qr/`, `/tap/`, `/nfc/`, `/play/`, `/play/hub.html`. Reproduced. The worst one the fan reads was the "Amazon Music" listen link on the cover card at 11.52 px. **Fixed**: `.song-desk__actions a` is now 0.75rem (12 px). Test: `tests/e2e/fan-booker-targets.spec.js`, "the listen links are at least 12 px on a phone". Not fixed: the other small labels (10.4 to 11.84 px).
2. `/`: no upcoming show. Every show date (2026-09-19, 2026-05-16, 2026-04-11) is before 2026-12-27. Reproduced. Not fixed: a content gap that needs real dates from the owner.

Booker (desktop, simulated), same pages:

1. Text under 12 px, as above (smallest 9.92 px in the footer brand line). Reproduced. Not fixed.
2. `/`: no upcoming show, as above. Reproduced. Not fixed.

Passed: `#press-kit` exists and is titled "Rad Dad"; `#contact` has a booking email with a subject and body and a `tel:` link; no control under 24 px, no control off screen, no control without a name, no unlabeled input, no link to a missing section, no link that goes nowhere, no id used twice, no label pointing at nothing, no image without `alt` or without width and height, no image that failed to load, no text cut off, no zoom block, no console error, no failed request and no dead local link on any page walked (30 local links checked).

`/songbook/` hands the reader to `https://rad-dad-songbook.jeffstory007.chatgpt.site/`. The walk stubs every other site, so that page was not read. An earlier run of the walk scanned the stub and reported a missing `lang`, title and `h1` for `/songbook/`; that was the stub, not the songbook, and the walk now reports the hand-off instead.

## Result

One stop was fixed on Rad Dad: the listen link text. Its test failed before the fix ("AMAZON MUSIC ... is 11.52px", expected at least 12) and passes after it. In a 390x844 screenshot the link reads at 12 px and the page is 390 px wide in a 390 px viewport (no sideways scroll). The change adds no decoration; none was removed.
