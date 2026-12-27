/* Shared, progressive enhancement. All navigation and streaming links work without JavaScript. */
(function () {
    'use strict';
    let initialized = false;

    // A permission prompt may never settle. Release the UI even if the OS keeps waiting.
    async function copyWithDeadline(text) {
        let timer;
        try {
            await Promise.race([
                navigator.clipboard.writeText(text),
                new Promise((_, reject) => { timer = setTimeout(reject, 4000); })
            ]);
        } finally {
            clearTimeout(timer);
        }
    }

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
        // Chicago day boundaries fall on UTC hours, including on DST weekends.
        // Recompute from wall time after sleep. Never change a focused destination.
        let timer;
        function schedulePick() {
            clearTimeout(timer);
            if (document.hidden) return;
            choose();
            timer = setTimeout(schedulePick, 3600000 - Date.now() % 3600000);
        }
        pick.addEventListener('blur', () => setTimeout(choose, 0));
        window.addEventListener('pagehide', () => clearTimeout(timer));
        window.addEventListener('pageshow', schedulePick);
        document.addEventListener('visibilitychange', schedulePick);
        schedulePick();
    }

    function installSongNavigation(summary, titles) {
        const list = summary.closest('details');
        const songs = new Map();
        for (const link of list.querySelectorAll('nav a[href^="#"]')) {
            if (titles.has(link.hash.slice(1))) songs.set(link.hash, link);
        }
        // Only remember a catalog link for the lifetime of this document.
        let previous;
        function sync() {
            const current = songs.get(location.hash);
            const returning = location.hash === '#song-finder';
            if (returning) list.open = true;
            if (current) previous = current;
            for (const link of songs.values()) {
                if (link === current) link.setAttribute('aria-current', 'location');
                else link.removeAttribute('aria-current');
                const last = returning && link === previous;
                link.toggleAttribute('data-last-song', last);
                if (last) link.setAttribute('aria-description', 'Last visited song');
                else link.removeAttribute('aria-description');
            }
        }
        // A repeated fragment does not fire hashchange. Preserve the browser's
        // normal scrolling, history and modified-click behavior.
        document.addEventListener('click', event => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
                event.shiftKey || event.altKey || !event.target.closest?.('a[href="#song-finder"]')) return;
            list.open = true;
            summary.focus({ preventScroll: true });
        });
        list.addEventListener('keydown', event => {
            if (!list.open || event.key !== 'Escape' || event.isComposing || event.defaultPrevented) return;
            event.preventDefault();
            list.open = false;
            summary.focus();
        });
        window.addEventListener('hashchange', event => {
            sync();
            // History traversal can leave focus on the summary as the page
            // returns to another section. Only follow known music destinations.
            if (document.activeElement !== summary || !event.oldURL?.endsWith('#song-finder')) return;
            const destination = [...document.querySelectorAll('.music-paths a'), ...songs.values()]
                .find(link => link.hash === location.hash);
            if (destination) document.getElementById(destination.hash.slice(1))?.focus({ preventScroll: true });
        });
        window.addEventListener('pageshow', sync);
        sync();
    }

    // Only fixed catalog IDs are stored. No playback, invite URL or visit history.
    function setupPicks(titles) {
        const shelf = document.querySelector('[data-fan-picks]');
        const qrJump = document.querySelector('[data-qr-saved]');
        if (!shelf && !qrJump) return;
        const list = shelf?.querySelector('ul');
        const hint = shelf?.querySelector('[data-save-hint]');
        const emptyHint = hint?.textContent;
        const finder = document.getElementById('song-finder');
        const browse = document.createElement('a');
        browse.href = '#song-finder';
        browse.textContent = 'Browse covers';
        if (finder) installSongNavigation(finder, titles);
        const shortcut = document.querySelector('[data-saved-jump]');
        const prefix = 'rad-dad.picks.v1.';
        let saved = new Set();
        let pageOnlyEdits = false;
        const controls = [];
        const buttons = [];
        let temporary = false;

        let removed = null;
        let removalSource = null;
        const feedback = document.createElement('span');
        feedback.setAttribute('role', 'status');
        const undo = makeUndo();
        shelf?.insertBefore(feedback, list);

        function makeUndo() {
            const action = document.createElement('button');
            action.type = 'button';
            action.className = 'undo-song';
            action.textContent = 'Undo';
            action.hidden = true;
            return action;
        }

        function showUndo(action, id, fallback) {
            const visible = !!removed && removed === id;
            if (!visible && document.activeElement === action) fallback.focus();
            action.hidden = !visible;
            if (visible) action.setAttribute('aria-label', 'Undo removing ' + titles.get(id));
        }

        function restore(id, source) {
            if (!id || removed !== id) return;
            // A second tab may already have restored this song. Never toggle it off.
            setSaved(id, true);
            const target = source || controls.find(item => item.id === id).row.querySelector('a');
            target.focus();
            return temporary ? 'Restored on this page only. Storage unavailable.' : 'Restored to saved songs.';
        }

        undo.addEventListener('click', () => {
            const message = restore(removed);
            if (message) feedback.textContent = message;
        });

        function draw() {
            if (!removed) removalSource = null;
            // QR landings share the homepage library without duplicating its song list.
            if (qrJump) {
                for (const sync of buttons) sync();
                const hide = temporary || !saved.size;
                if (hide && document.activeElement === qrJump) {
                    document.querySelector('.song-link .save-song')?.focus();
                }
                qrJump.hidden = hide;
                qrJump.textContent = 'View saved songs (' + saved.size + ')';
                return;
            }
            // With no pending action, leave the first video card first in Watch.
            if (removed && !undo.isConnected) shelf.insertBefore(undo, list);
            showUndo(undo, removed, shelf);
            if (!removed) undo.remove();
            feedback.textContent = removed ? 'Removed ' + titles.get(removed) + '. ' : '';
            for (const item of controls) {
                const { id, row } = item;
                if (!saved.has(id) && row.contains(document.activeElement)) shelf.focus();
                if (!saved.has(id)) row.remove();
                else if (!row.isConnected) {
                    const next = controls.slice(controls.indexOf(item) + 1).find(other => other.row.isConnected);
                    list.insertBefore(row, next?.row || null);
                }
            }
            for (const sync of buttons) sync();
            list.hidden = !saved.size;
            // Keep first-visit tab order unchanged. Offer a way back after the last
            // removal or when a saved-songs bookmark opens in a different browser.
            if (!saved.size && finder && (removed || browse.isConnected ||
                location.hash === '#saved-songs' || document.activeElement === shelf || (shortcut && !shortcut.hidden))) {
                if (!browse.isConnected) list.after(browse);
            } else {
                if (document.activeElement === browse) shelf.focus();
                browse.remove();
            }
            if (shortcut) {
                if (!saved.size && document.activeElement === shortcut) shelf.focus();
                shortcut.hidden = !saved.size;
                shortcut.textContent = '★ Saved songs (' + saved.size + ')';
            }
            hint.textContent = temporary ? 'Storage unavailable. Changes last only on this page.'
                : saved.size ? 'Only in this browser. Select a song to jump to it.' : emptyHint;
        }

        function refresh(storageEvent) {
            // Retry interrupted reads on return, but never overwrite unsaved edits.
            if (pageOnlyEdits) return;
            try {
                // A same-origin frame can clear sessionStorage with the same
                // null key as a library clear. Only local changes retire Undo.
                if (storageEvent?.storageArea && storageEvent.storageArea !== localStorage) return;
                const snapshot = new Set();
                for (const id of titles.keys()) {
                    if (localStorage.getItem(prefix + id) === '1') snapshot.add(id);
                }
                saved = snapshot;
                temporary = false;
                if (saved.has(removed) || storageEvent?.key === null ||
                    storageEvent?.key === prefix + removed) removed = null;
            } catch { temporary = true; }
            draw();
        }

        function setSaved(id, add, source = null) {
            if (!titles.has(id)) return;
            removed = add ? null : id;
            removalSource = add ? null : source;
            if (add) saved.add(id);
            else saved.delete(id);
            if (!temporary) {
                try {
                    if (add) localStorage.setItem(prefix + id, '1');
                    else localStorage.removeItem(prefix + id);
                } catch { temporary = true; }
            }
            if (temporary) pageOnlyEdits = true;
            draw();
        }

        for (const [id, title] of titles) {
            const target = document.getElementById(id);
            if (!list || !target) continue;
            const row = document.createElement('li');
            const link = document.createElement('a');
            link.href = '#' + id;
            link.textContent = title;
            link.setAttribute('aria-label', 'Find ' + title + ' on this page');
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.textContent = 'Remove';
            remove.setAttribute('aria-label', 'Remove ' + title + ' from saved songs');
            remove.addEventListener('click', () => {
                setSaved(id, false);
                (list.querySelector('li:not([hidden]) a') ? undo : shelf).focus();
            });
            row.append(link, remove);
            controls.push({ id, row });
        }
        if (shelf) {
            shelf.tabIndex = -1;
            shelf.hidden = false;
            window.addEventListener('hashchange', () => {
                if (location.hash === '#saved-songs') draw();
            });
        }
        refresh();
        window.addEventListener('pageshow', refresh);
        window.addEventListener('storage', event => {
            if (pageOnlyEdits || (event.key !== null && !event.key.startsWith(prefix))) return;
            // Only invalidate Undo after a complete read. A blocked read
            // cannot tell us whether another tab actually restored the song.
            refresh(event);
        });
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) refresh();
        });

        function addSave(slot, current, inFinder = false) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'save-song';
            const note = document.createElement('span');
            note.setAttribute('aria-live', 'polite');
            note.className = 'save-note';
            const localUndo = makeUndo();
            localUndo.addEventListener('click', () => {
                const message = restore(current(), button);
                if (message) note.textContent = message;
            });
            function sync() {
                note.textContent = '';
                const id = current();
                showUndo(localUndo, removalSource === button ? id : null, button);
                button.hidden = !titles.has(id);
                if (button.hidden) return;
                const active = saved.has(id);
                button.textContent = active ? '★ Saved' : '☆ Save';
                button.setAttribute('aria-label', 'Save ' + titles.get(id) + (inFinder ? ' from song list' : ''));
                button.setAttribute('aria-pressed', String(active));
            }
            button.addEventListener('click', () => {
                const id = current();
                setSaved(id, !saved.has(id), button);
                note.textContent = temporary ? 'This page only. Storage unavailable.'
                    : (qrJump || inFinder) && saved.has(id) ? 'Saved in this browser.'
                    : saved.has(id) ? 'Saved in Videos.' : 'Removed from saved songs.';
            });
            slot.append(button, localUndo, note);
            sync();
            buttons.push(sync);
            const dialog = slot.closest('dialog');
            if (dialog) {
                new MutationObserver(sync).observe(dialog, { attributes: true, attributeFilter: ['open'] });
            }
        }

        // Keep the original destination and a separate toggle, including for external covers.
        for (const link of document.querySelectorAll('.song-finder nav a[href^="#"]')) {
            const id = link.hash.slice(1);
            if (!controls.some(item => item.id === id)) continue;
            const row = document.createElement('div');
            row.className = 'finder-track';
            link.replaceWith(row);
            row.append(link);
            addSave(row, () => id, true);
        }
        return addSave;
    }

    // Share only known, public song anchors. Invitation links, searches and
    // the visitor's current fragment never belong in the payload.
    function installSongLinks(root) {
        const titles = new Map([
            ['our-song', 'The Story Of Us'], ['the-middle', 'The Middle'],
            ['all-the-small-things', 'All the Small Things'], ['she', 'She']
        ]);
        installDailyPick(titles);
        // Direct YouTube covers can be saved and shared without adding them to the inline player rotation.
        titles.set('tomorrows-another-day', 'Tomorrow’s Another Day');
        titles.set('linoleum', 'Linoleum');
        const addSave = setupPicks(titles);
        for (const slot of document.querySelectorAll('[data-song-link]')) {
            const dialog = slot.closest('dialog');
            const clips = new Map([['iMrxzCQ7lVs', 'the-middle'], ['9Re_0wjIbfQ', 'all-the-small-things'], ['GCy4nHIqV5k', 'she']]);
            const current = () => {
                if (!dialog) return slot.dataset.songLink;
                const link = dialog.querySelector('[data-video-youtube]');
                return link && clips.get(new URL(link.href).searchParams.get('v'));
            };
            const label = dialog ? 'this live performance' : titles.get(current());
            const sharing = installPublicLink(slot, label, () => {
                const id = current();
                const qrCover = id === 'our-song' && slot.closest('.qr-page #song');
                if (!titles.has(id) || (!qrCover && !document.getElementById(id))) return;
                return { title: titles.get(id), url: root + '#' + id };
            });
            addSave?.(slot, current);
            dialog?.addEventListener('close', sharing.reset);
        }
    }

    function installPublicLink(slot, label, resolveLink, game = false) {
        const button = document.createElement('button');
        const status = document.createElement('span');
        const manual = document.createElement('input');
        const native = typeof navigator.share === 'function';
        let revision = 0;
        let copyTimer;
        button.type = 'button';
        button.textContent = native ? 'Share' : 'Copy link';
        if (game) button.textContent = native ? 'Share game' : 'Copy game link';
        const describe = name => {
            button.setAttribute('aria-label', button.textContent + (game ? ' · ' : native ? ' ' : ' to ') + name);
            manual.setAttribute('aria-label', 'Link to ' + name);
        };
        describe(label);
        status.setAttribute('aria-live', 'polite');
        manual.readOnly = true;
        manual.addEventListener('focus', () => manual.select());
        const reset = () => {
            revision++;
            clearTimeout(copyTimer);
            button.removeAttribute('aria-disabled');
            status.textContent = '';
            manual.hidden = true;
            manual.value = '';
        };
        reset();
        slot.append(button, status, manual);
        window.addEventListener('pagehide', reset);
        window.addEventListener('hashchange', reset);
        manual.addEventListener('keydown', event => {
            if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented) return;
            // Dismiss the field first, leaving a surrounding performance dialog open.
            event.preventDefault();
            event.stopPropagation();
            reset();
            button.focus();
        });
        button.addEventListener('click', async () => {
            if (button.getAttribute('aria-disabled') === 'true') return;
            const payload = resolveLink();
            if (!payload) return;
            const { title, url } = payload;
            reset();
            const token = revision;
            const focus = document.activeElement;
            button.setAttribute('aria-disabled', 'true');
            try {
                if (native) {
                    const data = { title: title + ' · Rad Dad', url };
                    // Unsupported payloads need a manual link, not a clipboard write.
                    if (typeof navigator.canShare === 'function' && !navigator.canShare(data)) {
                        throw new Error('Sharing unavailable');
                    }
                    await navigator.share(data);
                } else {
                    status.textContent = 'Copying link…';
                    // Some browsers leave clipboard permission pending indefinitely.
                    await Promise.race([
                        navigator.clipboard.writeText(url),
                        new Promise((_, reject) => {
                            copyTimer = setTimeout(() => reject(new Error('Copy pending')), 4000);
                        })
                    ]);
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
                if (revision === token) {
                    clearTimeout(copyTimer);
                    button.removeAttribute('aria-disabled');
                }
            }
        });
        return { reset, describe };
    }

    // Public dates are generated at publish time. Only time-sensitive controls need a clock.
    function installConcerts() {
        const list = document.querySelector('.gig-list');
        const news = document.querySelector('#show-news');
        const summary = news?.querySelector('p');
        const follow = summary?.textContent;
        const shortcut = document.createElement('a');
        const updates = document.querySelector('a[href="#show-news"], a[href="../#show-news"]');
        const fallback = news || updates;
        function focusUpdates() {
            fallback?.focus({ preventScroll: true });
            fallback?.scrollIntoView({ block: 'center' });
        }
        if (fallback) {
            const missing = document.createElement('strong');
            missing.textContent = 'That show is no longer listed.';
            function checkLink() {
                const id = location.hash.slice(1);
                const retired = /^concert-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && !document.getElementById(id);
                if (retired) summary?.before(missing);
                else missing.remove();
                if (retired || (id === 'gig-heading' && (!list || list.hidden))) focusUpdates();
            }
            // Let the rest of the page finish laying out before scrolling to a retired link.
            function initialLink() {
                if (document.activeElement === document.body) checkLink();
            }
            if (document.readyState === 'complete') queueMicrotask(initialLink);
            else window.addEventListener('load', initialLink, { once: true });
            window.addEventListener('hashchange', checkLink);
        }

        function updateNews(show) {
            if (!summary) return;
            if (!show) {
                if (summary.textContent !== follow) summary.textContent = follow;
                if (document.activeElement === shortcut) news.focus({ preventScroll: true });
                shortcut.remove();
                return;
            }
            const { card, phase, state } = show;
            const prefix = phase === 'cancelled' ? 'Cancelled' : phase === 'started' ? 'Set started' :
                state === 'rescheduled' ? 'New date' : 'Next show';
            const text = prefix + ' · ' + card.querySelector('time').textContent;
            if (summary.textContent !== text) summary.textContent = text;
            const label = phase === 'cancelled' ? 'View cancellation' : 'Show details';
            if (shortcut.textContent !== label) shortcut.textContent = label;
            if (shortcut.hash !== '#' + card.id) shortcut.href = '#' + card.id;
            if (!shortcut.isConnected) news.querySelector('div').after(shortcut);
        }

        if (!list) return;
        const archive = document.createElement('section');
        archive.className = 'page-shell gig-list';
        archive.hidden = true;
        const heading = document.createElement('h2');
        heading.textContent = 'Show history';
        archive.append(heading);
        const contactDates = document.querySelector('[data-contact-dates]');
        const jump = updates?.cloneNode(false);
        if (jump) {
            jump.href = '#gig-heading';
            jump.textContent = 'Live dates';
            if (updates.parentElement.matches('li')) {
                const item = document.createElement('li');
                item.append(jump);
                updates.parentElement.before(item);
            } else updates.before(jump);
        }
        const anchor = document.querySelector('#show-news')?.closest('section') || document.querySelector('.qr-follow');
        if (anchor) anchor.before(archive);
        else list.after(archive);

        const localDay = new Intl.DateTimeFormat('en-US', {
            timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit'
        });
        const shows = Array.from(list.querySelectorAll('[data-concert]'), card => {
            const copy = card.querySelector('[data-gig-copy]');
            const status = card.querySelector('[role="status"]');
            copy.hidden = false;
            let request = 0;
            const owners = new WeakMap();
            card.addEventListener('click', async event => {
                const button = event.target.closest('button[data-gig-copy], button[data-copy-address]');
                if (!button || button.hasAttribute('aria-disabled')) return;
                const address = button.hasAttribute('data-copy-address');
                const value = address ? button.dataset.copyAddress : copy.dataset.gigCopy;
                const focus = document.activeElement;
                const token = ++request;
                owners.set(button, token);
                button.setAttribute('aria-disabled', 'true');
                status.toggleAttribute('data-address-status', address);
                status.textContent = address ? 'Copying address…' : 'Copying show link…';
                try {
                    await copyWithDeadline(value);
                    if (token !== request || !button.isConnected) return;
                    status.textContent = address ? 'Address copied.' : 'Show link copied.';
                } catch {
                    if (token !== request || !button.isConnected) return;
                    const field = document.createElement('input');
                    field.readOnly = true;
                    field.value = value;
                    field.setAttribute('aria-label', (address ? 'Address' : 'Show link') + ' for ' + card.querySelector('h3').textContent);
                    field.addEventListener('focus', () => field.select());
                    field.addEventListener('keydown', key => {
                        if (key.key !== 'Escape') return;
                        key.preventDefault();
                        button.focus();
                        status.replaceChildren();
                    });
                    status.replaceChildren(address ? 'Select and copy the address. ' : 'Select and copy the show link. ', field);
                    if (document.activeElement === focus) field.focus();
                } finally {
                    if (owners.get(button) === token) button.removeAttribute('aria-disabled');
                }
            });
            return { card, start: Date.parse(card.dataset.start), end: Date.parse(card.dataset.end),
                state: card.dataset.status, template: card.querySelector('template'), copy,
                clearCopy() {
                    request++;
                    copy.removeAttribute('aria-disabled');
                    status.replaceChildren();
                } };
        });
        let timer;
        function refresh() {
            clearTimeout(timer);
            if (document.hidden) return;
            const now = Date.now();
            let next = 60000 - now % 60000;
            for (const show of shows) {
                const { card, start, end, state, template, copy } = show;
                const past = Number.isFinite(end) ? now >= end :
                    now >= start && localDay.format(now) !== localDay.format(start);
                const cancelled = state === 'cancelled';
                const upcoming = now < start;
                const phase = past ? 'past' : cancelled ? 'cancelled' : upcoming ? 'upcoming' : 'started';
                if (phase !== show.phase) {
                    const hadFocus = card.contains(document.activeElement);
                    if (past && show.phase !== undefined) show.clearCopy();
                    const setStarting = show.phase === 'upcoming' && phase === 'started';
                    show.phase = phase;
                    const label = card.querySelector('[data-gig-phase]');
                    label.textContent = cancelled ? 'Cancelled' : past ? 'Past show' :
                        upcoming ? (state === 'rescheduled' ? 'Rescheduled' : 'Upcoming') :
                        Number.isFinite(end) ? 'Set in progress' : 'Set started';
                    const admission = card.querySelector('[data-admission]');
                    if (admission) admission.hidden = past;
                    if (past) {
                        archive.hidden = false;
                        const older = Array.from(archive.querySelectorAll('[data-concert]'))
                            .find(other => Date.parse(other.dataset.start) < start);
                        archive.insertBefore(card, older || null);
                    } else if (card.parentElement !== list) {
                        const later = Array.from(list.querySelectorAll('[data-concert]'))
                            .find(other => Date.parse(other.dataset.start) > start);
                        list.insertBefore(card, later || null);
                    }
                    if (setStarting) {
                        // Fans may still be selecting the address or waiting on a clipboard request.
                        card.querySelector('.gig-actions details')?.remove();
                        card.querySelector('.gig-actions [download]')?.remove();
                    } else if (template) {
                        const addressStatus = card.querySelector('[data-address-status]');
                        if (addressStatus) addressStatus.textContent = '';
                        for (const el of card.querySelectorAll('.gig-actions a, .gig-actions details, [data-copy-address]')) el.remove();
                        if (!past) {
                            const actions = template.content.cloneNode(true);
                            if (!upcoming) {
                                actions.querySelector('details').remove();
                                actions.querySelector('[download]').remove();
                            } else {
                                actions.querySelector('details').addEventListener('toggle', refresh);
                            }
                            copy.before(actions);
                        }
                    }
                    if (hadFocus && !card.contains(document.activeElement)) card.focus({ preventScroll: true });
                }
                const counter = card.querySelector('details[open] [role="timer"]');
                if (counter) {
                    const seconds = Math.ceil((start - now) / 1000);
                    counter.textContent = Math.floor(seconds / 86400) + 'd ' + Math.floor(seconds / 3600) % 24 +
                        'h ' + Math.floor(seconds / 60) % 60 + 'm ' + seconds % 60 + 's';
                    next = 1000 - now % 1000;
                }
            }
            archive.hidden = !archive.querySelector('[data-concert]');
            const title = document.getElementById('gig-heading');
            const headingFocused = document.activeElement === title;
            list.hidden = !list.querySelector('[data-concert]');
            // A set without an end stays listed until Chicago midnight.
            // Prefer the latest active instant, even across a repeated hour.
            let active;
            for (const show of shows) {
                if (show.phase === 'started' && (!active || show.start > active.start)) active = show;
            }
            active ??= shows.find(show => show.phase === 'upcoming');
            updateNews(active || shows.find(show => show.phase === 'cancelled'));
            const label = active ? 'Live dates' : 'Show notices';
            if (title.textContent !== label) title.textContent = label;
            if (jump) {
                if (list.hidden && document.activeElement === jump) updates.focus({ preventScroll: true });
                (jump.closest('li') || jump).hidden = list.hidden;
                if (jump.textContent !== label) jump.textContent = label;
            }
            if (contactDates) {
                const target = list.hidden ? '#show-news' : '#gig-heading';
                const message = list.hidden ? 'Follow for show updates' : active ? 'See live dates' : 'See show notices';
                if (contactDates.hash !== target) contactDates.href = target;
                if (contactDates.textContent !== message) contactDates.textContent = message;
            }
            if (list.hidden && headingFocused) focusUpdates();
            if (!list.hidden) timer = setTimeout(refresh, next);
        }
        refresh();
        document.addEventListener('visibilitychange', refresh);
        window.addEventListener('pageshow', refresh);
        window.addEventListener('pagehide', () => clearTimeout(timer));
    }

    function installVenueKit() {
        const kit = document.querySelector('#press-kit');
        if (!kit) return;
        const status = kit.querySelector('[data-venue-status]');
        const field = kit.querySelector('textarea');
        let revision = 0;
        kit.querySelectorAll('[data-venue-copy]').forEach(button => {
            button.hidden = false;
            button.addEventListener('click', async () => {
                const current = ++revision;
                const triggerFocus = document.activeElement;
                const bio = button.dataset.venueCopy === 'bio';
                const value = bio ? kit.querySelector('[data-venue-bio]').textContent : 'https://raddadband.com/#press-kit';
                field.hidden = true;
                status.textContent = '';
                let timeout;
                try {
                    await Promise.race([
                        navigator.clipboard.writeText(value),
                        new Promise((_, reject) => { timeout = setTimeout(reject, 4000); })
                    ]);
                    if (current === revision) status.textContent = bio ? 'Bio copied.' : 'Press kit link copied.';
                } catch {
                    if (current !== revision) return;
                    field.value = value;
                    field.hidden = false;
                    status.textContent = bio ? 'Select and copy the bio below.' : 'Select and copy the link below.';
                    if (document.activeElement === triggerFocus && (triggerFocus === button || triggerFocus === document.body)) {
                        field.focus();
                        field.select();
                    }
                } finally {
                    clearTimeout(timeout);
                }
            });
        });
        const print = kit.querySelector('[data-venue-print]');
        if (typeof window.print !== 'function') return;
        print.hidden = false;
        const links = kit.querySelectorAll('a[href^="#"]');
        window.addEventListener('beforeprint', () => {
            if (!document.body.classList.contains('printing-kit') && !kit.matches(':target')) return;
            // A PDF treats this page's own URLs as internal jumps, but the sheet
            // omits those sections. Use the other public path to the same page.
            const home = document.querySelector('link[rel="canonical"]').href;
            const path = location.pathname === '/' ? 'index.html' : '';
            links.forEach(link => { link.href = home + path + link.hash; });
        });
        function restoreKit() {
            links.forEach(link => { link.setAttribute('href', link.hash); });
            document.body.classList.remove('printing-kit');
        }
        window.addEventListener('afterprint', restoreKit);
        print.addEventListener('click', () => {
            document.body.classList.add('printing-kit');
            try {
                window.print();
            } catch {
                restoreKit();
                status.textContent = 'Open the press kit link in your browser to print.';
            }
        });
    }

    function installBandCard() {
        const pass = document.querySelector('.band-pass');
        if (!pass) return;
        const link = pass.querySelector('[data-card-download]');
        const hint = pass.querySelector('[data-card-hint]');
        const summary = pass.querySelector('summary');
        const shortcut = document.querySelector('.band-card-link');
        shortcut?.addEventListener('click', event => {
            if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
            pass.open = true;
            summary.focus({ preventScroll: true });
        });

        // One local image per document. The browser releases its URL on unload.
        let requested = false;
        function prepare() {
            if (requested || !link || !hint || !('download' in link)) return;
            requested = true;
            try {
                const canvas = document.createElement('canvas');
                canvas.width = 888;
                canvas.height = 1152;
                const ctx = canvas.getContext('2d');
                if (!ctx || !window.Path2D || !canvas.toBlob || !URL.createObjectURL) return;
                ctx.fillStyle = '#fff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.fillStyle = '#101f2a';
                ctx.fillRect(0, 0, 888, 132);
                ctx.fillStyle = '#20baff';
                ctx.fillRect(0, 120, 888, 12);
                ctx.fillStyle = '#fff';
                ctx.textAlign = 'center';
                ctx.font = 'bold 66px sans-serif';
                ctx.fillText('Rad Dad', 444, 84);
                // The 37-unit artwork includes the quiet zone. Keep all edges on whole pixels.
                ctx.fillStyle = '#000';
                ctx.save();
                ctx.translate(0, 132);
                ctx.scale(24, 24);
                ctx.fill(new Path2D(pass.querySelector('svg path').getAttribute('d')));
                ctx.restore();
                ctx.font = 'bold 57px sans-serif';
                ctx.fillText('raddadband.com', 444, 1085);
                canvas.toBlob(blob => {
                    if (!blob || !blob.size) return;
                    try {
                        link.href = URL.createObjectURL(blob);
                    } catch { return; }
                    link.download = link.dataset.cardDownload;
                    link.hidden = false;
                    hint.textContent = 'If the image opens, use Share to save it.';
                }, 'image/png');
            } catch {
                // The visible code and address work even when canvas export is blocked.
            }
        }
        pass.addEventListener('toggle', () => {
            if (!pass.open) return;
            prepare();
            if (pass.getBoundingClientRect().bottom > window.innerHeight) {
                pass.scrollIntoView({ block: 'nearest', behavior: 'instant' });
            }
        });
        if (pass.open) prepare();
    }


    // Keep personal text out of page URLs and persistent DOM links.
    function draftLink(recipient, subject, body) {
        const fields = new URLSearchParams({ subject, body: body.replace(/\r?\n/g, '\r\n') });
        return 'mailto:' + recipient + '?' + fields.toString().replace(/\+/g, '%20');
    }

    function downloadDraft(text, status) {
        try {
            const file = new Blob([text], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(file);
            // Give the browser time to hand the file to its download manager.
            setTimeout(() => URL.revokeObjectURL(url), 60000);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'rad-dad-inquiry.txt';
            link.click();
            status.textContent = 'Check Downloads for your draft. Nothing was sent.';
        } catch {
            status.textContent = 'Download unavailable. Use Copy message instead.';
        }
    }

    // One pick for both bands. The catalog is optional and never starts a game.
    function installArcadePick() {
        const link = document.querySelector('[data-arcade-pick]');
        const catalog = document.querySelector('script[data-arcade-catalog]');
        if (!link || !catalog) return;
        if (!window.SuiteProgressCore) {
            catalog.addEventListener('load', installArcadePick, { once: true });
            return;
        }
        const core = window.SuiteProgressCore;
        const cycle = ['ta-stage', 'jack-win', 'tt-lines', 'eights-round', 'rush-distance',
            'rummy-gin', 'chess-finish', 'spades-contract', 'mania-clear'];
        const goals = cycle.map(id => core.GOALS.find(goal => goal.id === id));
        let dates;
        try {
            dates = new Intl.DateTimeFormat('en-US', {
                timeZone: 'America/Chicago', year: 'numeric', month: 'numeric', day: 'numeric'
            });
        } catch { return; }

        const panel = link.closest('.daily-feature');
        const cover = link.querySelector('img');
        cover.addEventListener('error', () => { cover.hidden = true; });
        let current;
        const sharing = document.body.hasAttribute('data-design-preview') ? null :
            installPublicLink(panel.querySelector('.daily-share'), '', () => current, true);

        let lastDay;
        function refresh(force = false) {
            if (document.hidden) return;
            const parts = Object.fromEntries(dates.formatToParts(new Date()).map(p => [p.type, p.value]));
            const day = Date.UTC(+parts.year, parts.month - 1, +parts.day) / 86400000;
            if (day !== lastDay && panel.contains(document.activeElement)) return;
            if (!force && day === lastDay) return;
            const changed = day !== lastDay;
            lastDay = day;
            const goal = goals[((day % cycle.length) + cycle.length) % cycle.length];
            const game = core.GAMES.find(item => item.id === goal?.game);
            if (!game) { link.hidden = true; return; }

            if (changed) {
                sharing?.reset();
                sharing?.describe(game.title);
                current = { title: game.title, url: 'https://raddadband.com/play/' + game.href };
                // Row order matches the Arcade preview atlas, independent of the daily cycle.
                const rows = ['turdanoid', 'turdtris', 'turdjack', 'crapeights', 'turdrummy',
                    'turdspades', 'turdomania', 'chess', 'turdrush'];
                cover.style.objectPosition = 'center ' + (rows.indexOf(game.id) * 12.5) + '%';
                cover.src = 'play/assets/arcade-previews.webp?v=b72091a4edd2ac77';
            }
            let saved;
            try {
                saved = core.parse(localStorage.getItem(core.KEY));
            } catch { /* Browser storage is optional. */ }
            link.href = 'play/' + game.href;
            link.querySelector('strong').textContent = game.title;
            link.querySelector('[data-pick-task]').textContent = goal.id === 'spades-contract'
                ? 'Make your team’s bid of one trick or more.' : goal.description;
            const best = saved?.progress[goal.id];
            const progress = best && goal.target ? ' · Best ' + best + '/' + goal.target : '';
            const badge = link.querySelector('[data-pick-badge]');
            badge.textContent = saved?.earned[goal.id]
                ? goal.title + ' badge earned here' : 'Badge goal · ' + goal.title + progress;
            badge.classList.toggle('earned', Boolean(saved?.earned[goal.id]));
            link.hidden = false;
        }
        const sync = () => refresh(true);
        panel.addEventListener('focusout', () => queueMicrotask(sync));
        window.addEventListener('pageshow', sync);
        window.addEventListener('storage', event => {
            if (event.key === core.KEY || event.key === null) sync();
        });
        document.addEventListener('visibilitychange', sync);
        window.setInterval(() => refresh(), 60000);
        refresh();
    }

    function start() {
        if (initialized) return;
        initialized = true;
        installArcadePick();
        installBandCard();
        installConcerts();
        installVenueKit();

        const message = document.querySelector('#booking-message');
        const copyMessage = document.querySelector('[data-copy-message]');
        const messageStatus = document.querySelector('[data-message-status]');
        if (message && copyMessage && messageStatus) {
            let revision = 0;
            const open = document.querySelector('[data-open-draft]');
            const download = document.querySelector('[data-download-draft]');
            const direct = document.querySelector('[data-analytics-action="booking-email-click"]');
            const recipient = 'rad.dad.band@gmail.com';
            const subject = 'Rad Dad booking';
            function openDraft(event) {
                event.preventDefault();
                revision++;
                const href = draftLink(recipient, subject, message.value);
                // Conservative handoff budget. Mail apps have different limits.
                if (href.length > 1800) {
                    message.closest('details').open = true;
                    messageStatus.textContent = 'Long message. Copy or download it to keep every line, then paste it into your email app.';
                    copyMessage.focus();
                    return;
                }
                const link = document.createElement('a');
                link.href = href;
                messageStatus.textContent = 'Send from your email app. If it didn’t open, use Copy message.';
                link.click();
            }
            direct?.addEventListener('click', event => {
                if (message.value.trim() && message.value !== message.defaultValue) openDraft(event);
            });
            if (open && download) {
                open.hidden = false;
                download.hidden = false;
                open.addEventListener('click', openDraft);
                download.addEventListener('click', () => {
                    revision++;
                    downloadDraft('To: ' + recipient + '\nSubject: ' + subject + '\n\n' + message.value, messageStatus);
                });
            }
            message.addEventListener('input', () => {
                revision++;
                messageStatus.textContent = '';
                copyMessage.disabled = !message.value.trim();
                if (open && download) open.disabled = download.disabled = copyMessage.disabled;
            });
            copyMessage.addEventListener('click', async () => {
                if (copyMessage.getAttribute('aria-disabled') === 'true') return;
                const attempt = ++revision;
                const focus = document.activeElement;
                const text = message.value;
                copyMessage.setAttribute('aria-disabled', 'true');
                messageStatus.textContent = '';
                let timer;
                try {
                    await Promise.race([
                        navigator.clipboard.writeText(text),
                        new Promise((_, reject) => { timer = setTimeout(reject, 4000); })
                    ]);
                    if (attempt === revision) messageStatus.textContent = 'Message copied. Paste it into your email app.';
                } catch {
                    if (attempt !== revision) return;
                    messageStatus.textContent = 'Copy the message by hand and paste it into your email app.';
                    if (document.activeElement === focus && !window.getSelection()?.toString()) {
                        message.focus();
                        message.select();
                    }
                } finally {
                    clearTimeout(timer);
                    copyMessage.removeAttribute('aria-disabled');
                }
            });
            copyMessage.hidden = false;
        }

        const address = document.querySelector('.booking-address .contact-email');
        const copyEmail = document.querySelector('[data-copy-booking]');
        const feedback = document.querySelector('[data-booking-feedback]');
        if (address && copyEmail && feedback) {
            // The public edge may replace the address with a temporary placeholder.
            const ready = () => /^[^@\s]+@[^@\s]+$/.test(address.textContent.trim());
            copyEmail.hidden = !ready();
            if (copyEmail.hidden) {
                const decoded = new MutationObserver(() => {
                    if (!ready()) return;
                    copyEmail.hidden = false;
                    decoded.disconnect();
                });
                decoded.observe(address, { childList: true, characterData: true, subtree: true });
            }
            let emailRequest = 0;
            window.addEventListener('pagehide', () => {
                emailRequest++;
                copyEmail.removeAttribute('aria-disabled');
                feedback.textContent = '';
            });
            copyEmail.addEventListener('click', async () => {
                if (!ready() || copyEmail.getAttribute('aria-disabled') === 'true') return;
                const focus = document.activeElement;
                copyEmail.setAttribute('aria-disabled', 'true');
                const request = ++emailRequest;
                feedback.textContent = 'Copying email…';
                try {
                    await copyWithDeadline(address.textContent.trim());
                    if (request !== emailRequest) return;
                    feedback.textContent = 'Email address copied.';
                } catch {
                    if (request !== emailRequest) return;
                    feedback.textContent = 'Select the address and copy it to your email app.';
                    if (document.activeElement === focus && !window.getSelection()?.toString()) {
                        const range = document.createRange();
                        range.selectNodeContents(address);
                        const selection = window.getSelection();
                        selection?.removeAllRanges();
                        selection?.addRange(range);
                    }
                } finally {
                    if (request === emailRequest) copyEmail.removeAttribute('aria-disabled');
                }
            });
        }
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
            const measured = header.getBoundingClientRect().height;
            if (document.body.classList.contains('qr-page')) {
                header.toggleAttribute('data-tall', measured > window.innerHeight * 0.4);
            }
            const sticky = window.getComputedStyle(header).position === 'sticky';
            const height = sticky ? Math.ceil(measured) : 0;
            const style = document.documentElement.style;
            if (style.getPropertyValue('--header-height') !== height + 'px') {
                style.setProperty('--header-height', height + 'px');
            }
        }
        if (header && 'ResizeObserver' in window) new ResizeObserver(measureHeader).observe(header);
        window.addEventListener('resize', measureHeader, { passive: true });
        measureHeader();

        // Reflect the section in view without changing the visitor's hash or focus.
        const main = document.querySelector('body.home-page > main');
        const nav = header?.querySelector('.site-nav');
        if (main && nav) {
            const links = new Map(Array.from(nav.querySelectorAll('a[href^="#"]'),
                link => [link.hash.slice(1), link]));
            const sections = Array.from(main.children).filter(node => node.tagName === 'SECTION');
            let current = null;
            let pending = false;
            const canObserve = 'ResizeObserver' in window;
            let bounds = null;
            let stickyHeight = 0;
            function updateLocation() {
                pending = false;
                const y = window.scrollY;
                // Reuse document coordinates while only the scroll position changes.
                if (!bounds || !canObserve) {
                    stickyHeight = getComputedStyle(header).position === 'sticky'
                        ? header.getBoundingClientRect().height : 0;
                    bounds = sections.map(node => {
                        const rect = node.getBoundingClientRect();
                        return { id: node.id, start: rect.top + y, end: rect.bottom + y };
                    });
                }
                const line = y + stickyHeight + 24;
                const section = bounds.find(item => item.start <= line && item.end > line);
                const id = section?.id === 'home' ? 'top' : section?.id;
                const next = links.get(id) || null;
                if (current === next) return;
                current?.removeAttribute('aria-current');
                next?.setAttribute('aria-current', 'location');
                current = next;
            }
            function scheduleLocation() {
                if (pending) return;
                pending = true;
                window.requestAnimationFrame(updateLocation);
            }
            function invalidateLocation() {
                bounds = null;
                scheduleLocation();
            }
            window.addEventListener('scroll', scheduleLocation, { passive: true });
            for (const event of ['resize', 'pageshow', 'hashchange']) {
                window.addEventListener(event, invalidateLocation);
            }
            if (canObserve) {
                const observer = new ResizeObserver(invalidateLocation);
                observer.observe(header);
                observer.observe(main);
                // Non-section siblings such as the song finder can also shift anchors.
                for (const child of main.children) observer.observe(child);
            }
            scheduleLocation();
        }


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
                status.textContent = 'Copying link…';
                await copyWithDeadline(bandUrl);
                if (request === generation) status.textContent = 'Band website copied.';
            } catch {
                if (request !== generation) return;
                status.textContent = 'Select the website address and copy it manually.';
                const urlField = fallback.querySelector('#band-share-url');
                if (urlField && document.activeElement === focusAtClick && !window.getSelection()?.toString()) {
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
