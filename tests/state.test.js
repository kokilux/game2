// Game-economy tests. state.js is deliberately DOM-free, which makes the
// progression rules testable without a browser. These lock down the bugs that
// were silently wiping player progress.

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GameState, SAVE_KEY, SAVE_VERSION } from '../state.js';

function memoryStorage() {
  const mem = new Map();
  return {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
    clear: () => mem.clear(),
    _dump: () => mem
  };
}

let store;

beforeEach(() => {
  store = memoryStorage();
  globalThis.localStorage = store;
});

describe('save/load round-trip', () => {
  it('persists prestige currency and perk ranks', () => {
    const a = new GameState();
    a.astralSeeds = 12;
    a.perks.orbitAcceleration.lvl = 3;
    a.perks.timeDilation.lvl = 2;
    a.save();

    const b = new GameState();
    b.load();

    expect(b.astralSeeds).toBe(12);
    expect(b.perks.orbitAcceleration.lvl).toBe(3);
    expect(b.perks.timeDilation.lvl).toBe(2);
  });

  it('writes a save version so future migrations are deliberate', () => {
    new GameState().save();
    const raw = JSON.parse(store.getItem(SAVE_KEY));
    expect(raw.saveVersion).toBe(SAVE_VERSION);
  });

  it('restores shards, depth and upgrade levels', () => {
    const a = new GameState();
    a.memoryShards = 5000;
    a.depth = 7;
    a.spiritLevel = 10;
    a.upgrades.tapPower.lvl = 4;
    a.upgrades.tapPower.cost = 81;
    a.save();

    const b = new GameState();
    b.load();
    expect(b.memoryShards).toBe(5000);
    expect(b.depth).toBe(7);
    expect(b.spiritLevel).toBe(10);
    expect(b.upgrades.tapPower.lvl).toBe(4);
    expect(b.upgrades.tapPower.cost).toBe(81);
  });

  it('matches relics by id, not array position', () => {
    const a = new GameState();
    a.relics[1].unlocked = true; // relic_hourglass
    a.save();
    // Simulate a future release that reorders the relic table.
    const raw = JSON.parse(store.getItem(SAVE_KEY));
    raw.relics.reverse();
    store.setItem(SAVE_KEY, JSON.stringify(raw));

    const b = new GameState();
    b.load();
    expect(b.relics.find((r) => r.id === 'relic_hourglass').unlocked).toBe(true);
  });
});

describe('load() hardening', () => {
  it('survives corrupt JSON instead of bricking the game', () => {
    store.setItem(SAVE_KEY, '{not json');
    // The recovery path logs a warning on purpose; don't clutter CI output.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = new GameState();
    expect(() => s.load()).not.toThrow();
    expect(s.depth).toBe(1);
    expect(s.memoryShards).toBe(0);
    expect(Number.isFinite(s.calcStats().baseDmg)).toBe(true);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('rejects non-numeric and negative values that would poison damage math', () => {
    store.setItem(
      SAVE_KEY,
      JSON.stringify({
        saveVersion: 1,
        memoryShards: 'lots',
        depth: -4,
        astralSeeds: null,
        upgrades: { tapPower: { lvl: undefined, cost: 'NaN' } },
        perks: { orbitAcceleration: { lvl: 'three' } }
      })
    );
    const s = new GameState();
    s.load();

    expect(s.depth).toBeGreaterThanOrEqual(1);
    expect(s.memoryShards).toBe(0);
    expect(s.astralSeeds).toBe(0);
    expect(s.upgrades.tapPower.lvl).toBeGreaterThanOrEqual(1);
    expect(s.upgrades.tapPower.cost).toBeGreaterThanOrEqual(1);
    expect(s.perks.orbitAcceleration.lvl).toBe(0);
    expect(Number.isFinite(s.calcStats().baseDmg)).toBe(true);
  });

  it('loads a pre-prestige save (no astralSeeds/perks) without losing run progress', () => {
    store.setItem(SAVE_KEY, JSON.stringify({ memoryShards: 900, depth: 3, spiritLevel: 4 }));
    const s = new GameState();
    s.load();
    expect(s.memoryShards).toBe(900);
    expect(s.depth).toBe(3);
    expect(s.astralSeeds).toBe(0);
    expect(s.perks.orbitAcceleration.lvl).toBe(0);
  });
});

describe('doTranscendence()', () => {
  it('grants seeds and resets the run', () => {
    const s = new GameState();
    s.memoryShards = 50000;
    s.depth = 12;
    s.upgrades.loopMastery.lvl = 5;

    const gain = s.doTranscendence();

    expect(gain).toBeGreaterThan(0);
    expect(s.astralSeeds).toBe(gain);
    expect(s.depth).toBe(1);
    expect(s.upgrades.loopMastery.lvl).toBe(1);
  });

  it('resets each upgrade to its own base price, not a flat 20', () => {
    const s = new GameState();
    for (const k in s.upgrades) s.upgrades[k].cost = s.upgrades[k].cost * 10;
    s.doTranscendence();

    for (const k in s.upgrades) {
      expect(s.upgrades[k].cost, `${k} cost`).toBe(s.upgrades[k].baseCost);
    }
    // The expensive upgrades must stay expensive relative to the cheap one.
    expect(s.upgrades.aegisResonance.cost).toBeGreaterThan(s.upgrades.tapPower.cost);
  });

  it('keeps seeds earned earlier in the session', () => {
    const s = new GameState();
    s.astralSeeds = 5;
    s.memoryShards = 3000;
    s.doTranscendence();
    expect(s.astralSeeds).toBeGreaterThan(5);
  });
});

describe('calcStats()', () => {
  it('produces finite positive numbers at level 1', () => {
    const s = new GameState();
    const stats = s.calcStats();
    for (const [k, v] of Object.entries(stats)) {
      expect(Number.isFinite(v), `${k} is not finite`).toBe(true);
    }
    expect(stats.baseDmg).toBeGreaterThan(0);
  });

  it('applies the orbitAcceleration perk', () => {
    const s = new GameState();
    const before = s.calcStats().baseDmg;
    s.perks.orbitAcceleration.lvl = 2;
    expect(s.calcStats().baseDmg).toBeCloseTo(before * 2, 5);
  });
});

describe('calcTranscendenceGain()', () => {
  it('never returns less than 1', () => {
    const s = new GameState();
    expect(s.calcTranscendenceGain()).toBe(1);
  });

  it('grows with shards and depth', () => {
    const s = new GameState();
    const low = s.calcTranscendenceGain();
    s.memoryShards = 100000;
    s.depth = 20;
    expect(s.calcTranscendenceGain()).toBeGreaterThan(low);
  });
});
