// The dial is the whole game, so two properties matter most:
//   1. it advances by elapsed time, not frame count (otherwise the puzzle is
//      harder on a 120 Hz monitor than on a 60 Hz one)
//   2. the link rules are pure and testable without a browser

import { describe, it, expect } from 'vitest';
import { JSDOM } from 'jsdom';

// Imported lazily inside makeEngine(): the module reads browser globals at
// import time, so the jsdom environment has to exist first.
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

async function makeEngine(dpr) {
  const { window } = new JSDOM('<div id="arena"><canvas id="dial"></canvas></div>', {
    pretendToBeVisual: true
  });
  // jsdom's devicePixelRatio is read-only, so define it before the engine sizes.
  if (dpr !== undefined) {
    Object.defineProperty(window, 'devicePixelRatio', { value: dpr, configurable: true });
  }
  globalThis.window = window;
  globalThis.document = window.document;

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

  // Never actually schedule frames; the tests drive the loop manually.
  globalThis.requestAnimationFrame = () => 0;

  if (!RingFieldEngine) {
    RingFieldEngine = (await import('../ring_field.js')).RingFieldEngine;
  }

  return new RingFieldEngine(
    canvas,
    window.document.getElementById('arena'),
    () => {},
    () => {}
  );
}

function totalAngle(engine) {
  return engine.nodes.reduce((sum, n) => sum + (n.ringIdx >= 0 ? n.angle : 0), 0);
}

// Drive only the physics/step portion of a frame, not the canvas drawing.
function stepFrames(engine, frames, msPerFrame) {
  let t = 1000;
  engine.lastFrameTime = t;
  for (let i = 0; i < frames; i++) {
    t += msPerFrame;
    engine.animLoop(t);
  }
  return t;
}

describe('frame-rate independence', () => {
  it('rotates the same amount over the same wall-clock time at 60 Hz and 120 Hz', async () => {
    const a = await makeEngine();
    const b = await makeEngine();

    // Both runs must start from identical node state to be comparable.
    b.nodes = a.nodes.map((n) => ({ ...n }));
    b.lastFrameTime = 1000;

    stepFrames(a, 60, 1000 / 60); // 1 second at 60 Hz
    stepFrames(b, 120, 1000 / 120); // 1 second at 120 Hz

    expect(totalAngle(b)).toBeCloseTo(totalAngle(a), 6);
  });

  it('decays node pulses by elapsed time, not per frame', async () => {
    const a = await makeEngine();
    const b = await makeEngine();
    a.nodes.forEach((n) => (n.pulse = 1));
    b.nodes.forEach((n) => (n.pulse = 1));
    b.lastFrameTime = 1000;

    stepFrames(a, 30, 1000 / 60);
    stepFrames(b, 60, 1000 / 120);

    expect(b.nodes[0].pulse).toBeCloseTo(a.nodes[0].pulse, 5);
  });

  it('does not replay a long stall in full', async () => {
    // One ordinary 60 Hz frame, for a baseline.
    const normal = await makeEngine();
    normal.lastFrameTime = 1000;
    const normalBefore = totalAngle(normal);
    normal.animLoop(1000 + 1000 / 60);
    const oneFrame = Math.abs(totalAngle(normal) - normalBefore);
    expect(oneFrame).toBeGreaterThan(0);

    // A 5 s stall (backgrounded tab / phone lock) must be clamped: the loop
    // simulates at most 100 ms, i.e. ~6 normal frames, never the whole gap.
    const stalled = await makeEngine();
    stalled.lastFrameTime = 1000;
    const before = totalAngle(stalled);
    stalled.animLoop(1000 + 5000);
    const moved = Math.abs(totalAngle(stalled) - before);

    expect(moved).toBeLessThanOrEqual(oneFrame * 6.1);
    expect(moved).toBeLessThan(oneFrame * 60);
  });
});

describe('link rules (canLinkNodes)', () => {
  it('forbids linking two nodes on the same ring that are far apart', async () => {
    const e = await makeEngine();
    const sameRing = e.nodes.filter((n) => n.ringIdx === 2);
    expect(e.canLinkNodes(sameRing[0], sameRing[5])).toBe(false);
  });

  it('allows linking neighbours along the same orbit', async () => {
    const e = await makeEngine();
    const sameRing = e.nodes.filter((n) => n.ringIdx === 2);
    expect(e.canLinkNodes(sameRing[0], sameRing[1])).toBe(true);
  });

  it('lets the core connect only to the inner two rings', async () => {
    const e = await makeEngine();
    const core = e.nodes.find((n) => n.isCore);
    const outer = e.nodes.find((n) => n.ringIdx === 2);
    const inner = e.nodes.find((n) => n.ringIdx === 0);
    expect(e.canLinkNodes(core, outer)).toBe(false);
    expect(e.canLinkNodes(core, inner)).toBe(true);
  });

  it('never links nodes two rings apart', async () => {
    const e = await makeEngine();
    const inner = e.nodes.find((n) => n.ringIdx === 0);
    const outer = e.nodes.find((n) => n.ringIdx === 2);
    expect(e.canLinkNodes(inner, outer)).toBe(false);
  });
});

describe('resolveChain()', () => {
  it('reports the chain and then clears it', async () => {
    const engine = await makeEngine();
    const resolved = [];
    engine.onChainResolved = (r) => resolved.push(r);

    const ring = engine.nodes.filter((n) => n.ringIdx === 2);
    engine.activeChain = ring.slice(0, 3);
    engine.isRingClosed = false;
    engine.currentColor = ring[0].color;

    engine.resolveChain();

    expect(resolved).toHaveLength(1);
    expect(resolved[0].count).toBe(3);
    expect(engine.activeChain).toEqual([]);
  });
});

describe('high-DPI rendering', () => {
  it('sizes the backing store in device pixels and draws in CSS pixels', async () => {
    const engine = await makeEngine(2);
    // 600x600 CSS box -> 1200x1200 backing store.
    expect(engine.canvas.width).toBe(1200);
    expect(engine.canvas.height).toBe(1200);
    expect(engine.center).toEqual({ x: 300, y: 300 });
    expect(engine.dpr).toBe(2);
  });

  it('falls back to a ratio of 1', async () => {
    const engine = await makeEngine(undefined);
    expect(engine.dpr).toBe(1);
    expect(engine.canvas.width).toBe(600);
  });
});
