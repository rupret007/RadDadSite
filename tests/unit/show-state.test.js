import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const source = fs.readFileSync(path.join(repoRoot, 'show-state.js'), 'utf8');
const windows = [];

function loadShowState() {
    const dom = new JSDOM(`<!doctype html><html><body>
        <div data-show-moment>
            <div role="status">
                <strong data-show-status>Next show</strong>
                <span data-show-detail>September 19</span>
            </div>
            <a
                id="primary-action"
                href="assets/show.ics"
                download
                data-show-primary-action
                data-upcoming-href="assets/show.ics"
                data-upcoming-label="Add to Calendar"
                data-upcoming-download="true"
                data-tonight-href="https://maps.example/show"
                data-tonight-label="Get Directions"
                data-complete-href="#watch"
                data-complete-label="Watch Rad Dad live">
                <span data-show-primary-label>Add to Calendar</span>
                <span aria-hidden="true">→</span>
            </a>
        </div>
        <p data-show-reference-prefix>The next show is</p>
        <p data-show-history-intro>The next show is locked in.</p>
        <p data-show-participation-kicker>Make some noise before the show</p>
        <p data-show-section-kicker>Hear it live</p>
        <span data-show-link-label>September 19 show</span>
        <h2 data-show-watch-title>Hear Rad Dad before the show</h2>
        <p data-show-watch-lede>Start with the song that became ours, then the Wildflower tapes.</p>
        <a
            id="status-strip"
            href="#next-show"
            data-show-strip-action
            data-upcoming-href="#next-show"
            data-upcoming-label="Show details"
            data-tonight-href="#next-show"
            data-tonight-label="Show details"
            data-complete-href="#wildflower"
            data-complete-label="Watch Rad Dad live">
            <span data-show-strip-label>Show details</span>
        </a>
        <a id="calendar" href="assets/show.ics" download data-show-calendar>Add to Calendar</a>
        <a id="directions" href="https://maps.example/show" data-show-directions>Directions</a>
        <article id="show-card" class="show-card show-card--featured" data-show-card>
            <div id="card-actions" aria-label="Next show actions" data-show-card-actions></div>
        </article>
    </body></html>`, {
        runScripts: 'dangerously',
        url: 'https://raddadband.com/'
    });

    windows.push(dom.window);
    dom.window.eval(source);
    return dom.window;
}

afterEach(() => {
    windows.splice(0).forEach((window) => window.close());
});

