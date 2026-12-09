// @vitest-environment node
import { readFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { createTurdtrisAudioPlayer } from '../../play/games/turdtris-audio.js';
const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
describe('canonical Rad Dad audio selection', () => {
    it('opts in the hub and all nine games while keeping legacy Neon classic', () => {
        for (const game of ['index', 'TurdAnoid', 'turdtris', 'turdjack', 'crapeights', 'turdrummy', 'turdspades', 'turdomania', 'chess', 'turdrush']) {
            expect(read(`play/${game}.html`)).toContain('data-arcade-audio="studio"');
        }
        expect(read('play/neon-arkanoid.html')).not.toContain('data-arcade-audio="studio"');
        expect(read('play/assets/turdsuite.js')).toContain("document.documentElement.dataset.arcadeAudio === 'studio'");
    });
    it('includes only the procedural effects bank and no inactive music controls', () => {
        expect(existsSync(new URL('../../play/assets/suite-sound.js', import.meta.url))).toBe(true);
        expect(existsSync(new URL('../../play/assets/suite-music.js', import.meta.url))).toBe(false);
        expect(read('play/assets/turdsuite.js')).toContain('isMusicEnabled() { return false; }');
        expect(read('play/assets/turdsuite.js')).not.toContain('m.createSuiteMusic(');
        expect(read('play/turdtris.html')).not.toContain('id="musicToggle"');
    });
});

it('keeps Turdtris effects available without falling back to music when Suite fails to load', () => {
    let voices = 0;
    let muted = false;
    const audioParameter = {
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {}
    };
    const audio = {
        state: 'running',
        currentTime: 0,
        createGain() { return { gain: audioParameter, connect() {} }; },
        createOscillator() {
            return {
                frequency: audioParameter,
                connect(gain) { return gain; },
                start() { voices++; },
                stop() {}
            };
        }
    };
    const window = {
        turdtrisRuntime: {
            ensureAudio: () => audio,
            soundEnabled: () => true,
            musicEnabled: () => true,
            audioArmed: () => true,
            initializePresentation() {}
        }
    };
    const bind = read('play/turdtris.html').match(/function wireTurdtrisRuntime\(\) \{[\s\S]*?\n\}/)[0];
    runInNewContext(bind + '\nwireTurdtrisRuntime();', {
        window, createTurdtrisAudioPlayer, suiteMuted: () => muted,
        TurdtrisPresentation: {}, themeForLevel: () => {}
    });

    const player = window.__turdtrisAudio;
    for (const time of [0, 0.5, 1.2]) {
        audio.currentTime = time;
        player.update({ active: true });
    }
    expect(voices).toBe(0);
    player.play('rotate');
    expect(voices).toBe(1);
    player.update({ active: true, danger: true });
    expect(voices).toBe(3); // The warning heartbeat has two pulses.
    muted = true;
    audio.currentTime = 3;
    player.update({ active: true, danger: true });
    player.play('rotate');
    expect(voices).toBe(3);
});
