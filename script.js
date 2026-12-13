/* Shared, progressive enhancement. All navigation and streaming links work without JavaScript. */
(function () {
    'use strict';
    let initialized = false;

    // Use the band's calendar day, including weekends when the clocks change.
    // No visit history, auto-play or third-party request is needed to pick a song.
    function installDailyPick(titles) {
        // No extra link in the reading order until it has a title and a destination.
        const slot = document.querySelector('[data-pick-template]');
        const pick = slot?.content?.querySelector('[data-daily-pick]')?.cloneNode(true);
        if (!pick) return;
        const choices = [...titles].filter(([id]) => document.getElementById(id)?.matches('.video-card'));
        if (choices.length < 2) return;
        let dates;
        try {
            dates = new Intl.DateTimeFormat('en-US', {
                timeZone: 'America/Chicago', year: 'numeric', month: 'numeric', day: 'numeric'
            });
        } catch { return; }
        function choose() {
            if (document.hidden || document.activeElement === pick) return;
            const fields = Object.fromEntries(dates.formatToParts(new Date()).map(part => [part.type, part.value]));
            const day = Date.UTC(+fields.year, fields.month - 1, +fields.day) / 86400000;
            const [id, title] = choices[((day % choices.length) + choices.length) % choices.length];
            if (pick.hash === '#' + id) return;
            pick.href = '#' + id;
            pick.querySelector('strong').textContent = title;
            if (slot.isConnected) slot.replaceWith(pick);
        }
        choose();
        window.addEventListener('pageshow', choose);
        document.addEventListener('visibilitychange', choose);
    }

    // Share only known, public song anchors. Invitation links, searches and
    // the visitor's current fragment never belong in the payload.
    function installSongLinks(root) {
        const titles = new Map([
            ['our-song', 'The Story Of Us'], ['the-middle', 'The Middle'],
            ['all-the-small-things', 'All the Small Things'], ['she', 'She']
        ]);
        installDailyPick(titles);
        for (const slot of document.querySelectorAll('[data-song-link]')) {
            const dialog = slot.closest('dialog');
            const clips = new Map([['iMrxzCQ7lVs', 'the-middle'], ['9Re_0wjIbfQ', 'all-the-small-things'], ['GCy4nHIqV5k', 'she']]);
            const current = () => {
                if (!dialog) return slot.dataset.songLink;
                const link = dialog.querySelector('[data-video-youtube]');
                return link && clips.get(new URL(link.href).searchParams.get('v'));
            };
            const label = dialog ? 'this live performance' : titles.get(current());
            const button = document.createElement('button');
            const status = document.createElement('span');
            const manual = document.createElement('input');
            const native = typeof navigator.share === 'function';
            let revision = 0;
            button.type = 'button';
            button.textContent = native ? 'Share' : 'Copy link';
            button.setAttribute('aria-label', button.textContent + (native ? ' ' : ' to ') + label);
            status.setAttribute('aria-live', 'polite');
            manual.readOnly = true;
            manual.setAttribute('aria-label', 'Link to ' + label);
            manual.addEventListener('focus', () => manual.select());
            const reset = () => {
                revision++;
                button.removeAttribute('aria-disabled');
                status.textContent = '';
                manual.hidden = true;
                manual.value = '';
            };
            reset();
            slot.append(button, status, manual);
            window.addEventListener('pagehide', reset);
            dialog?.addEventListener('close', reset);
            button.addEventListener('click', async () => {
                if (button.getAttribute('aria-disabled') === 'true') return;
                const id = current();
                if (!titles.has(id) || !document.getElementById(id)) return;
                const url = root + '#' + id;
                reset();
                const token = revision;
                const focus = document.activeElement;
                button.setAttribute('aria-disabled', 'true');
                try {
                    if (native) await navigator.share({ title: titles.get(id) + ' · Rad Dad', url });
                    else {
                        await navigator.clipboard.writeText(url);
                        if (revision === token) status.textContent = 'Link copied.';
                    }
                } catch (error) {
                    if (token !== revision || (native && error?.name === 'AbortError')) return;
                    status.textContent = 'Select and copy the link.';
                    manual.value = url;
                    manual.hidden = false;
                    if (document.activeElement === focus) {
                        manual.focus();
                        manual.select();
                    }
                } finally {
                    if (revision === token) button.removeAttribute('aria-disabled');
                }
            });
        }
    }

    function start() {
        if (initialized) return;
        initialized = true;
        const fonts = document.querySelector('[data-optional-fonts]');
        if (fonts?.sheet) fonts.media = 'all';
        else fonts?.addEventListener('load', () => { fonts.media = 'all'; }, { once: true });
        const logo = document.getElementById('logo');
        function showLogoFallback() {
            logo.hidden = true;
            const brand = logo.closest('.brand');
            if (brand && !brand.querySelector('.logo-fallback')) {
                const fallback = document.createElement('span');
                fallback.className = 'logo-fallback';
                fallback.textContent = 'RAD DAD';
                brand.prepend(fallback);
            }
        }
        if (logo) {
            logo.addEventListener('error', showLogoFallback);
            if (logo.complete && logo.naturalWidth === 0) showLogoFallback();
        }

        const header = document.querySelector('.site-header');
        function measureHeader() {
            if (!header) return;
            // A header that scrolls away must not reserve space above a song or a booking link.
            const sticky = window.getComputedStyle(header).position === 'sticky';
            const height = sticky ? Math.ceil(header.getBoundingClientRect().height) : 0;
            const style = document.documentElement.style;
            if (style.getPropertyValue('--header-height') !== height + 'px') {
                style.setProperty('--header-height', height + 'px');
            }
        }
        if (header && 'ResizeObserver' in window) new ResizeObserver(measureHeader).observe(header);
        window.addEventListener('resize', measureHeader, { passive: true });
        measureHeader();

        document.querySelectorAll('[data-load-preview]').forEach((button) => {
            const host = button.parentElement;
            const template = host.querySelector('template[data-preview-template]');
            const source = template?.content.querySelector('iframe');
            if (!source) return;
            const initialLabel = button.textContent;
            const status = document.createElement('p');
            status.id = `music-preview-status-${[...document.querySelectorAll('[data-load-preview]')].indexOf(button)}`;
            status.setAttribute('role', 'status');
            status.hidden = true;
            const close = document.createElement('button');
            close.type = 'button';
            close.className = button.className;
            close.textContent = 'Close preview';
            close.hidden = true;
            const controls = document.createElement('div');
            controls.className = 'song-desk__preview-controls';
            button.before(controls);
            controls.append(button, close);
            controls.after(status);
            button.setAttribute('aria-describedby', status.id);
            let frame = null;
            let attempt = null;
            function retire() {
                if (!attempt) return;
                clearTimeout(attempt.timer);
                attempt.frame.removeEventListener('load', attempt.onLoad);
                attempt.frame.removeEventListener('error', attempt.onError);
                attempt = null;
            }
            function reset() {
                retire();
                frame?.remove();
                frame = null;
                close.hidden = true;
                status.hidden = true;
                status.textContent = '';
                button.textContent = initialLabel;
                button.removeAttribute('aria-disabled');
                host.removeAttribute('aria-busy');
            }
            close.addEventListener('click', () => {
                reset();
                button.focus({ preventScroll: true });
            });
            button.hidden = false;
            button.addEventListener('click', () => {
                if (attempt) return;
                frame?.remove();
                frame = source.cloneNode(false);
                frame.removeAttribute('src');
                frame.loading = 'eager';
                const current = { frame, timer: null, onLoad: null, onError: null };
                attempt = current;
                function settle(message, stop = false) {
                    if (attempt !== current) return;
                    retire();
                    if (stop) { frame.remove(); frame = null; }
                    button.textContent = 'Reload player';
                    button.removeAttribute('aria-disabled');
                    host.removeAttribute('aria-busy');
                    status.textContent = message;
                }
                // A cross-origin iframe load cannot establish playable media.
                current.onLoad = () => settle('If the player does not play, reload it or use the streaming links.');
                current.onError = () => settle('The embedded player could not be opened. Reload it or use the streaming links.', true);
                frame.addEventListener('load', current.onLoad);
                frame.addEventListener('error', current.onError);
                current.timer = setTimeout(() => settle('The embedded player is taking longer than expected. Reload it or use the streaming links.', true), 10000);
                close.hidden = false;
                status.hidden = false;
                status.textContent = 'Opening the player. You can also use the streaming links.';
                host.setAttribute('aria-busy', 'true');
                // Retain keyboard focus without allowing overlapping requests.
                button.textContent = 'Opening…';
                button.setAttribute('aria-disabled', 'true');
                frame.src = source.getAttribute('src');
                host.append(frame);
            });
            host.closest('.song-desk')?.querySelectorAll('.song-desk__actions a').forEach(link => {
                link.addEventListener('click', event => {
                    // A regular activation hands playback over to the streaming tab.
                    if (frame && event.button === 0 && !event.altKey && !event.ctrlKey
                        && !event.metaKey && !event.shiftKey) reset();
                });
            });
            window.addEventListener('pagehide', reset);
        });

        // The separate design-review build shares its own root, without query strings/fragments.
        const share = document.querySelector('[data-share-band]');
        const status = document.querySelector('[data-share-status]');
        const fallback = document.querySelector('[data-share-fallback]');
        const copy = document.querySelector('[data-copy-band]');
        if (!share || !status || !fallback || !copy) return;
        const preview = document.body.hasAttribute('data-design-preview');
        const bandUrl = preview ? new URL(document.body.classList.contains('qr-page') ? '../' : './', window.location.href).href : 'https://raddadband.com/';
        if (preview) {
            share.textContent = 'Share this preview';
            const input = document.getElementById('band-share-url');
            if (input) input.value = bandUrl;
        }
        if (!preview) installSongLinks(bandUrl);
        let busy = false;
        let generation = 0;
        share.hidden = false;
        const showFallback = () => { fallback.hidden = false; status.textContent = 'Copy the band website below.'; };
        const setBusy = (value) => {
            busy = value;
            share.setAttribute('aria-disabled', String(value));
            copy.setAttribute('aria-disabled', String(value));
        };
        share.addEventListener('click', async () => {
            if (busy) return;
            if (typeof navigator.share !== 'function') { showFallback(); return; }
            setBusy(true);
            const request = ++generation;
            status.textContent = '';
            try {
                await navigator.share({ title: 'Rad Dad | DFW Cover Band', text: 'Pop-punk, punk and alternative covers from Dallas–Fort Worth.', url: bandUrl });
                if (request === generation) status.textContent = 'Sharing options closed.';
            } catch (error) {
                if (request !== generation) return;
                if (error?.name === 'AbortError') {
                    // AbortError is cancel or no share targets; never copy for the user.
                    fallback.hidden = false;
                    status.textContent = 'Sharing canceled or unavailable.';
                } else showFallback();
            } finally {
                if (request === generation) setBusy(false);
            }
        });
        copy.addEventListener('click', async () => {
            if (busy) return;
            const focusAtClick = document.activeElement;
            setBusy(true);
            const request = ++generation;
            try {
                if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
                await navigator.clipboard.writeText(bandUrl);
                if (request === generation) status.textContent = 'Band website copied.';
            } catch {
                if (request !== generation) return;
                status.textContent = 'Select the website address and copy it manually.';
                const urlField = fallback.querySelector('#band-share-url');
                if (urlField && document.activeElement === focusAtClick) {
                    urlField.focus();
                    urlField.select();
                    status.textContent = 'Copy the selected website address manually.';
                }
            } finally {
                if (request === generation) setBusy(false);
            }
        });
        window.addEventListener('pagehide', () => {
            generation += 1;
            setBusy(false);
            status.textContent = '';
        });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
}());
