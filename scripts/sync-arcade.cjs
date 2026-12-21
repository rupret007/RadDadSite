'use strict';

// Public arcade import. The private band lab is deliberately outside this source list.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { gameCard } = require('./lib/game-card.cjs');
const { versionArcadeAssets } = require('./lib/arcade-asset-versions.cjs');
const ROOT = path.resolve(__dirname, '..');
const TURDTRIS_PAUSE_OVERLAY_REF = 'cd109710cddea873a61b3932018b9be61f85a94d';
const PIN = TURDTRIS_PAUSE_OVERLAY_REF;
const FILES = ['index.html', 'hub.html', 'TurdAnoid.html', 'turdomania.html', 'turdtris.html',
  'turdjack.html', 'crapeights.html', 'turdrummy.html', 'turdspades.html', 'chess.html', 'turdrush.html',
  'neon-arkanoid.html', 'game.js', 'favicon.svg', 'assets', 'games'];
const STUDIO_PAGES = new Set(['index.html', 'TurdAnoid.html', 'turdomania.html', 'turdtris.html',
  'turdjack.html', 'crapeights.html', 'turdrummy.html', 'turdspades.html', 'chess.html', 'turdrush.html']);
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com/beacon.min.js/; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'";
const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
function replaceRequired(text, before, after, label) {
  if (!text.includes(before)) throw new Error(`Upstream integration changed: ${label}`);
  return text.replace(before, after);
}
function improveSoloCatalogSemantics(html) {
    const card = /(<a href="([a-z0-9]+)\.html" class="game-card"[^>]*)(>[\s\S]*?<\/a>)/gi;
    return html
        .replaceAll('.game-card h2', '.game-card :is(h2, h3)')
        .replaceAll('.title-row h2', '.title-row :is(h2, h3)')
        .replaceAll(card, (original, opening, game, body) => {
            const titleId = 'solo-title-' + game.toLowerCase();
            const descriptionId = 'solo-description-' + game.toLowerCase();
            const details = body.replace(/<h2>([^<]+)<\/h2>(<\/div>\s*)<p>/,
                (_intro, title, gap) => '<h3><span id="' + titleId + '">' + title + '</span></h3>' + gap + '<p id="' + descriptionId + '">');
            if (details === body) return original;
            return opening + ' aria-labelledby="' + titleId + '" aria-describedby="' + descriptionId + '"' + details
                .replace('<span class="emoji">', '<span class="emoji" aria-hidden="true">')
                .replace('<span class="play">', '<span class="play" aria-hidden="true">');
        });
}

