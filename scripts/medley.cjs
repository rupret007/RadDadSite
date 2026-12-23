'use strict';

// Offline composition only. No public build reads a campaign file or a test URL.
// After approval, set the verified canonical URL here and explicitly render index.html.
const release = { watchUrl: 'https://www.youtube.com/watch?v=9BZQ0XhOnlI', embed: true };
const fs = require('node:fs');
const path = require('node:path');
function insert(html, watchUrl, embed) {
    const match = /^https:\/\/www\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})$/.exec(watchUrl);
    if (!match || match[0] !== watchUrl) return html;
    const title = '</h1>';
    const anchor = '<div class="listen-today">';
    const markers = ['<section class="band-hero"', title, anchor, '<!-- concerts:start -->', '<!-- concerts:end -->', 'id="watch"'];
    if (html.includes('id="christmas"') || html.includes('class="medley-ticket"') ||
        markers.some((marker, i) => html.split(marker).length !== 2 ||
            (i && html.indexOf(marker) < html.indexOf(markers[i - 1])))) throw new Error('Check homepage anchors');
    const jump = '<div class="medley-ticket"><a class="medley-jump" href="#christmas" aria-label="Punk Rock Christmas special">' +
        '<svg viewBox="0 0 100 114" aria-hidden="true"><use href="#medley-picky"/></svg>' +
        '<span class="medley-short" aria-hidden="true">Xmas</span><span>Punk rock<br>Christmas</span><span aria-hidden="true">↓</span></a></div>';
    const section = fs.readFileSync(path.join(__dirname, 'medley.html'), 'utf8')
        .replace('{{inline}}', embed === true ? 'data-inline-video' : '')
        .replace('{{url}}', watchUrl).replace('{{id}}', match[1]);
    return html.replace(title, title + jump).replace(anchor, section.trim() + '\n' + anchor);
}
module.exports = { insert, release };
if (require.main === module) {
    if (release.watchUrl.includes('TestClip001')) throw new Error('Fixture is not a public video');
    const file = path.join(__dirname, '../index.html');
    const html = fs.readFileSync(file, 'utf8');
    const updated = insert(html, release.watchUrl, release.embed);
    if (updated === html) throw new Error('No verified public medley URL configured');
    fs.writeFileSync(file, updated);
}
