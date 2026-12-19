# Videos page — `/videos/`

## What this is

A dedicated Videos page at `videos/index.html`, built for Travis so the band
has one URL to point fans at for Rad Dad video content. It reuses the
existing site header, footer, fonts and stylesheets (`styles.css`,
`qr/styles.css`, `raddad.css`), and the existing `#live-video-dialog` +
`live-video.js` player — the same privacy-enhanced `youtube-nocookie.com`
embed used on the homepage and `/qr/`. No new video player was built.

## Editing the featured "Skullboy Rad Dad Show" slot

"Skullboy Rad Dad Show.mp4" has not been uploaded to YouTube yet, so the
featured slot at the top of `videos/index.html` (inside the
`#skullboy-rad-dad-show` section) is a plain placeholder `<div
class="video-card video-card--placeholder">`, not a link and not a fake
YouTube ID. All of its data lives in that one element — there is no separate
data file to keep in sync.

To publish it once the video is live on YouTube, follow the HTML comment
directly above the placeholder card in `videos/index.html`. In short:

1. Change the element from `<div>` to `<a>` with `href` set to the real
   `https://www.youtube.com/watch?v=...` URL, plus `target="_blank"
   rel="noopener noreferrer"` and `data-inline-video` (so it opens in the
   existing player, same as the other cards).
2. Swap the placeholder image box for a real thumbnail `<img>` using
   `https://img.youtube.com/vi/<ID>/maxresdefault.jpg` with the same
   `onerror` fallback to `hqdefault.jpg` used by every other card.
3. Remove the `video-card--placeholder` class and the "Coming soon" badge
   and label text.

## Videos included in the grid

The main grid (`#videos`) carries the six verified `@RadDadBand` videos:
the five Wildflower Festival covers already live on the homepage and `/qr/`
(Tomorrow's Another Day, All the Small Things, She, The Middle, Linoleum),
plus **On the Road Again** (Willie Nelson cover, `PAqeRnmo-eA`), which was
not yet linked anywhere on the site. All six use `data-inline-video` so they
open in the shared player; the direct `youtube.com/watch` link remains the
fallback for no-JS visits and modified clicks.

**`Gng_bGLtojI` ("I Will Follow You Into the Dark", Death Cab for Cutie
cover) was intentionally left out.** Its YouTube title credits it to "Jeff
Story | Acoustic", not the full band — it isn't a Rad Dad live performance.
Adding it to a "Rad Dad videos" grid without a lot of extra caveats risked
mislabeling it. It can be added later in its own clearly-separate "From Jeff
Story" section if wanted.

No video ID appears anywhere on this page except the six listed above and
the real YouTube channel URL. No `.mp4` file is referenced.

## Navigation decision: homepage nav still points to `#watch`

The task asked for the homepage's "Videos" nav link to point at `/videos/`
instead of `#watch`. That was tested directly and reverted:

`scripts/lib/production-artifact.mjs` (which this change must not touch)
builds the production artifact from a fixed allowlist, `CLIENT_SOURCE_PATHS`,
and `videos/index.html` is not on it. Its `validateLocalReferences()` check
also scans every allowlisted HTML/CSS file for local `href`/`src`
references and fails the build if one points outside the allowlist. Adding
*any* `href="videos/"` (or `href="../videos/"`) to `index.html` or
`qr/index.html` — nav, footer, anywhere — makes `npm run verify:production`
fail with "references a local file missing from the production artifact:
videos/index.html". This was confirmed by trying it.

The Playwright e2e suite would not have caught this: `scripts/serve-test.cjs`
serves the whole repo checkout, not `dist/client`, so a link to `/videos/`
"works" in e2e regardless of whether production would actually serve that
page. Passing e2e tests here is not evidence the link is safe to ship.

So: **the homepage and `/qr/` nav/footer are unchanged** — "Videos" still
points to `#watch`, and `tests/e2e/header-socials.spec.js` still asserts
that. `videos/index.html` itself is not allowlisted, so it is simply not
copied into `dist/client` yet; it exists in the repo but is not published.

### Follow-up once the publish allowlist can be updated

After PR #118 / the Apache cutover lands (or whenever someone is authorized
to edit the allowlist), a few small changes make the Videos page live and
linked:

0. Remove `videos` from the legacy source-only deny list in `.htaccess` and from
   the `exclude:` list in `_config.yml`. Both were added so the unpublished
   `videos/` root stays off the legacy Apache root mirror and legacy GitHub
   Pages, as `tests/unit/apache-guard.test.js` requires.
1. Add `'videos/index.html'` (and any new assets it references) to
   `CLIENT_SOURCE_PATHS` in `scripts/lib/production-artifact.mjs`.
2. In `index.html`'s primary nav, change the "Videos" link's `href` from
   `#watch` to `videos/` (one line), and optionally add a matching `<a
   href="videos/">Videos</a>` to the footer nav. Update
   `tests/e2e/header-socials.spec.js`'s assertion of `href="#watch"` to
   `href="videos/"` at the same time.

## Verification

`tests/unit/videos-page.test.js` (vitest, static HTML) checks the page
exists, the featured Skullboy slot is present and clearly labeled as a
placeholder (not a link, no YouTube ID), every linked/embedded YouTube ID on
the page is one of the verified `@RadDadBand` IDs, the channel CTA is
present, and no `.mp4` is referenced anywhere on the page.

`tests/e2e/videos.spec.js` (Playwright) checks the page loads, the primary
nav marks Videos current with `aria-current="page"`, the grid cards open the
existing shared player, and the homepage/`/qr/` nav is unchanged.
