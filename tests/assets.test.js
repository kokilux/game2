// Asset references are plain strings in JS/CSS, so nothing type-checks them and
// a rename used to surface only as a broken image in production. This walks the
// source and asserts every referenced file exists in public/.

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCES = [
  'index.html',
  'style.css',
  'main.js',
  'companion.js',
  'state.js',
  'sound.js',
  'recorder.js',
  'ambient.js',
  'ring_field.js'
];

function referencedAssets() {
  const refs = new Set();
  for (const file of SOURCES) {
    const text = readFileSync(join(root, file), 'utf8');
    for (const m of text.matchAll(/\/assets\/([A-Za-z0-9_./-]+)/g)) refs.add(m[1]);
    for (const m of text.matchAll(/asset\(\s*'([A-Za-z0-9_./-]+)'\s*\)/g)) refs.add(m[1]);
  }
  return refs;
}

describe('asset references', () => {
  it('point at files that actually exist', () => {
    const missing = [...referencedAssets()].filter(
      (rel) => !existsSync(join(root, 'public', 'assets', rel))
    );
    expect(missing, `missing assets: ${missing.join(', ')}`).toEqual([]);
  });

  it('are not still pointing at the old PNG filenames', () => {
    const pngRefs = [...referencedAssets()].filter((r) => r.endsWith('.png'));
    expect(pngRefs, 'assets were converted to WebP').toEqual([]);
  });

  it('has no orphaned images shipped to the browser', () => {
    const onDisk = new Set(
      readdirSync(join(root, 'public', 'assets')).filter((f) => /\.(png|webp|jpe?g)$/i.test(f))
    );
    const used = new Set([...referencedAssets()].filter((r) => !r.includes('/')));
    const orphans = [...onDisk].filter((f) => !used.has(f));
    expect(orphans, `unreferenced images in public/assets: ${orphans.join(', ')}`).toEqual([]);
  });

  it('keeps the shipped image payload small', () => {
    const dir = join(root, 'public', 'assets');
    const total = readdirSync(dir)
      .filter((f) => /\.(png|webp|jpe?g)$/i.test(f))
      .reduce((sum, f) => sum + statSync(join(dir, f)).size, 0);
    // Was ~24 MB of PNGs before the WebP conversion. A generous ceiling that
    // still fails loudly if someone commits raw multi-megabyte art again.
    expect(total).toBeLessThan(6 * 1024 * 1024);
  });

  it('keeps every voice clip the sound engine can request', () => {
    const soundSrc = readFileSync(join(root, 'sound.js'), 'utf8');
    const requested = [...soundSrc.matchAll(/playVoice\(\s*'([a-z_]+)'/g)].map((m) => m[1]);
    const mainSrc = readFileSync(join(root, 'main.js'), 'utf8');
    for (const m of mainSrc.matchAll(/playVoice\(\s*'([a-z_]+)'/g)) requested.push(m[1]);

    expect(requested.length).toBeGreaterThan(0);
    for (const name of new Set(requested)) {
      expect(
        existsSync(join(root, 'public', 'assets', 'audio', `${name}.mp3`)),
        `missing voice clip ${name}.mp3`
      ).toBe(true);
    }
  });
});
