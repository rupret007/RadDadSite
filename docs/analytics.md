# Rad Dad analytics

## What to measure

Use the private [Rad Dad dashboard](https://raddad.goatcounter.com/) for both
`https://raddadband.com` and `https://www.raddadband.com`. Facebook and YouTube
can land visitors on the www host. Both HTTPS origins report the same page
paths. Navigation between them produces no external referral.

| Question | Measurement | Interpretation |
| --- | --- | --- |
| How many tagged arrivals? | Pageviews for the landing path and campaign | Count visits to the site separately from impressions and link taps. |
| Did visitors explore the band? | `wildflower-*`, `music-link-click`, `songbook-open` | These measure link or player interactions. They cannot prove someone finished a song. |
| Did visitors play? | `arcade-open`, `hangout-open` | Entry clicks include the QR and home pages. The rules link is excluded. |
| Did visitors try to book? | `booking-nav`, then `booking-email-click`, `booking-call-click` or `booking-inquiry-submit` | An attempt does not establish a confirmed booking. |
| How long was the page visible? | `engagement-{home,qr,arcade}-{30,120,300}s` | Each threshold fires once per page load. Background time is excluded. |

The collector sends one pageview on first visibility and one event per action
name per document. A reload starts another document. An Arcade hub redirect
leaves counting to its destination. A direct visit to the static Songbook page
can count an open. The redirect skips that event when either Rad Dad origin
is the referrer because the original page counts the click. A missing referrer
can limit deduplication. The legacy Apache redirect for untagged Songbook
requests can bypass the static page entirely.

## Build and release boundaries

The repository variable [RAD_DAD_GOATCOUNTER_SITE](https://github.com/rupret007/RadDadSite/settings/variables/actions)
holds the public code `raddad`. The build generates
`https://raddad.goatcounter.com/count`. Keep both Stalemate codes out of this
setting. The build rejects `stalemate` and `stalemateband`.

The homepage, QR page, Arcade games, and Songbook shortcut checked in on
`main` already include `https://raddad.goatcounter.com/count`. That is what
the live source mirror (`https://raddadband.com` and `https://www.raddadband.com`)
loads before the gated production package is deployed. Each of those pages
carries one collector. The legacy Arcade hub and the chess credits page do
not.

The production build keeps that single collector when the variable is
`raddad`. Another allowed site code replaces the endpoint and the Arcade
`connect-src` allowance. It does not add a second script. An unset variable
and the separate Sites build strip the collector, so a normal branch artifact
stays untracked. A design preview strips it too. A repository setting cannot
change HTML that is already being served. Check the
[production runbook](production-deployment.md) before any release.

To check locally in a clean checkout with Node 24, run the following commands.
These tests intercept analytics and never require a dashboard password.

```sh
npm ci
npm run test:unit -- tests/unit/site-analytics.test.js tests/unit/site-analytics-build.test.js tests/unit/songbook-redirect.test.js tests/unit/production-artifact.test.js tests/unit/preview-artifact.test.js
RAD_DAD_GOATCOUNTER_SITE=raddad npm run build:production
npm run verify:production -- --expected-sha "$(git rev-parse HEAD)"
```

The build creates local files under `dist/client`. It does not authorize a
deployment. Leave the variable unset in a local build to check the disabled
path. The GitHub variable can be cleared for a **future** untracked package.
Changing it cannot disable an existing release on its own.

## Attribution and privacy

For a bio link, use a URL such as
`https://raddadband.com/?utm_source=instagram&utm_medium=bio&utm_campaign=rd_bio`.
Use a distinct source for Facebook or YouTube. The example is a test convention,
not a claim about the live bios.

Use the first valid value per key for `utm_source`, `utm_medium`,
`utm_campaign` and `utm_content`, in that order. Add the fragment last. Other
parameters and fragments stay out of the collector and the Songbook destination.
The parser rejects malformed encoding, blank labels, decoded values longer than
128 characters, controls, `@`, `://` and leading `//`. Use short campaign labels
without personal data. These filters cannot recognize every possible identifier.
Keep the landing and inline Songbook parsers aligned.

Preview domains, HTTP, unrelated subdomains, framed pages, automated browsers,
Global Privacy Control and Do Not Track suppress collection. Analytics can also
be blocked locally. Only an external public referrer origin is eligible for
pageview reporting. No private path, query or fragment is required.

## After an approved deployment

1. Inspect the HTML for both hostnames on the home, QR and Arcade pages. Confirm
   a single tracker with the Rad Dad endpoint. Check that the Songbook shortcut
   still opens its intended destination.
2. In a consenting browser, use a clearly labeled test campaign or wait for
   normal visits. Verify one pageview with canonical path and the expected
   campaign in the Rad Dad dashboard. Keep test visits out of campaign totals.
3. Check that an internal host change creates no self-referral. Confirm one
   event for a repeated booking tap, no count on the legacy hub shell and no
   collection with privacy opt-out enabled.
4. If counts are missing, confirm the page includes one Rad Dad collector,
   check the dashboard date range and review browser blocking before changing
   a site code. The source mirror and a package built with `raddad` use the
   same endpoint.
