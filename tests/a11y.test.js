// Accessibility regressions. This game is almost entirely canvas-driven, so a
// missing live region or aria label means a screen-reader user gets nothing.

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { JSDOM } from 'jsdom';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const css = readFileSync(join(root, 'style.css'), 'utf8');

function document() {
  const { window } = new JSDOM(html, { pretendToBeVisual: true });
  return { window, document: window.document };
}

describe('markup semantics', () => {
  let doc;

  beforeEach(() => {
    ({ document: doc } = document());
  });

  it('exposes a polite live region for otherwise visual feedback', () => {
    const live = doc.getElementById('a11y-live');
    expect(live).not.toBeNull();
    expect(live.getAttribute('role')).toBe('status');
    expect(live.getAttribute('aria-live')).toBe('polite');
  });

  it('labels the three skill buttons', () => {
    for (const id of ['skill-reversal', 'skill-align', 'skill-burst']) {
      const el = doc.getElementById(id);
      expect(el, id).not.toBeNull();
      expect(el.getAttribute('aria-label'), `${id} needs a label`).toBeTruthy();
    }
  });

  it('gives the dial an accessible name and hides the pure-FX layers', () => {
    expect(doc.getElementById('dial-canvas').getAttribute('aria-label')).toBeTruthy();
    expect(doc.getElementById('pixelfx-canvas').getAttribute('aria-hidden')).toBe('true');
    expect(doc.getElementById('ambient-canvas').getAttribute('aria-hidden')).toBe('true');
  });

  it('uses a real tablist with tab/tabpanel relationships', () => {
    const tablist = doc.querySelector('[role="tablist"]');
    expect(tablist).not.toBeNull();

    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    expect(tabs).toHaveLength(3);
    expect(tabs.filter((t) => t.getAttribute('aria-selected') === 'true')).toHaveLength(1);

    for (const tab of tabs) {
      const panel = doc.getElementById(tab.getAttribute('aria-controls'));
      expect(panel, `panel for ${tab.id}`).not.toBeNull();
      expect(panel.getAttribute('role')).toBe('tabpanel');
      expect(panel.getAttribute('aria-labelledby')).toBe(tab.id);
    }
  });

  it('marks modals as dialogs', () => {
    for (const id of ['story-modal', 'victory-modal']) {
      expect(doc.getElementById(id).getAttribute('role')).toBe('dialog');
      expect(doc.getElementById(id).getAttribute('aria-modal')).toBe('true');
    }
  });

  it('makes the companion an operable control', () => {
    const el = doc.getElementById('lapis-companion');
    expect(el.getAttribute('role')).toBe('button');
    expect(el.getAttribute('tabindex')).toBe('0');
    expect(el.getAttribute('aria-label')).toBeTruthy();
  });
});

describe('stylesheet accessibility support', () => {
  it('honours prefers-reduced-motion', () => {
    expect(css).toContain('prefers-reduced-motion: reduce');
  });

  it('defines a visually-hidden utility for the live region', () => {
    expect(css).toMatch(/\.visually-hidden\s*\{/);
  });

  it('shows a visible keyboard focus ring', () => {
    expect(css).toMatch(/:focus-visible\s*\{/);
  });

  it('has no absolutely fixed viewport height without a dvh fallback', () => {
    expect(css).toContain('100dvh');
  });
});

describe('announce()', () => {
  it('writes into the live region', async () => {
    const { window, document: doc } = document();
    globalThis.window = window;
    globalThis.document = doc;
    globalThis.requestAnimationFrame = () => 0;
    globalThis.ImageData = class {
      constructor(w, h) {
        this.width = w;
        this.height = h;
        this.data = new Uint8ClampedArray(w * h * 4);
      }
    };
    globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    vi.resetModules();

    const { EphemereGame } = await import('../main.js');
    const game = new EphemereGame();
    game.dom = { a11yLive: doc.getElementById('a11y-live') };

    game.announce('ボスに 120 ダメージ');
    await Promise.resolve();
    await Promise.resolve();

    expect(doc.getElementById('a11y-live').textContent).toContain('120');
  });

  it('does not throw when the live region is absent', async () => {
    const { EphemereGame } = await import('../main.js');
    const game = new EphemereGame();
    game.dom = {};
    expect(() => game.announce('anything')).not.toThrow();
  });

  it('ignores empty messages', async () => {
    const { EphemereGame } = await import('../main.js');
    const game = new EphemereGame();
    game.dom = { a11yLive: globalThis.document.createElement('div') };
    expect(() => game.announce('')).not.toThrow();
    expect(game.dom.a11yLive.textContent).toBe('');
  });
});

describe('responsive layout', () => {
  it('has breakpoints, so the desktop 3-column layout is not forced on phones', () => {
    const blocks = css.match(/@media[^{]*\{/g) || [];
    expect(blocks.length).toBeGreaterThan(0);
    expect(css).toMatch(/@media \(max-width:\s*1100px\)/);
    expect(css).toMatch(/@media \(max-width:\s*640px\)/);
  });

  it('lets the battle workspace scroll vertically on narrow screens', () => {
    const narrow = css.slice(css.indexOf('@media (max-width: 1100px)'));
    expect(narrow).toMatch(/#web-battle-workspace\s*\{[\s\S]*?flex-direction:\s*column/);
    expect(narrow).toMatch(/overflow-y:\s*auto/);
  });

  it('gives the arena priority over the side panels below the breakpoint', () => {
    const narrow = css.slice(css.indexOf('@media (max-width: 1100px)'));
    expect(narrow).toMatch(/\.center-stage\s*\{[\s\S]*?order:\s*1/);
  });
});
