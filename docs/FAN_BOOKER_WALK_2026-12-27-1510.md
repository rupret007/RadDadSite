# Fan and booker walk, 2026-12-27, 15:10 session (simulated)

Simulated, read-only walk of the public pages on the local test server. Nothing was clicked, typed or submitted: no form, no message, no room. The fan used a 390x844 phone viewport with touch; the booker used a 1366x800 desktop viewport. Each person got a fresh browser context. This is a scripted browser, not a real person. External links were not opened; the walk stayed on the local server.

The walk is `tests/e2e/fan-booker-walk.spec.js`. It loads each page, reads the rendered result and prints the places each person got stuck, grouped by kind. The 12 px text limit is the walk's own threshold. It prints the first six small texts per person, not all of them.

## Rad Dad

Fan (phone, simulated), path `/` -> `/songbook/` -> `/qr/` -> `/tap/` -> `/nfc/` -> `/play/` -> `/play/hub.html` -> `/play/assets/chess/credits.html` -> `/404.html`:

1. `/`: text under 12 px on `/`, `/qr/`, `/tap/`, `/nfc/`, `/play/`, `/play/hub.html`. Reproduced. First six on the phone: `span` "LOUD" 11.2 px (decorative, `aria-hidden`), `span` "Holiday extra credit" 10.4 px, `small` "@RadDadBand (opens in a new tab)" 10.13 px (screen-reader text), `p` "Pop-punk staples..." 11.52 px, `p` "Rad Dad · DFW cover band" 11.68 px, `p` "Turn it up" 11.68 px. Not fixed.
2. `/`: no upcoming show. Every show date (2026-09-19, 2026-05-16, 2026-04-11) is before 2026-12-27. Reproduced. Not fixed: a content gap that needs real dates from the owner.

Booker (desktop, simulated), same pages:

1. `/`: text under 12 px on `/`, `/qr/`, `/tap/`, `/nfc/`, `/play/`, `/play/hub.html`. Reproduced. The worst one the booker reads was the header description "DFW cover band" next to the band name at 9.92 px, the smallest text on the site. **Fixed**: `.brand__text small` is now 0.75rem (12 px). Test: `tests/e2e/fan-booker-targets.spec.js`, "the header brand line is at least 12 px". It failed before the fix ("DFW cover band" is 9.92px, expected at least 12).
2. `/`: no upcoming show, as above. Reproduced. Not fixed.

Passed: `#press-kit` exists and is titled "Rad Dad"; `#contact` has a booking email with a subject and body and a `tel:` link; no control under 24 px, no control off screen, no control without a name, no unlabeled input, no link to a missing section, no link that goes nowhere, no id used twice, no label pointing at nothing, no image without `alt` or without width and height, no image that failed to load, no text cut off, no zoom block, no console error, no failed request and no dead local link on any page walked (30 local links checked).

`/songbook/` hands the reader to `https://rad-dad-songbook.jeffstory007.chatgpt.site/`. The walk stubs every other site, so that page was not read and is reported as a hand-off.

## Result

One stop was fixed: the header brand line on desktop, from 9.92 px to 12 px. In the 1366x800 screenshot both words read on one line in the header and the page is 1366 px wide in a 1366 px viewport. The change adds no decoration; none was removed.
