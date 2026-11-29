// Boot smoke tests.
//
// The game's only entry point is a DOMContentLoaded handler in main.js, so a
// single renamed id used to kill the whole app before the first frame. These
// tests boot the real index.html in jsdom and assert that:
//   1. every id the game caches in cacheDom() actually exists in the markup
//   2. init() completes and publishes window.__EPHEMERE__
//
// If someone renames an element in index.html again, this fails loudly instead
// of shipping a black screen.

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');

// Canvas/audio do not exist in jsdom; stub the surface the game touches.
function stubEnvironment(window) {
  const ctxStub = new Proxy(
    {},
    {
      get: (t, p) => (p in t ? t[p] : () => {}),
      set: (t, p, v) => {
        t[p] = v;
        return true;
      }
    }
  );
  window.HTMLCanvasElement.prototype.getContext = () => ctxStub;
  window.HTMLMediaElement.prototype.play = () => Promise.resolve();
  window.requestAnimationFrame = () => 0;
  window.cancelAnimationFrame = () => {};
  window.ImageData = class {
    constructor(w, h) {
      this.width = w;
      this.height = h;
      this.data = new Uint8ClampedArray(w * h * 4);
    }
  };
  window.confirm = () => false;
  window.alert = () => {};
  window.Element.prototype.getBoundingClientRect = function () {
    return { left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 };
  };
}

function makeDom() {
  const virtualConsole = new VirtualConsole();
  const errors = [];
  virtualConsole.on('jsdomError', (e) => errors.push(e.detail || e));
  const dom = new JSDOM(html, {
    url: 'http://localhost/',
    pretendToBeVisual: true,
    virtualConsole
  });
  stubEnvironment(dom.window);
  return { dom, window: dom.window, errors };
}

describe('index.html wiring', () => {
  let document;

  beforeEach(() => {
    ({ window: { document } } = makeDom());
  });

  // These are exactly the ids main.js reads in cacheDom(). Keep in sync when
  // adding UI. A missing id here is a null deref at runtime.
  const REQUIRED_IDS = [
    'memory-shards-count',
    'spirit-level',
    'boss-name',
    'boss-title',
    'current-depth',
    'boss-standing-img',
    'boss-hp-text',
    'boss-hp-fill',
    'boss-attack-timer',
    'boss-attack-fill',
    'resonance-pct',
    'resonance-fill',
    'chain-indicator',
    'chain-count',
    'loop-badge',
    'float-damage-layer',
    'cutin-layer',
    'transcendence-gain-val',
    'transcendence-owned-val',
    'btn-do-transcendence',
    'transcendence-tree',
    'upgrades-list',
    'relics-list',
    'story-modal',
    'modal-speaker',
    'modal-dialogue',
    'modal-char-img',
    'btn-modal-next',
    'victory-modal',
    'victory-title',
    'victory-desc',
    'victory-reward',
    'btn-next-depth',
    'btn-sound-toggle',
    'sound-icon',
    'btn-reset',
    'skill-reversal',
    'skill-align',
    'skill-burst',
    'skill-reversal-cd',
    'skill-crystallize-cd'
  ];

  it.each(REQUIRED_IDS)('has #%s', (id) => {
    expect(document.getElementById(id)).not.toBeNull();
  });

  it('has the mount points main.js/recorder.js depend on', () => {
    for (const id of ['web-game-wrapper', 'web-battle-workspace', 'dial-canvas', 'astral-arena', 'pixelfx-canvas', 'ambient-canvas']) {
      expect(document.getElementById(id), `missing #${id}`).not.toBeNull();
    }
  });

  it('has a canvas host that contains each canvas', () => {
    // ring_field and pixelfx_bridge read canvas.parentElement for sizing.
    for (const id of ['dial-canvas', 'pixelfx-canvas', 'ambient-canvas']) {
      expect(document.getElementById(id).parentElement).not.toBeNull();
    }
  });
});

describe('boot', () => {
  it('initialises the game and exposes window.__EPHEMERE__', async () => {
    const { window, errors } = makeDom();

    // The test runs in the node environment (the game modules are DOM-free
    // otherwise), so expose the jsdom globals main.js expects to find.
    const mem = new Map();
    const localStorageStub = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
      removeItem: (k) => mem.delete(k),
      clear: () => mem.clear()
    };
    Object.defineProperty(window, 'localStorage', { value: localStorageStub, configurable: true });
    globalThis.window = window;
    globalThis.document = window.document;
    globalThis.localStorage = localStorageStub;
    globalThis.location = window.location;
    // Globals the render loops reach for unqualified (ring_field, ambient,
    // pixelfx_bridge). jsdom has them on window; node does not.
    globalThis.ImageData = window.ImageData;
    globalThis.requestAnimationFrame = window.requestAnimationFrame;
    globalThis.cancelAnimationFrame = window.cancelAnimationFrame;

    // jsdom does not run the <script type="module"> tag, so import the entry
    // point ourselves; main.js registers its own DOMContentLoaded listener.
    vi.resetModules();
    await import('../main.js');
    window.dispatchEvent(new window.Event('DOMContentLoaded'));

    expect(errors, `unexpected jsdom errors: ${errors.map(String).join('; ')}`).toHaveLength(0);
    expect(window.__EPHEMERE__, 'game never initialised').toBeTruthy();
    // Sanity: header rendered from state, i.e. init() ran past all DOM caching.
    expect(window.document.getElementById('memory-shards-count').textContent).toBe('0');
    expect(window.document.getElementById('boss-name').textContent).not.toBe('');
    // The companion controller must actually be wired up: it used to be
    // imported-but-never-instantiated, which silently disabled every reaction.
    expect(window.__EPHEMERE__.companion, 'companion controller not attached').toBeTruthy();
  });
});
