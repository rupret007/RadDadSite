# Fan and booker walk, 2026-12-27, 01:5x session (simulated)

Simulated, read-only walk of the public pages on the local test server. Nothing was clicked, typed or submitted: no form, no message, no room. The fan used a 390x844 phone viewport with touch; the booker used a 1366x800 desktop viewport. Each person got a fresh browser context. This is a scripted browser, not a real person. External links were not opened; the walk stayed on the local server.

The walk is `tests/e2e/fan-booker-walk.spec.js`. It loads each page, reads the rendered result and prints the places each person got stuck, grouped by kind. The limits below (12 px text, 24 px targets) are the walk's own thresholds.

## Rad Dad

Fan (phone, simulated), path `/` -> `/songbook/` -> `/qr/` -> `/tap/` -> `/nfc/` -> `/play/` -> `/play/hub.html` -> `/play/assets/chess/credits.html` -> `/404.html`:

1. `/play/assets/chess/credits.html`: the page was 425 px wide in a 390 px viewport, so the reader scrolled sideways to finish the sentence with the 40-character commit hash. Reproduced. **Fixed**: `overflow-wrap:anywhere` on the page body. Test: `tests/e2e/fan-booker-targets.spec.js`, "the chess credits page does not scroll sideways on a phone".
2. `/`: no upcoming show. Every show date (2026-09-19, 2026-05-16, 2026-04-11) is before 2026-12-27. Reproduced. Not fixed: a content gap that needs real dates from the owner. The cards are labeled "Past show".
3. Text under 12 px on `/`, `/qr/`, `/tap/`, `/nfc/`, `/play/`, `/play/hub.html`: the smallest is 9.92 px ("DFW cover band" in the footer). Reproduced. Not fixed: short labels that still read; below the fixed stop in severity.

Booker (desktop, simulated), same pages:

1. `/play/assets/chess/credits.html`: the same sideways scroll reproduced at 1366x800 for a narrow window only; the page fits at that width, so the booker was not stuck. Not counted.
2. `/`: no upcoming show, as above. Reproduced. Not fixed.
3. Text under 12 px, as above. Reproduced. Not fixed.

Passed: `#press-kit` exists and is titled "Rad Dad"; `#contact` has a booking email with a subject and body and a `tel:` link; no control under 24 px, no control without a name, no unlabeled input, no image without `alt`, no console error, no failed request and no dead local link on any page walked (30 local links checked).

## Result

One stop was fixed: the chess credits sideways scroll. Its test failed before the fix (page 425px wide in a 390px viewport, expected at most 390) and passes after it.
