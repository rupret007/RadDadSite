'use strict';

// Offline composition only. No public build reads a campaign file or a test URL.
// After approval, set the verified canonical URL here and explicitly render index.html.
const release = { watchUrl: '', embed: false };
const fs = require('node:fs');
const path = require('node:path');
function insert(html, watchUrl, embed) {
    const match = /^https:\/\/www\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})$/.exec(watchUrl);
    if (!match || match[0] !== watchUrl) return html;
    const anchor = '<section class="content-section watch-section" id="watch"';
    if (html.split(anchor).length !== 2 || html.includes('id="christmas"') ||
        html.indexOf(anchor) < html.indexOf('<!-- concerts:end -->')) throw new Error('Check homepage anchors');
    const section = fs.readFileSync(path.join(__dirname, 'medley.html'), 'utf8')
        .replace('{{inline}}', embed === true ? 'data-inline-video' : '')
        .replace('{{url}}', watchUrl).replace('{{id}}', match[1]);
    return html.replace(anchor, section.trim() + '\n' + anchor);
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