function addSoloNoScript(html, file) {
    const messages = {
        'chess.html': 'Chess needs JavaScript to play on your device.',
        'turdrush.html': 'JavaScript is needed to run Turd Rush.'
    };
    const message = messages[file] || 'This game needs JavaScript to play.';
    const styles = `<noscript><style>
  html, body { height:auto !important; min-height:100%; overflow:auto !important; }
  body { display:block !important; margin:0 !important; background:#101817 !important; color:#f2f5eb; }
  body > :not(.arcade-no-script) { display:none !important; }
  .arcade-no-script main { box-sizing:border-box; width:min(calc(100% - 24px), 30rem); margin:clamp(12px, 7vh, 40px) auto; padding:clamp(16px, 5vw, 28px); border:1px solid #52645a; border-radius:12px; background:#1a2521; color:#f2f5eb; overflow-wrap:anywhere; }
  .arcade-no-script h1 { margin:0 0 .75em; font:700 1.35rem/1.25 system-ui,sans-serif; }
  .arcade-no-script a { display:inline-flex; align-items:center; min-height:44px; max-width:100%; color:#c9f487; font:600 1rem/1.35 system-ui,sans-serif; text-underline-offset:.2em; }
  .arcade-no-script a:focus-visible { outline:2px solid #c9f487; outline-offset:3px; }
</style></noscript>`;
    const fallback = '<noscript class="arcade-no-script"><main><h1>' + message
        + '</h1><a href="./#hub-games">Back to Arcade</a></main></noscript>';
    return html
        .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, '')
        .replace('</head>', styles + '\n</head>')
        .replace(/<body\b[^>]*>/i, '$&\n' + fallback);
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}
const args = process.argv.slice(2);
const upstream = 'https://github.com/rupret007/Turdanoid.git';
let localSource;
if (args[0] === '--source' && args[1]) {
  localSource = fs.realpathSync(args[1]);
  args.splice(0, 2);
}
if (args.length > 1 || args.some(arg => arg.startsWith('-'))) throw new Error('Usage: node scripts/sync-arcade.cjs [--source local-repo] [ref]');
const ref = args[0] || PIN;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'raddad-arcade-'));
const stage = fs.mkdtempSync(path.join(ROOT, '.arcade-stage-'));
try {
  let sha;
  if (localSource) {
    sha = git(['rev-parse', '--verify', '--end-of-options', ref + '^{commit}'], localSource);
    // Extract only the committed public files; don't duplicate history/screenshots locally.
    const archive = execFileSync('git', ['archive', sha, ...FILES], { cwd: localSource, maxBuffer: 50 * 1024 * 1024 });
    execFileSync('tar', ['-xf', '-', '-C', tmp], { input: archive });
  } else {
    git(['init', '--quiet', tmp], ROOT);
    git(['remote', 'add', 'origin', upstream], tmp);
    git(['fetch', '--quiet', '--depth=1', 'origin', ref], tmp);
    sha = git(['rev-parse', '--verify', 'FETCH_HEAD^{commit}'], tmp);
    const checkoutConfig = sha === TURDTRIS_PAUSE_OVERLAY_REF ? ['-c', 'core.autocrlf=false'] : [];
    git([...checkoutConfig, 'checkout', '--quiet', '--detach', sha], tmp);
  }
  const originalHub = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8');
  if (sha === TURDTRIS_PAUSE_OVERLAY_REF) {
    git(['-c', 'core.autocrlf=false', 'apply',
        path.join(ROOT, 'scripts/turdtris-pause-focus.patch'), path.join(ROOT, 'scripts/turdtris-controls-enter-repeat.patch'),
        path.join(ROOT, 'scripts/arcade-cover-parity.patch'),
        path.join(ROOT, 'scripts/crapeights-opening-hand.patch'), path.join(ROOT, 'scripts/arcade-record-description.patch'),
        path.join(ROOT, 'scripts/arcade-progress-description.patch'),
        path.join(ROOT, 'scripts/turdrush-controls-enter-repeat.patch')], tmp);
  }
  for (const name of FILES) fs.cpSync(path.join(tmp, name), path.join(stage, name), { recursive: true });
  fs.rmSync(path.join(stage, 'assets/stalemate'), { recursive: true, force: true });
  for (const file of walk(stage)) if (/\.test\./.test(file)) fs.unlinkSync(file);

  // Keep the game audio contract and sound effects, with no Stalemate playlist or music UI.
  // Rad Dad's approved recordings remain on the existing video and streaming destinations.
  const suiteFile = path.join(stage, 'assets/turdsuite.js');
  let suite = fs.readFileSync(suiteFile, 'utf8');
  suite = suite.replace("      a.href = './';", "      a.href = document.body?.dataset.arcadeGame ? './#hub-games' : './';");
  suite = replaceRequired(suite, "const AUDIO_PROFILE = 'classic';",
    "const AUDIO_PROFILE = document.documentElement.dataset.arcadeAudio === 'studio' ? 'studio' : 'classic';", 'effects palette');
  suite = replaceRequired(suite, "const STALEMATE_MUSIC_KEY = 'stalemate.music';", "const STALEMATE_MUSIC_KEY = 'raddad.music';", 'music preference');
  suite = replaceRequired(suite, 'isMusicEnabled() { return musicEnabled; }', 'isMusicEnabled() { return false; }', 'music contract');
  suite = replaceRequired(suite, "    return (location.pathname || '').split('/').pop() || '';",
    "    if (document.body?.dataset.arcadeGame === 'hub') return 'index.html';\n    const raw = (location.pathname || '').split('/').pop() || '';\n    return LIVE_HUB_GAMES.find(name => name.replace(/\\.html$/i, '').toLowerCase() === raw.toLowerCase()) || raw;", 'clean game URLs');
  suite = suite.replace(/Suite\.music = function \(\) \{[\s\S]*?\n  let fxEngine = null;/,
    'Suite.music = function () { return Promise.resolve(null); };\n\n  let fxEngine = null;');
  if (suite.includes('m.createSuiteMusic(')) throw new Error('Music adapter was not applied');
  suite = replaceRequired(suite, '    injectMusicToggle();\n    injectListenManic();', '    // Rad Dad uses game SFX; approved band performances are linked from the hub.', 'music UI');
  fs.writeFileSync(suiteFile, suite);
  fs.rmSync(path.join(stage, 'assets/suite-music.js'));
  const shareFile = path.join(stage, 'assets/suite-share.js');
  let share = fs.readFileSync(shareFile, 'utf8').replaceAll('Stalemate Arcade', 'Rad Dad Arcade').replaceAll('STALEMATE ARCADE', 'RAD DAD ARCADE');
  share = replaceRequired(share, "const SHARE_ACCENT = '#ed2765';", "const SHARE_ACCENT = '#20baff';", 'result card palette');
  fs.writeFileSync(shareFile, share);

  // Generate the standalone homepage thumbnails from the upstream covers.
  for (const match of originalHub.matchAll(/<a href="([^"]+\.html)" class="game-card"[\s\S]*?<svg\b([\s\S]*?)<\/svg>/g)) {
    const name = match[1].replace(/\.html$/, '').toLowerCase();
    fs.writeFileSync(path.join(stage, `assets/cover-${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg"${match[2]}</svg>\n`);
  }
  fs.copyFileSync(path.join(ROOT, 'scripts/arcade/raddad-arcade.css'), path.join(stage, 'assets/raddad-arcade.css'));
  const sharedFinish = fs.existsSync(path.join(stage, 'assets/solo-play-finish.css'));
  if (!sharedFinish) {
    fs.copyFileSync(path.join(ROOT, 'scripts/arcade/solo-play-finish.css'), path.join(stage, 'assets/solo-play-finish.css'));
    fs.mkdirSync(path.join(stage, 'assets/table-art'), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'scripts/arcade/felt-noise.svg'), path.join(stage, 'assets/table-art/felt-noise.svg'));
    fs.copyFileSync(path.join(ROOT, 'scripts/arcade/felt-weave.webp'), path.join(stage, 'assets/table-art/felt-weave.webp'));
  }
  for (const file of walk(stage).filter(file => file.endsWith('.html')).map(file => path.relative(stage, file))) {
    let html = fs.readFileSync(path.join(stage, file), 'utf8');
    // Leave a little more than 44px for the touch target during dialog entry.
    if (file === 'crapeights.html') {
        html = html.replace(/(\.ce-dialog-arcade\s*\{[^}]*?min-height:\s*)44px/, (_, rule) => rule + '48px');
    }
    // Keep the unpromoted legacy game on its existing audio path.
    if (STUDIO_PAGES.has(file)) {
      html = html.replace(/<html\b/i, '<html data-arcade-audio="studio"');
    }
    html = html.replace(/<meta\b[^>]*\bname=["']robots["'][^>]*>\s*/gi, '')
      .replace(/<meta\b[^>]*\bhttp-equiv=["']Content-Security-Policy["'][^>]*>\s*/gi, '');
    html = html.replace(/<head\b[^>]*>/i, `$&\n<meta name="robots" content="noindex,nofollow">\n<meta http-equiv="Content-Security-Policy" content="${CSP}">`);
    const themePath = path.relative(path.dirname(file), 'assets/raddad-arcade.css').split(path.sep).join('/');
    html = html.replace('</head>', `<link rel="stylesheet" href="${themePath}">\n</head>`);
    if (file === 'chess.html') {
        html = html.replace("<a class=\"chess-skip\" href=\"#board\">Skip to chessboard</a>",
            "<a class=\"chess-skip chess-setup-skip\" href=\"#new-game\">Skip to match setup</a>\n<a class=\"chess-skip chess-board-skip\" href=\"#board\">Skip to chessboard</a>")
            .replace("<form id=\"new-game\">", "<form id=\"new-game\" tabindex=\"-1\">")
            .replace('class="chess-hub" href="./"', 'class="chess-hub" href="./#hub-games"')
            .replace('href="./">Return to the arcade</a>', 'href="./#hub-games">Return to the arcade</a>');
    }
    if (file === 'turdrush.html') {
      html = html.replace('class="rush-hub suite-back-pill" href="./"', 'class="rush-hub suite-back-pill" href="./#hub-games"')
          .replace('href="./" class="rush-secondary"', 'href="./#hub-games" class="rush-secondary"')
          .replace('href="./">Back to arcade</a>', 'href="./#hub-games">Back to arcade</a>');
    }
    if (file === 'turdtris.html') {
      html = html.replace('      <button class="btn" id="attractPlay"',
          '      <a class="btn subtle" href="./#hub-games">Back to Arcade</a>\n      <button class="btn" id="attractPlay"')
          .replaceAll('.welcome-actions .btn:first-child', '.welcome-actions button.btn:first-of-type')
          .replace('.welcome-actions {\n  margin-top: 10px;', '.welcome-actions a.btn { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; text-decoration: none; }\n\n.welcome-actions {\n  margin-top: 10px;')
          .replace('.welcome-actions .btn {\n    flex: 1 1 140px;', '.welcome-actions .btn {\n    flex: 1 1 118px;');
      // This review uses game effects, with approved performances on the band
      // pages. Don't expose a game-specific switch for the disabled playlist.
      html = replaceRequired(html, '          <button class="btn subtle" id="musicToggle" type="button" onclick="toggleMusic()">♫ Music on</button>\n', '', 'Turdtris music control');
      html = replaceRequired(html, 'movement tuning and music.', 'movement tuning and sound effects.', 'Turdtris audio help');
      html = replaceRequired(html, '    getMusicEnabled: () => rt.musicEnabled(),',
        '    // Keep Rad Dad effects-only even when the shared runtime fails to load.\n    getMusicEnabled: () => false,', 'Turdtris effects-only fallback');
    }
    if (file === 'index.html') {
      // Let the catalog links render while the ordered enhancements load.
      html = html.replace(/<script src="((?:games\/(?:suite-progress-core|table-continue-core)|assets\/(?:suite-progress|turdsuite))\.js(?:\?[^"]*)?)">/g,
        '<script defer src="$1">');
      html = html.replaceAll('Stalemate Arcade', 'Rad Dad Arcade')
        .replace('Punk rock. Bathroom humor. One more round.', 'Loud guitars. Silly games. One more round.')
        .replace('Nine games. Pick your next round.', 'Nine single-player games. In Royal Flush Chess, choose 2 players to share one device.')
        .replace('Nine games. Zero dignity.', 'Pick a game. Beat your best.')
        .replace('Nine games • one sewer • Stalemate punk rock on every table', 'Nine free games. Sound effects optional. No sign-in.')
        .replace(/\s*<details class="changelog">[\s\S]*?<\/details>/, '');
      html = html.replace('No sign-in • works on phone and desktop', 'No sign-in required')
          .replace('    .meta-row {\n', '    .meta-row {\n      align-items: center;\n');
      html = improveSoloCatalogSemantics(html);
      const multiplayerUrl = 'https://stalemate-hangout-demo.jeffstory007.workers.dev/multiplayer/?via=rad-dad';
      const modeJump = `<a class="arcade-mode-jump" href="${multiplayerUrl}" aria-describedby="arcade-multiplayer-route">Multiplayer online</a>`;
      const modeDescription = '<span id="arcade-multiplayer-route" hidden>Choose a game and invite friends or add computer players.</span>';
      const modeHeading = heading => heading
        .replace('<div class="arcade-grid-heading">',
          '<div class="arcade-grid-heading" id="hub-multiplayer" tabindex="-1" role="group" aria-label="Game modes">')
        .replace(/\s*<\/div>$/, `\n        ${modeJump}\n        ${modeDescription}\n      </div>`);
      const hubActions = /    <div class="arcade-hub-actions">\n([\s\S]*?)\n    <\/div>\n/;
      const actions = html.match(hubActions);
      if (actions) {
        html = html.replace("injectSkipLink(document, 'hub-games')", "injectSkipLink(document, 'hub-multiplayer', 'Skip to play options')");
        const hubStyles = fs.readFileSync(path.join(ROOT, 'scripts/arcade/arcade-hub.css'), 'utf8').replace(/\r\n/g, '\n');
        fs.writeFileSync(path.join(stage, 'assets/arcade-hub.css'), hubStyles);
        fs.copyFileSync(path.join(ROOT, 'scripts/arcade/arcade-previews.webp'), path.join(stage, 'assets/arcade-previews.webp'));
        html = html.replace(hubActions, '');
        if (!html.includes('assets/turdsuite-table-art.css')) {
            html = html.replace(/<link rel="stylesheet" href="assets\/turdsuite\.css/, tag =>
                '<link rel="preload" as="style" href="assets/turdsuite-table-art.css">\n  ' + tag);
        }
        const preview = hubStyles.match(/arcade-previews\.webp\?v=[a-f0-9]+/)[0];
        if (!html.includes('assets/arcade-previews.webp')) {
            const hint = '<link rel="preload" as="image" type="image/webp" media="(max-width: 600px), (max-width: 900px) and (max-height: 430px) and (orientation: landscape)" href="assets/' + preview + '">';
            html = html.replace(/<script defer src="games\/suite-progress-core|<\/head>/, tag => hint + '\n  ' + tag);
        }
        const games = /    (<div class="arcade-grid-heading">[^\n]*<\/div>)[\n ]+(<section\b[^>]*\bid="hub-games"[^>]*>)/;
        if (games.test(html)) {
            html = html.replace(games, (_section, title, opening) => {
                const focusable = opening.includes(' tabindex=') ? opening
                    : opening.replace('id="hub-games"', 'id="hub-games" tabindex="-1"');
                return '    ' + focusable + '\n      ' + modeHeading(title);
            });
        } else {
            const heading = html.match(/<div class="arcade-grid-heading">[\s\S]*?<\/div>/);
            if (!heading) throw new Error('Upstream integration changed: Arcade game mode heading');
            html = html.replace(heading[0], modeHeading(heading[0]));
        }
        html = html.replace('    /* ---------- Card grid ---------- */',
            '    /* ---------- Card grid ---------- */\n'
            + '    #hub-games, #hub-multiplayer { scroll-margin-block: 2rem .75rem; }\n'
            + '    #hub-games > .arcade-grid-heading { grid-column: 1 / -1; }');
        const footer = '    <p class="footer-note">';
        html = replaceRequired(html, footer,
          '    <div class="arcade-hub-actions" role="group" aria-label="Progress and shortcuts">\n' +
          actions[1] + '\n    </div>\n' + footer, 'Arcade utilities');
      } else {
        const gameNightLink = `<a class="arcade-hangout-link" href="${multiplayerUrl}">Multiplayer online <span aria-hidden="true">→</span></a>`;
        html = html.replace(/(<p class="arcade-mode-shortcut">.*?)(<\/p>)/, '$1 ' + gameNightLink + '$2');
      }
      const gameListReturn = '    <p class="footer-note"><a href="#hub-games">Back to games</a></p>';
      if (!html.includes('<footer class="site-footer site-footer--play">')) {
        html = replaceRequired(html, gameListReturn, gameListReturn + '\n' + `    <footer class="site-footer site-footer--play">
      <nav aria-label="Band navigation">
        <a href="../">Band homepage</a>
        <a href="../#song-finder">Browse covers</a>
        <a href="../#contact">Book the band</a>
      </nav>
    </footer>`, 'band homepage and booking footer');
      }
      html = html.replace(/<body\b[^>]*>/, '$&\n<nav class="rad-arcade-nav" aria-label="Rad Dad"><a href="../"><img src="../assets/rad-dad-mark-256.jpg" width="40" height="40" alt="">Rad Dad</a><a href="../#watch">Live covers</a></nav>');
    } else if (!sharedFinish && STUDIO_PAGES.has(file)) {
      html = html.replace('</head>', '<link rel="stylesheet" href="assets/solo-play-finish.css">\n</head>');
    }
    html = gameCard(html, file);
    if (file !== 'index.html' && STUDIO_PAGES.has(file)) html = addSoloNoScript(html, file);
    fs.writeFileSync(path.join(stage, file), html);
  }
  fs.appendFileSync(path.join(stage, 'assets/chess/chess.css'), '\n' + fs.readFileSync(path.join(ROOT, 'scripts/chess-compact.css'), 'utf8'));
  versionArcadeAssets(stage);
  fs.writeFileSync(path.join(stage, 'VENDORED.txt'), `Rad Dad Arcade: github.com/rupret007/Turdanoid@${sha}\nOriginal arcade material: same owner as RadDadSite. New chess modules/page and Chessground10.5.0: GPL-3.0-or-later. Spatial piece artwork by Maurizio Monge: MIT. chess.js 1.4.0: BSD-2-Clause. Stockfish.js 19.0.1: GPL-3.0. See assets/chess/credits.html, included licenses and corresponding-source archive.\nGenerated with node scripts/sync-arcade.cjs --source ../Turdanoid ${sha}. Edit the importer and scripts/arcade/, not play/.\nNo Stalemate recordings or private band-lab files are included.\n`);
  const inventory = walk(stage).map(file => `play/${path.relative(stage, file).split(path.sep).join('/')}`).sort();
  const dest = path.join(ROOT, 'play');
  const backup = `${stage}-previous`;
  if (fs.existsSync(dest)) fs.renameSync(dest, backup);
  try { fs.renameSync(stage, dest); }
  catch (error) { if (fs.existsSync(backup)) fs.renameSync(backup, dest); throw error; }
  fs.rmSync(backup, { recursive: true, force: true });
  fs.writeFileSync(path.join(ROOT, 'scripts/arcade/client-paths.json'), JSON.stringify(inventory, null, 2) + '\n');
  const deployFile = path.join(ROOT, 'scripts/deploy/server-deploy.sh');
  const deploy = fs.readFileSync(deployFile, 'utf8');
  const marker = /    # BEGIN GENERATED RAD DAD ARCADE[\s\S]*?    # END GENERATED RAD DAD ARCADE/;
  if (!marker.test(deploy)) throw new Error('Server artifact allowlist markers missing');
  fs.writeFileSync(deployFile, deploy.replace(marker,
    '    # BEGIN GENERATED RAD DAD ARCADE\n' + [...inventory, 'raddad.css'].map(file => `    ${JSON.stringify(file)},`).join('\n') + '\n    # END GENERATED RAD DAD ARCADE'));
  console.log(`Imported ${sha}: ${inventory.length} explicitly listed public arcade files.`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.rmSync(stage, { recursive: true, force: true });
}
