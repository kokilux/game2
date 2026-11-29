// Documentation drift tests. A stale README is the first thing a new contributor
// hits, and this repo's previous README was the literal string "# game2".

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('README', () => {
  const readme = read('README.md');

  it('is not a placeholder', () => {
    expect(readme.trim().length).toBeGreaterThan(500);
    expect(readme).not.toBe('# game2');
  });

  it('documents how to install, run and test', () => {
    expect(readme).toMatch(/npm ci/);
    expect(readme).toMatch(/npm run dev/);
    expect(readme).toMatch(/npm test/);
  });

  it('points at the files a newcomer actually needs', () => {
    for (const file of ['state.js', 'main.js', 'ring_field.js', 'tests/']) {
      expect(readme).toContain(file);
    }
  });

  it('explains the project-site deployment base path', () => {
    expect(readme).toMatch(/\/game2\//);
  });

  it('links the third-party attribution', () => {
    expect(readme).toContain('THIRD_PARTY_NOTICES.md');
  });
});

describe('licensing', () => {
  it('keeps third-party notices for the MIT-licensed pixelfx code', () => {
    expect(existsSync(join(root, 'THIRD_PARTY_NOTICES.md'))).toBe(true);
    const notices = read('THIRD_PARTY_NOTICES.md');
    expect(notices).toContain('MIT');
    // The upstream copyright holders must be credited verbatim.
    expect(notices).toContain('Hugo Duprez');
    expect(notices).toContain('rehan-remade');
    expect(notices).toContain('Permission is hereby granted, free of charge');
    expect(notices).toContain('spritefusion.com');
  });
});

describe('tooling config', () => {
  it('pins a Node version', () => {
    expect(existsSync(join(root, '.nvmrc'))).toBe(true);
    const pkg = JSON.parse(read('package.json'));
    expect(pkg.engines, 'package.json needs an engines field').toBeTruthy();
    expect(pkg.engines.node).toBeTruthy();
  });

  it('declares test and build scripts', () => {
    const pkg = JSON.parse(read('package.json'));
    expect(pkg.scripts.test).toBeTruthy();
    expect(pkg.scripts.build).toBeTruthy();
  });

  it('does not carry unused dependencies', () => {
    const pkg = JSON.parse(read('package.json'));
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    // These were declared but never imported anywhere in the source.
    expect(deps['lucide-react']).toBeUndefined();
    expect(deps.howler).toBeUndefined();
  });

  it('has CI that runs the tests and a strict install', () => {
    expect(existsSync(join(root, '.github/workflows/ci.yml'))).toBe(true);
    const ci = read('.github/workflows/ci.yml');
    expect(ci).toContain('npm ci');
    expect(ci).toContain('npm test');
    expect(ci).toContain('npm run build');
  });

  it('deploy workflow builds with the Pages base path available', () => {
    const deploy = read('.github/workflows/deploy.yml');
    // GITHUB_ACTIONS is what vite.config.js keys the /game2/ base off.
    expect(deploy).toContain('npm run build');
    expect(deploy).toContain('deploy-pages');
  });
});
