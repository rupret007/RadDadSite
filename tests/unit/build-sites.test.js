// @vitest-environment node

import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CLIENT_SOURCE_PATHS, verifyProductionArtifact } from '../../scripts/lib/production-artifact.mjs';

const repoRoot = resolve(import.meta.dirname, '../..');
const temporaryDirectories = [];
const commitSha = '0123456789abcdef0123456789abcdef01234567';

async function fixture() {
    const root = await mkdtemp(join(tmpdir(), 'rad-dad-build-'));
    temporaryDirectories.push(root);
    const projectRoot = join(root, 'checkout');
    for (const path of [...CLIENT_SOURCE_PATHS, 'scripts/build-sites.mjs',
        'scripts/lib/production-artifact.mjs', 'scripts/lib/site-analytics.mjs',
        'scripts/arcade/client-paths.json', 'worker/index.js']) {
        const destination = join(projectRoot, path);
        mkdirSync(dirname(destination), { recursive: true });
        copyFileSync(join(repoRoot, path), destination);
    }
    return { root, projectRoot };
}

function build(projectRoot, args = [], cwd = projectRoot) {
    return execFileSync(process.execPath, [join(projectRoot, 'scripts/build-sites.mjs'), ...args], {
        cwd,
        encoding: 'utf8',
        stdio: 'pipe',
        env: { ...process.env, DEPLOY_COMMIT_SHA: commitSha, BUILD_TIMESTAMP: '2026-10-14T00:00:00.000Z' }
    });
}

function snapshot(root) {
    const entries = {};
    // Compare every byte without making the OS fail a readdir for each file.
    const children = readdirSync(root, { withFileTypes: true });
    for (const child of children) {
        const path = join(root, child.name);
        if (child.isDirectory()) entries[child.name] = snapshot(path);
        else if (child.isFile()) entries[child.name] = readFileSync(path).toString('base64');
        else throw new Error('Unexpected entry in build snapshot: ' + path);
    }
    return entries;
}

afterAll(async () => {
    await Promise.all(temporaryDirectories.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe('build output isolation', () => {
    // Build the same starting site once. Each mode gets a separate copy so a
    // custom build that overwrites dist cannot affect the other case.
    let previousDist;
    beforeAll(async () => {
        const { projectRoot } = await fixture();
        build(projectRoot);
        previousDist = join(projectRoot, 'dist');
    });

    it.each([false, true])('preserves a previous Sites build with custom output (client only: %s)', async (clientOnly) => {
        const { root, projectRoot } = await fixture();
        const dist = join(projectRoot, 'dist');
        cpSync(previousDist, dist, { recursive: true });
        expect(await readFile(join(dist, 'server/index.js'), 'utf8'))
            .toBe(await readFile(join(projectRoot, 'worker/index.js'), 'utf8'));
        await writeFile(join(dist, 'user-sentinel.txt'), 'keep this build\n');
        const before = snapshot(dist);
        const outputRoot = join(root, 'temporary output');
        const args = ['--output-dir', outputRoot];
        if (clientOnly) args.push('--client-only');

        expect(build(projectRoot, args)).toContain(outputRoot);
        expect(snapshot(dist)).toEqual(before);
        await expect(verifyProductionArtifact({ artifactRoot: join(outputRoot, 'client'), expectedSha: commitSha }))
            .resolves.toBeDefined();
        expect((await readdir(outputRoot)).sort()).toEqual(clientOnly ? ['client'] : ['client', 'server']);
        if (!clientOnly) {
            expect(await readFile(join(outputRoot, 'server/index.js'), 'utf8'))
                .toBe(await readFile(join(projectRoot, 'worker/index.js'), 'utf8'));
        }
    });
});

describe('build output paths', () => {
    it('resolves relative output against the working directory and leaves a clean checkout unchanged', async () => {
        const { root, projectRoot } = await fixture();
        const before = snapshot(projectRoot);
        build(projectRoot, ['--client-only', '--output-dir', 'temporary output'], root);
        expect(snapshot(projectRoot)).toEqual(before);
        await expect(verifyProductionArtifact({ artifactRoot: join(root, 'temporary output/client'), expectedSha: commitSha }))
            .resolves.toBeDefined();
    });

    it('rejects incomplete or unknown options before removing existing output', async () => {
        const { projectRoot } = await fixture();
        await mkdir(join(projectRoot, 'dist'));
        await writeFile(join(projectRoot, 'dist/sentinel'), 'keep');
        for (const args of [['--output-dir'], ['--output-dir', ''], ['--output-dir', '--client-only'], ['--unknown']]) {
            expect(() => build(projectRoot, args)).toThrow();
            expect(await readFile(join(projectRoot, 'dist/sentinel'), 'utf8')).toBe('keep');
        }
    });
});
