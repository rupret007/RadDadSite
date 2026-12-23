(() => {
    if (typeof document === 'undefined') return;
    const script = document.currentScript;
    const endpoint = script?.dataset.radDadAnalytics;
    const page = script?.dataset.page;
    const productionOrigins = new Set(['https://raddadband.com', 'https://www.raddadband.com']);
    const pathname = location.pathname;
    const canonicalPage = pathname.replace(/\/index\.html$/, '/');
    if (!endpoint || !page || canonicalPage !== page || pathname === '/play/hub.html'
        || !productionOrigins.has(location.origin) || typeof fetch !== 'function'
        || window.top !== window || navigator.webdriver || navigator.globalPrivacyControl === true
        || navigator.doNotTrack === '1') return;

    let collector;
    try { collector = new URL(endpoint); } catch { return; }

    // A duplicated embed must not register a second set of listeners or timers.
    if (document.documentElement.hasAttribute('data-rad-dad-counting')) return;
    document.documentElement.setAttribute('data-rad-dad-counting', '');

    // GoatCounter records campaigns from the count endpoint's q parameter.
    // Keep the page path canonical and forward only these parameters so
    // addresses, tokens, and click ids never leave the browser.
    // Same allowlist as Stalemate's count.js (utm_source, utm_medium,
    // utm_campaign, utm_content). https://www.goatcounter.com/help/pixel
    const campaignParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];

    function campaignQuery(search = location.search || '') {
        if (search.charAt(0) === '?') search = search.slice(1);
        if (!search) return '';
        const found = {};
        for (const part of search.split('&')) {
            if (!part) continue;
            const eq = part.indexOf('=');
            const rawKey = eq === -1 ? part : part.slice(0, eq);
            const rawVal = eq === -1 ? '' : part.slice(eq + 1);
            let key;
            let value;
            try {
                key = decodeURIComponent(rawKey.replace(/\+/g, ' ')).toLowerCase();
                value = decodeURIComponent(rawVal.replace(/\+/g, ' '));
            } catch {
                continue;
            }
            if (!campaignParams.includes(key) || found[key] || !value.trim()) continue;
            // Reject accidental emails, URLs and control characters even in allowed keys.
            if (value.length > 128 || /[@\x00-\x1f\x7f]|:\/\/|^\s*\/\//.test(value)) continue;
            found[key] = value.trim();
        }
        const query = campaignParams
            .filter(key => found[key])
            .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(found[key])}`);
        return query.length ? `?${query.join('&')}` : '';
    }

    // Pin attribution to the landing URL even if a player changes history.
    const campaign = campaignQuery();
    function send(path, { event = false, referrer = '' } = {}) {
        const url = new URL(collector);
        url.searchParams.set('p', path);
        if (campaign) url.searchParams.set('q', campaign);
        if (event) url.searchParams.set('e', '1');
        if (referrer) url.searchParams.set('r', referrer);
        try {
            fetch(url, {
                mode: 'no-cors',
                credentials: 'omit',
                cache: 'no-store',
                referrerPolicy: 'no-referrer',
                keepalive: true
            }).catch(() => { /* A blocked request must not affect the page. */ });
        } catch { /* Some privacy tools throw synchronously. */ }
    }

    function referrerOrigin() {
        if (!document.referrer) return '';
        let referrer;
        try { referrer = new URL(document.referrer); } catch { return ''; }
        if (!['https:', 'http:'].includes(referrer.protocol) || productionOrigins.has(referrer.origin)) return '';
        const host = referrer.hostname.replace(/\.$/, '');
        // Rehearsal links can come directly from a phone, a LAN mixer, or a private tailnet device.
        if (!host.includes('.') || host.includes(':') || /^[\d.]+$/.test(host)
            || /(?:^|\.)(?:localhost|local|internal|lan|home\.arpa)$/.test(host) || host.endsWith('.ts.net')) return '';
        return referrer.origin;
    }

    const actions = new Set([
        'hangout-open', 'arcade-open', 'booking-nav', 'booking-email-click', 'booking-call-click',
        'booking-inquiry-submit', 'music-link-click', 'songbook-open',
        'christmas-medley', 'wildflower-the-middle', 'wildflower-all-the-small-things', 'wildflower-she',
        'wildflower-linoleum', 'wildflower-tomorrows-another-day'
    ]);
    const countedActions = new Set();
    document.addEventListener('click', event => {
        const action = event.target.closest?.('[data-analytics-action]')?.dataset.analyticsAction;
        if (!actions.has(action) || countedActions.has(action)) return;
        countedActions.add(action);
        send(action, { event: true });
    }, { capture: true });
    document.addEventListener('submit', event => {
        const form = event.target;
        if (!form || form.nodeName !== 'FORM' || countedActions.has('booking-inquiry-submit')) return;
        const action = (form.getAttribute('action') || '').trim();
        const inquiry = form.dataset.analyticsAction === 'booking-inquiry-submit'
            || action.toLowerCase().startsWith('mailto:')
            || Boolean(form.closest('#contact'));
        if (!inquiry) return;
        countedActions.add('booking-inquiry-submit');
        send('booking-inquiry-submit', { event: true });
    }, { capture: true });

    const section = page.startsWith('/play/') ? 'arcade' : page === '/qr/' ? 'qr' : 'home';
    const milestones = [30, 120, 300];
    let elapsed = 0;
    let visibleFrom;
    let timer;
    let next = 0;
    let counted = false;

    function pause() {
        clearTimeout(timer);
        if (visibleFrom === undefined) return;
        elapsed += performance.now() - visibleFrom;
        visibleFrom = undefined;
        while (next < milestones.length && elapsed >= milestones[next] * 1000) {
            send(`engagement-${section}-${milestones[next]}s`, { event: true });
            next++;
        }
    }

    function updateVisibility() {
        pause();
        if (document.visibilityState !== 'visible') return;
        if (!counted) {
            counted = true;
            send(page, { referrer: referrerOrigin() });
        }
        if (next === milestones.length) return;
        visibleFrom = performance.now();
        timer = setTimeout(updateVisibility, milestones[next] * 1000 - elapsed);
    }

    document.addEventListener('visibilitychange', updateVisibility);
    window.addEventListener('pagehide', pause);
    window.addEventListener('pageshow', updateVisibility);
    updateVisibility();
})();
