(() => {
    if (typeof document === 'undefined') return;
    const script = document.currentScript;
    const endpoint = script?.dataset.radDadAnalytics;
    const page = script?.dataset.page;
    const pathname = location.pathname;
    const canonicalPage = pathname === '/play/hub.html' ? '/play/' : pathname.replace(/\/index\.html$/, '/');
    if (!endpoint || !page || canonicalPage !== page || location.origin !== 'https://raddadband.com'
        || window.top !== window || navigator.webdriver || navigator.globalPrivacyControl === true
        || navigator.doNotTrack === '1') return;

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
                value = decodeURIComponent(rawVal.replace(/\+/g, ' ')).trim();
            } catch {
                continue;
            }
            if (!campaignParams.includes(key) || found[key] || !value) continue;
            found[key] = value;
        }
        const query = campaignParams
            .filter(key => found[key])
            .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(found[key])}`);
        return query.length ? `?${query.join('&')}` : '';
    }

    function send(path, { event = false, referrer = '' } = {}) {
        const url = new URL(endpoint);
        url.searchParams.set('p', path);
        const campaign = campaignQuery();
        if (campaign) url.searchParams.set('q', campaign);
        if (event) url.searchParams.set('e', '1');
        if (referrer) url.searchParams.set('r', referrer);
        fetch(url, {
            mode: 'no-cors',
            credentials: 'omit',
            cache: 'no-store',
            referrerPolicy: 'no-referrer',
            keepalive: true
        }).catch(() => { /* Analytics can be blocked without affecting the site. */ });
    }

    function referrerOrigin() {
        if (!document.referrer) return '';
        const referrer = new URL(document.referrer);
        if (!['https:', 'http:'].includes(referrer.protocol) || referrer.origin === location.origin) return '';
        const host = referrer.hostname.replace(/\.$/, '');
        // Rehearsal links can come directly from a phone, a LAN mixer, or a private tailnet device.
        if (!host.includes('.') || host.includes(':') || /^[\d.]+$/.test(host)
            || /(?:^|\.)(?:localhost|local|internal|lan|home\.arpa)$/.test(host) || host.endsWith('.ts.net')) return '';
        return referrer.origin;
    }

    const actions = new Set([
        'hangout-open', 'arcade-open', 'booking-nav', 'booking-email-click', 'booking-call-click',
        'booking-inquiry-submit', 'music-link-click', 'songbook-open',
        'wildflower-the-middle', 'wildflower-all-the-small-things', 'wildflower-she',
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
