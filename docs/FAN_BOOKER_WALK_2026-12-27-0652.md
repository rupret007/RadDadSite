# Fan and booker walk, 2026-12-27, 06:5x session (simulated)

Simulated, read-only walk of the public pages on the local test server. Nothing was clicked, typed or submitted: no form, no message, no room. The fan used a 390x844 phone viewport with touch; the booker used a 1366x800 desktop viewport. Each person got a fresh browser context. This is a scripted browser, not a real person. External links were not opened; the walk stayed on the local server.

The walk is `tests/e2e/fan-booker-walk.spec.js`. It loads each page, reads the rendered result and prints the places each person got stuck, grouped by kind. The 12 px text limit is the walk's own threshold. It prints the first six small texts per person, not all of them.

## Rad Dad

Fan (phone, simulated), path `/` -> `/songbook/` -> `/qr/` -> `/tap/` -> `/nfc/` -> `/play/` -> `/play/hub.html` -> `/play/assets/chess/credits.html` -> `/404.html`:

1. `/`: text under 12 px on `/`, `/qr/`, `/tap/`, `/nfc/`, `/play/`, `/play/hub.html`. Reproduced. The worst one the fan reads was the status on every show card ("Past show") at 9.92 px. **Fixed**: `.show-status` is now 0.75rem (12 px). Test: `tests/e2e/fan-booker-targets.spec.js`, "the show card status is at least 12 px on a phone". Not fixed: the other small labels (10.08 to 11.68 px), which are short labels that still read.
2. `/`: no upcoming show. Every show date (2026-09-19, 2026-05-16, 2026-04-11) is before 2026-12-27. Reproduced. Not fixed: a content gap that needs real dates from the owner.

Booker (desktop, simulated), same pages:

1. Text under 12 px, as above (smallest 9.92 px in the footer brand line). Reproduced. Not fixed.
2. `/`: no upcoming show, as above. Reproduced. Not fixed.

Passed: `#press-kit` exists and is titled "Rad Dad"; `#contact` has a booking email with a subject and body and a `tel:` link; no control under 24 px, no control without a name, no unlabeled input, no image without `alt` or without width and height, no console error, no failed request and no dead local link on any page walked (30 local links checked).

## Result

One stop was fixed on Rad Dad: the show card status text. Its test failed before the fix ("PAST SHOW is 9.92px", expected at least 12) and passes after it. The page is still 390 px wide in a 390 px viewport.