describe('September 19 show state', () => {
    it.each([
        ['2026-02-16T01:00:00Z', '216 days to go'], // 7 PM CST on February 15
        ['2026-02-16T05:59:59Z', '216 days to go'], // one second before midnight CST
        ['2026-02-16T06:00:00Z', '215 days to go'], // midnight CST
        ['2026-09-18T04:59:59Z', '2 days to go'],   // one second before midnight CDT
        ['2026-09-18T05:00:00Z', 'Tomorrow'],
        ['2026-09-19T05:00:00Z', 'Tonight']
    ])('labels the show using the Chicago calendar at %s', (now, label) => {
        const { RadDadShowState } = loadShowState();
        expect(RadDadShowState.get(Date.parse(now)).detail).toMatch(new RegExp(`^${label} ·`));
    });

    it('uses exact Central-time boundaries for upcoming, tonight, live, and complete', () => {
        const { RadDadShowState } = loadShowState();

        expect(RadDadShowState.get(Date.parse('2026-09-18T23:59:59.999-05:00')))
            .toMatchObject({ phase: 'upcoming', status: 'Tomorrow' });
        expect(RadDadShowState.get(Date.parse('2026-09-19T00:00:00-05:00')))
            .toMatchObject({ phase: 'tonight', status: 'Tonight' });
        expect(RadDadShowState.get(Date.parse('2026-09-19T19:00:00-05:00')))
            .toMatchObject({ phase: 'live', status: 'Live now' });
        expect(RadDadShowState.get(Date.parse('2026-09-19T21:59:59.999-05:00')))
            .toMatchObject({ phase: 'live', status: 'Live now' });
        expect(RadDadShowState.get(Date.parse('2026-09-19T22:00:00-05:00')))
            .toMatchObject({ phase: 'complete', status: 'Show complete' });
    });

    it('fails closed on an invalid clock value', () => {
        const { RadDadShowState } = loadShowState();

        expect(() => RadDadShowState.get(Number.NaN)).toThrow(/finite timestamp/);
    });

    it('keeps the upcoming calendar action local and downloadable', () => {
        const { document, RadDadShowState } = loadShowState();

        const state = RadDadShowState.apply(
            document,
            Date.parse('2026-09-10T12:00:00-05:00')
        );
        const action = document.querySelector('#primary-action');

        expect(state.phase).toBe('upcoming');
        expect(document.documentElement.dataset.showPhase).toBe('upcoming');
        expect(action.getAttribute('href')).toBe('assets/show.ics');
        expect(action.hasAttribute('download')).toBe(true);
        expect(action.hasAttribute('target')).toBe(false);
        expect(action.querySelector('[data-show-primary-label]').textContent).toBe('Add to Calendar');
        expect(document.querySelector('#calendar').hidden).toBe(false);
        expect(document.querySelector('#directions').hidden).toBe(false);
        expect(document.querySelector('#status-strip').getAttribute('href')).toBe('#next-show');
        expect(document.querySelector('#status-strip').hasAttribute('target')).toBe(false);
        expect(document.querySelector('[data-show-strip-label]').textContent).toBe('Show details');
        expect(document.querySelector('[data-show-watch-title]').textContent).toBe('Hear Rad Dad before the show');
    });

    it('uses the public running order while live and removes stale calendar actions', () => {
        const { document, RadDadShowState } = loadShowState();

        RadDadShowState.apply(document, Date.parse('2026-09-19T20:00:00-05:00'));
        const action = document.querySelector('#primary-action');

        expect(document.documentElement.dataset.showPhase).toBe('live');
        expect(document.querySelector('[data-show-status]').textContent).toBe('Live now');
        expect(document.querySelector('[data-show-reference-prefix]').textContent).toBe('The show is live at');
        expect(action.getAttribute('href')).toBe('https://rad-dad-show-night.jeffstory007.chatgpt.site/#official-sets');
        expect(action.getAttribute('target')).toBe('_blank');
        expect(action.getAttribute('rel')).toBe('noopener noreferrer');
        expect(action.hasAttribute('download')).toBe(false);
        expect(action.querySelector('[data-show-primary-label]').textContent).toBe('See the running order');
        expect(document.querySelector('#calendar').hidden).toBe(true);
        expect(document.querySelector('#directions').hidden).toBe(false);
        expect(document.querySelector('#card-actions').getAttribute('aria-label')).toBe('Live show actions');
        expect(document.querySelector('#status-strip').getAttribute('href'))
            .toBe('https://rad-dad-show-night.jeffstory007.chatgpt.site/#official-sets');
        expect(document.querySelector('#status-strip').getAttribute('target')).toBe('_blank');
        expect(document.querySelector('#status-strip').getAttribute('rel')).toBe('noopener noreferrer');
        expect(document.querySelector('[data-show-strip-label]').textContent).toBe('See the running order');
        expect(document.querySelector('#status-strip').hasAttribute('aria-label')).toBe(false);
        expect(document.querySelector('[data-show-watch-title]').textContent).toBe('Hear Rad Dad before the show');
    });

    it('turns the featured show into an archive and sends the primary action to videos', () => {
        const { document, RadDadShowState } = loadShowState();

        RadDadShowState.apply(document, Date.parse('2026-09-20T12:00:00-05:00'));
        const action = document.querySelector('#primary-action');
        const card = document.querySelector('#show-card');

        expect(document.documentElement.dataset.showPhase).toBe('complete');
        expect(document.querySelector('[data-show-status]').textContent).toBe('Show complete');
        expect(document.querySelector('[data-show-history-intro]').textContent).toContain('now in the archive');
        expect(document.querySelector('[data-show-link-label]').textContent).toBe('September 19 show archive');
        expect(action.getAttribute('href')).toBe('#watch');
        expect(action.hasAttribute('target')).toBe(false);
        expect(action.hasAttribute('rel')).toBe(false);
        expect(action.querySelector('[data-show-primary-label]').textContent).toBe('Watch Rad Dad live');
        expect(document.querySelector('#calendar').hidden).toBe(true);
        expect(document.querySelector('#directions').hidden).toBe(true);
        expect(card.classList.contains('show-card--featured')).toBe(false);
        expect(card.classList.contains('show-card--past')).toBe(true);
        expect(document.querySelector('#card-actions').getAttribute('aria-label'))
            .toBe('September 19 show archive actions');
        expect(document.querySelector('#status-strip').getAttribute('href')).toBe('#wildflower');
        expect(document.querySelector('#status-strip').hasAttribute('target')).toBe(false);
        expect(document.querySelector('[data-show-strip-label]').textContent).toBe('Watch Rad Dad live');
        expect(document.querySelector('[data-show-watch-title]').textContent).toBe('Watch Rad Dad live');
        expect(document.querySelector('[data-show-watch-lede]').textContent)
            .toBe('The Wildflower tapes and The Story Of Us stay on this page.');
    });

    it('keeps a misconfigured status strip on its static show-panel fallback', () => {
        const { document, RadDadShowState } = loadShowState();
        const strip = document.querySelector('#status-strip');

        strip.removeAttribute('data-complete-href');
        RadDadShowState.apply(document, Date.parse('2026-09-20T12:00:00-05:00'));

        expect(strip.hidden).toBe(false);
        expect(strip.getAttribute('href')).toBe('#next-show');
        expect(strip.querySelector('[data-show-strip-label]').textContent).toBe('Show details');
    });

    it('focuses an in-page strip landing and leaves the strip name intact', () => {
        const { document, RadDadShowState } = loadShowState();
        document.body.insertAdjacentHTML('beforeend', '<section id="wildflower">Tapes</section>');
        const stop = RadDadShowState.start(document);

        RadDadShowState.apply(document, Date.parse('2026-09-20T12:00:00-05:00'));
        const strip = document.querySelector('#status-strip');
        strip.dispatchEvent(new document.defaultView.MouseEvent('click', {
            bubbles: true,
            button: 0
        }));

        expect(strip.getAttribute('href')).toBe('#wildflower');
        expect(document.activeElement).toBe(document.getElementById('wildflower'));
        expect(strip.hasAttribute('aria-label')).toBe(false);
        stop();
    });

    it('hides a misconfigured primary action instead of guessing a destination', () => {
        const { document, RadDadShowState } = loadShowState();
        const action = document.querySelector('#primary-action');

        action.removeAttribute('data-complete-href');
        RadDadShowState.apply(document, Date.parse('2026-09-20T12:00:00-05:00'));

        expect(action.hidden).toBe(true);
    });
});
