// Input wiring for the dial. The regression these guard against: mouse listeners
// were bound alongside pointer listeners on the same element, so a single mouse
// drag was handled twice (chain reset mid-gesture, doubled sounds/haptics).

import { describe, it, expect, vi } from 'vitest';
import { JSDOM } from 'jsdom';

let RingFieldEngine;

function ctxStub() {
  return new Proxy(
    {},
    {
      get: (t, p) => (p in t ? t[p] : () => {}),
      set: (t, p, v) => {
        t[p] = v;
        return true;
      }
    }
  );
}

async function makeEnvironment() {
  const { window } = new JSDOM('<div id="arena"><canvas id="dial"></canvas></div>', {
    pretendToBeVisual: true
  });
  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.requestAnimationFrame = () => 0;

  const canvas = window.document.getElementById('dial');
  canvas.parentElement.getBoundingClientRect = () => ({ left: 0, top: 0, width: 600, height: 600 });
  window.HTMLCanvasElement.prototype.getContext = () => ctxStub();
  window.Element.prototype.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: 600,
    height: 600,
    right: 600,
    bottom: 600
  });

  if (!RingFieldEngine) {
    RingFieldEngine = (await import('../ring_field.js')).RingFieldEngine;
  }
  return { window, canvas, arena: window.document.getElementById('arena') };
}

/** jsdom has no PointerEvent; the handler only reads clientX/clientY. */
function pointer(window, type, x, y) {
  const evt = new window.Event(type, { bubbles: true, cancelable: true });
  evt.clientX = x;
  evt.clientY = y;
  return evt;
}

describe('dial input bindings', () => {
  it('binds pointer events but no legacy mouse events', async () => {
    const { canvas, arena } = await makeEnvironment();
    const spy = vi.spyOn(canvas, 'addEventListener');

    new RingFieldEngine(canvas, arena, () => {}, () => {});
    const types = spy.mock.calls.map((c) => c[0]);

    expect(types).toContain('pointerdown');
    expect(types).toContain('pointermove');
    // The double-handling bug: these used to be bound as well.
    expect(types).not.toContain('mousedown');
    expect(types).not.toContain('mousemove');
  });

  it('registers cancellable touch handlers as a scroll backstop', async () => {
    const { canvas, arena } = await makeEnvironment();
    const spy = vi.spyOn(canvas, 'addEventListener');

    new RingFieldEngine(canvas, arena, () => {}, () => {});
    const touchCalls = spy.mock.calls.filter((c) => String(c[0]).startsWith('touch'));

    expect(touchCalls.length).toBeGreaterThan(0);
    for (const [, , opts] of touchCalls) {
      expect(opts, 'touch handler must be able to preventDefault').toMatchObject({ passive: false });
    }
  });

  it('starts a chain on a node and clears it on release', async () => {
    const { window, canvas, arena } = await makeEnvironment();
    const engine = new RingFieldEngine(canvas, arena, () => {}, () => {});

    const node = engine.nodes.find((n) => n.ringIdx === 2);
    node.x = 100;
    node.y = 100;

    canvas.dispatchEvent(pointer(window, 'pointerdown', 100, 100));
    expect(engine.activeChain).toHaveLength(1);

    window.dispatchEvent(pointer(window, 'pointerup', 100, 100));
    expect(engine.activeChain).toHaveLength(0);
  });

  it('ignores a press that is not near any node', async () => {
    const { window, canvas, arena } = await makeEnvironment();
    const engine = new RingFieldEngine(canvas, arena, () => {}, () => {});

    canvas.dispatchEvent(pointer(window, 'pointerdown', 3, 3));
    expect(engine.activeChain).toHaveLength(0);
  });
});
