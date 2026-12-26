# Fan and booker walk, 2026-12-26 (simulated)

Simulated, read-only walk of the public pages on the local test server. Nothing was sent or submitted: no form, no message, no room. The fan used a 390x844 phone viewport with touch; the booker used a 1366x800 desktop viewport. This is a scripted browser, not a real person.

This note continues `FAN_BOOKER_WALK_2026-12-25.md`. Only the steps named below were run on 2026-12-26; anything marked "not re-run" comes from the 2026-12-25 walk and was not checked again.

## Rad Dad

Fan (phone, simulated), path `/`:

1. `/` find the next show: the three show cards are dated 2026-09-19, 2026-05-16 and 2026-04-11, all before 2026-12-26, so there is no upcoming show to find. Reproduced. This is a content gap and was not changed.
2. `/` September 19 show card: the "The Fault Lines" link was 95x21 px. Reproduced. **Fixed** in `styles.css`: links in a show card body are now at least 24 px tall (90x24 after the fix). Test: `tests/e2e/fan-booker-targets.spec.js`.
3. Not re-run: `/songbook/`, `/qr/`, `/play/`, the song-finder jump and the first listen/watch control.
4. Not re-run: the 18x18 px chess mode radio inputs from the 2026-12-25 walk. Not fixed; the label around each radio is large, so a tap still lands.

Booker (desktop, simulated), path `/` -> `#contact` -> `#press-kit`:

1. `/` find the next show: no upcoming date, same as the fan. Reproduced.
2. Passed on the homepage: `#press-kit` exists, both "View band press kit" and "Press kit for venues" point at it, and the booking email link carries a subject and a body.
3. Not re-run: the press kit contents, "Copy bio", the phone number and the section jumps.

## Result

One stop was fixed: the show card link tap target. It has a test that failed before the fix (height 21, expected at least 24) and passes after it. The other stops are recorded as found.
