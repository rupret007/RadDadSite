(function initializeRadDadLiveVideo(global) {
    'use strict';

    const document = global.document;
    for (const image of document.querySelectorAll('img[data-festival-fallback]')) {
        const recoverPreview = () => {
            const phoneSource = image.parentElement.querySelector('source');
            if (phoneSource) {
                phoneSource.remove();
                image.src = image.src.replace('/maxresdefault.jpg', '/hqdefault.jpg');
                return;
            }
            image.removeEventListener('error', recoverPreview);
            image.alt = 'Wildflower Arts & Music Festival poster';
            image.src = image.dataset.festivalFallback;
        };
        image.addEventListener('error', recoverPreview);
        if (image.complete && !image.naturalWidth) recoverPreview();
    }

    const liveVideoDialog = document.querySelector('#live-video-dialog');
    let liveVideoFrame = liveVideoDialog?.querySelector('[data-video-frame]');
    const liveVideoFrameTemplate = liveVideoFrame?.cloneNode(false);
    const liveVideoTitle = liveVideoDialog?.querySelector('#live-video-title');
    const eyebrow = liveVideoDialog?.querySelector('.video-dialog__header span');
    const defaultEyebrow = eyebrow?.textContent;
    let refreshMedleyName;
    const medley = document.querySelector('#christmas');
    if (medley) {
        const poster = medley.querySelector('img');
        if (poster) {
            const recoverPoster = () => {
                if (poster.src.endsWith('/maxresdefault.jpg')) {
                    poster.src = poster.src.replace('/maxresdefault.jpg', '/hqdefault.jpg');
                }
            };
            poster.addEventListener('error', recoverPoster);
            if (poster.complete && !poster.naturalWidth) recoverPoster();
        }
        // The public link is static. The date only decorates an approved release.
        const centralYear = new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'America/Chicago' });
        const refreshTrim = () => {
            const holiday = centralYear.format(new Date()) === '2026';
            if (medley.classList.contains('is-holiday') === holiday) return;
            medley.classList.toggle('is-holiday', holiday);
            refreshMedleyName?.();
        };
        refreshTrim();
        global.addEventListener('pageshow', refreshTrim);
        document.addEventListener('visibilitychange', refreshTrim);
    }
    const liveVideoContext = liveVideoDialog?.querySelector('[data-video-context]');
    const liveVideoLink = liveVideoDialog?.querySelector('[data-video-youtube]');
    const liveVideoClose = liveVideoDialog?.querySelector('[data-video-close]');
    const liveVideoStatus = liveVideoDialog?.querySelector('[data-video-status]');
    const liveVideoRetry = liveVideoDialog?.querySelector('[data-video-retry]');
    const OPENING_DEADLINE_MS = 10_000;
    let liveVideoTrigger = null;
    let selectedVideo = null;
    let openingAttempt = null;
    let backdropPress = false;

    let playerMessage = '';
    let interrupted = false;

    function showPlayerStatus() {
        if (!selectedVideo || !liveVideoStatus) return;
        // A cross-origin load after a disconnect may be a browser error page.
        // Keep the original player and let the listener decide whether to retry.
        if (global.navigator.onLine === false) interrupted = true;
        liveVideoStatus.textContent = global.navigator.onLine === false
            ? (openingAttempt ? 'You may be offline. Still trying to open the video.'
                : 'You may be offline. If the video won’t play, reconnect and choose Try again.')
            : interrupted && !openingAttempt
                ? 'Connection may be back. If the video stopped, choose Try again or watch on YouTube.'
                : playerMessage;
    }
    global.addEventListener('offline', showPlayerStatus);
    global.addEventListener('online', showPlayerStatus);

    function isPlainPrimaryClick(event) {
        return event.button === 0
            && !event.metaKey
            && !event.ctrlKey
            && !event.shiftKey
            && !event.altKey;
    }

    function getYouTubeVideo(card) {
        try {
            const watchUrl = new URL(card.href, global.location.href);
            const isYouTube = watchUrl.protocol === 'https:'
                && ['www.youtube.com', 'youtube.com'].includes(watchUrl.hostname)
                && watchUrl.pathname === '/watch';
            const videoId = watchUrl.searchParams.get('v');

            if (!isYouTube || !/^[A-Za-z0-9_-]{11}$/.test(videoId || '')) return null;

            const title = card.querySelector('figcaption strong, .hero-performance__caption strong')?.textContent?.trim();
            const context = card.querySelector('figcaption > span, .hero-performance__caption > span')?.textContent?.trim();
            if (!title || !context) return null;

            return {
                lyric: card.hasAttribute('data-medley'),
                context,
                embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`,
                title,
                watchUrl: watchUrl.href
            };
        } catch {
            return null;
        }
    }

    function retireOpeningAttempt() {
        if (!openingAttempt) return;
        const retired = openingAttempt;
        openingAttempt = null;
        global.clearTimeout(retired.timer);
        retired.frame.removeEventListener('load', retired.onLoad);
        retired.frame.removeEventListener('error', retired.onError);
        liveVideoLink.removeEventListener('focusout', retired.cancelFocusReturn);
    }

    function beginOpeningAttempt(video) {
        retireOpeningAttempt();
        const previousFrame = liveVideoFrame;
        const frame = liveVideoFrameTemplate.cloneNode(false);
        if (frame.sandbox?.supports?.('allow-presentation')) frame.sandbox.add('allow-presentation');
        frame.removeAttribute('src');
        // The visitor has explicitly chosen Play or Retry.
        frame.setAttribute('loading', 'eager');
        frame.title = video.lyric ? video.title + " — animated lyric video" : `Watch Rad Dad perform ${video.title}`;
        let returnRetryFocus = false;
        const cancelFocusReturn = () => { returnRetryFocus = false; };
        const attempt = { frame, timer: null, onLoad: null, onError: null, cancelFocusReturn };
        interrupted = false;
        openingAttempt = attempt;
        liveVideoFrame = frame;
        if (document.activeElement === liveVideoRetry) {
            liveVideoLink.focus({ preventScroll: true });
            returnRetryFocus = document.activeElement === liveVideoLink;
            if (returnRetryFocus) liveVideoLink.addEventListener('focusout', cancelFocusReturn, { once: true });
        }
        liveVideoRetry.disabled = true;
        playerMessage = 'Opening this video. You can also watch it on YouTube.';
        showPlayerStatus();

        function settle(message, stopPlayback = false) {
            if (openingAttempt !== attempt || selectedVideo !== video
                || liveVideoFrame !== frame || !liveVideoDialog.open) return;
            retireOpeningAttempt();
            // A timed-out navigation must not begin autoplay after the fan has
            // already been offered a manual retry or a different watch path.
            if (stopPlayback) frame.removeAttribute('src');
            playerMessage = message;
            showPlayerStatus();
            liveVideoRetry.disabled = false;
            if (returnRetryFocus && document.activeElement === liveVideoLink) {
                liveVideoRetry.focus({ preventScroll: true });
            }
        }

        attempt.onLoad = () => settle(
            'Use the player controls to start the video. If it does not play, try again or watch on YouTube.'
        );
        attempt.onError = () => settle(
            'The embedded player could not be opened here. Try again, or watch this video on YouTube.', true
        );
        frame.addEventListener('load', attempt.onLoad);
        frame.addEventListener('error', attempt.onError);
        attempt.timer = global.setTimeout(() => settle(
            'The embedded player is taking longer than expected. Try again, or watch this video on YouTube.', true
        ), OPENING_DEADLINE_MS);

        // A fresh element keeps a late load/error from an old navigation from
        // settling this attempt. A frame load is not proof of playable media.
        frame.src = video.embedUrl;
        previousFrame.replaceWith(frame);
        previousFrame.removeAttribute('src');
    }

    function resetLiveVideo() {
        backdropPress = false;
        retireOpeningAttempt();
        selectedVideo = null;
        // Unload the player before clearing its URL. Removing src on an
        // attached cross-origin frame starts a second navigation on close.
        // Reuse the inert element for history restoration and the next play.
        if (liveVideoFrame?.hasAttribute('src')) {
            const slot = document.createComment('video');
            liveVideoFrame.replaceWith(slot);
            liveVideoFrame.removeAttribute('src');
            slot.replaceWith(liveVideoFrame);
        }
        if (liveVideoStatus) liveVideoStatus.textContent = '';
        if (liveVideoRetry) liveVideoRetry.disabled = true;
        document.documentElement.classList.remove('has-video-dialog');

        if (liveVideoTrigger) {
            liveVideoTrigger.focus({ preventScroll: true });
            liveVideoTrigger = null;
        }
    }

    // The name repeats what the card shows, in source form. innerText would
    // add CSS capitals and aria-hidden decoration such as the play glyph,
    // which a screen reader would then read out as symbols.
    function visibleWords(root) {
        const parts = [];
        const collect = (node) => {
            if (node.nodeType === global.Node.TEXT_NODE) {
                parts.push(node.textContent);
                return;
            }
            if (node.nodeType !== global.Node.ELEMENT_NODE) return;
            if (node.matches('[aria-hidden="true"], [hidden], .sr-only')) return;
            const style = global.getComputedStyle(node);
            if (style.display === 'none' || style.visibility === 'hidden') return;
            for (const child of node.childNodes) collect(child);
        };
        collect(root);
        return parts.join(' ').replace(/\s+/g, ' ').trim();
    }

    function showInPageAction(action, text) {
        // The trailing glyph is decoration; hiding it keeps it out of the name.
        action.textContent = `${text} `;
        const glyph = document.createElement('span');
        glyph.setAttribute('aria-hidden', 'true');
        glyph.textContent = '▶';
        action.append(glyph);
    }

    function canOpenInlineVideo() {
        return liveVideoDialog && liveVideoFrame && liveVideoTitle
            && liveVideoContext && liveVideoLink && liveVideoStatus
            && liveVideoRetry && liveVideoFrameTemplate
            && typeof liveVideoDialog.showModal === 'function';
    }

    document.querySelectorAll('[data-inline-video]').forEach((card) => {
        const initialVideo = getYouTubeVideo(card);
        // Keep the HTML's YouTube name until its in-page action is available.
        // The href and target remain intact for no-JS and modified clicks.
        if (initialVideo && canOpenInlineVideo()) {
            // The featured hero repeats a clip from the grid; give it its own
            // name so assistive technology can tell the two actions apart.
            const featured = card.matches('.hero-performance');
            const action = card.querySelector('[data-inline-video-action]');
            if (action) showInPageAction(action, featured ? 'Play here' : 'Watch here');
            const purpose = initialVideo.lyric
                ? 'Watch the Christmas medley here (opens video player)'
                : featured
                ? `Play the featured video: Rad Dad performing ${initialVideo.title} live here (opens video player)`
                : `Watch Rad Dad perform ${initialVideo.title} here (opens video player)`;
            // Read the action after it changed, so the name cannot promise
            // YouTube while the card opens the in-page player.
            const refreshName = () => {
                const visible = visibleWords(card);
                const separator = /[.!?]$/.test(visible) ? ' ' : '. ';
                card.setAttribute('aria-label', visible ? visible + separator + purpose : purpose);
            };
            refreshName();
            // Only these two cards change their visible words after load.
            if (initialVideo.lyric) refreshMedleyName = refreshName;
            if (featured) global.matchMedia?.('(max-width: 760px)').addEventListener?.('change', refreshName);
            card.setAttribute('aria-haspopup', 'dialog');
        }

        card.addEventListener('click', (event) => {
            const video = getYouTubeVideo(card);

            if (!isPlainPrimaryClick(event)
                || !video
                || !canOpenInlineVideo()) return;

            const songTools = liveVideoDialog.querySelector('[data-song-link]');
            if (songTools) songTools.hidden = video.lyric;
            if (eyebrow) eyebrow.textContent = video.lyric ? 'Animated lyric video' : defaultEyebrow;
            liveVideoTitle.textContent = video.title;
            liveVideoContext.textContent = video.context;
            liveVideoLink.href = video.watchUrl;
            liveVideoTrigger = card;

            try {
                liveVideoDialog.showModal();
            } catch {
                resetLiveVideo();
                return;
            }

            selectedVideo = video;
            beginOpeningAttempt(video);
            document.documentElement.classList.add('has-video-dialog');
            event.preventDefault();
        });
    });

    function closeLiveVideo() {
        liveVideoDialog.close();
        // Native close events are queued; stop playback immediately on an
        // explicit close or a normal activation of the YouTube fallback link.
        resetLiveVideo();
    }

    liveVideoClose?.addEventListener('click', (event) => {
        if (event.detail <= 1) closeLiveVideo();
    });

    liveVideoRetry?.addEventListener('click', () => {
        if (!selectedVideo || openingAttempt || !liveVideoDialog.open) return;
        beginOpeningAttempt(selectedVideo);
    });

    liveVideoLink?.addEventListener('click', (event) => {
        if (isPlainPrimaryClick(event) && selectedVideo && liveVideoDialog.open) {
            if (event.detail > 1) {
                event.preventDefault();
                return;
            }
            closeLiveVideo();
        }
        // Preserve the anchor's native destination, target and modifier keys.
    });

    function isBackdropPoint(event) {
        if (event.target !== liveVideoDialog) return false;
        const bounds = liveVideoDialog.getBoundingClientRect();
        return event.clientX < bounds.left || event.clientX > bounds.right
            || event.clientY < bounds.top || event.clientY > bounds.bottom;
    }

    liveVideoDialog?.addEventListener('pointerdown', (event) => {
        backdropPress = isPlainPrimaryClick(event) && isBackdropPoint(event);
    });
    liveVideoDialog?.addEventListener('pointercancel', () => { backdropPress = false; });
    liveVideoDialog?.addEventListener('click', (event) => {
        // A drag from the panel can finish with dialog as the click target.
        // Require both ends outside; interior/border interactions keep playing.
        // Ignore the second click from a double-click that opened the dialog.
        const dismiss = backdropPress && event.detail <= 1 && isBackdropPoint(event);
        backdropPress = false;
        if (dismiss) closeLiveVideo();
    });

    liveVideoDialog?.addEventListener('close', () => {
        // Ignore a queued close from an earlier opening if a new card has
        // already reopened this same dialog.
        if (!liveVideoDialog.open) resetLiveVideo();
    });

    global.addEventListener('pagehide', () => {
        // Retire the autoplay source and deadline before a history entry can
        // preserve them. Returning requires a fresh tap, even from page cache.
        // Skip the ordinary scripted focus return while leaving the document.
        liveVideoTrigger = null;
        resetLiveVideo();
        if (liveVideoDialog?.open) liveVideoDialog.close();
    });
}(window));
