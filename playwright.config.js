const os = require('node:os');
const path = require('node:path');
const { defineConfig } = require('@playwright/test');
const { testBaseURL } = require('./scripts/lib/e2e-test-server.cjs');

const baseURL = testBaseURL(process.env);

// Playwright's default is half the host's cores, which is sixteen browsers on
// the 32-core build machine. That many software-rendered game pages starve
// each other: two full runs at sixteen workers each ended with unrelated tests
// hitting the 30 s timeout (eights-draw, the Rummy meter, Turd Rush) that pass
// in seconds when run alone. Keep the default on small hosts and never start
// more than six browsers at once. This changes how many tests run at the same
// time, not which tests run or what they assert.
const workers = Math.max(1, Math.min(6, Math.floor(os.cpus().length / 2)));

module.exports = defineConfig({
    forbidOnly: true,
    testDir: './tests/e2e',
    timeout: 30000,
    expect: {
        timeout: 5000
    },
    fullyParallel: false,
    workers,
    retries: process.env.CI ? 1 : 0,
    reporter: [
        ['list'],
        ['html', { open: 'never' }]
    ],
    globalSetup: path.join(__dirname, 'tests/e2e/assert-test-origin.setup.js'),
    use: {
        baseURL,
        browserName: 'chromium',
        headless: true,
        screenshot: 'only-on-failure',
        trace: 'on-first-retry',
        video: 'retain-on-failure'
    },
    webServer: {
        command: 'node scripts/serve-test.cjs',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 30000
    }
});
