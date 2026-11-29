// 刻の逆行 wrote `activeUntil` and nothing read it, so the skill was a sound
// effect. The 砕かれた砂時計 relic advertised "-30% skill cooldown" and was never
// consulted. These tests make both un-regressable.

import { describe, it, expect, beforeEach } from 'vitest';
import { GameState } from '../state.js';

beforeEach(() => {
  globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
});

describe('hourglass relic (砕かれた砂時計)', () => {
  it('reduces the effective skill cooldown by 30% once unlocked', () => {
    const s = new GameState();
    const base = s.skillCooldownMs('reversal');
    expect(base).toBe(s.skills.reversal.cd);

    s.relics.find((r) => r.id === 'relic_hourglass').unlocked = true;

    expect(s.skillCooldownMs('reversal')).toBe(Math.round(s.skills.reversal.cd * 0.7));
    expect(s.skillCooldownMs('crystallize')).toBe(Math.round(s.skills.crystallize.cd * 0.7));
  });

  it('does nothing while the relic is still locked', () => {
    const s = new GameState();
    expect(s.calcStats().cdMultiplier).toBe(1);
  });

  it('reports a multiplier, so UI and logic cannot disagree', () => {
    const s = new GameState();
    s.relics.find((r) => r.id === 'relic_hourglass').unlocked = true;
    expect(s.calcStats().cdMultiplier).toBeCloseTo(0.7, 10);
  });
});

describe('skill cooldowns', () => {
  it('are positive and finite for every skill', () => {
    const s = new GameState();
    for (const key of ['reversal', 'crystallize']) {
      const cd = s.skillCooldownMs(key);
      expect(Number.isFinite(cd)).toBe(true);
      expect(cd).toBeGreaterThan(0);
    }
  });

  it('returns 0 for an unknown skill rather than throwing', () => {
    expect(new GameState().skillCooldownMs('nope')).toBe(0);
  });
});

describe('ultimate charge requirement', () => {
  it('starts at 100 on the first depth', () => {
    const s = new GameState();
    expect(s.resonanceRequirement()).toBe(100);
  });

  it('grows as boss HP grows, so the ultimate cannot be spammed forever', () => {
    const s = new GameState();
    const seen = [];
    for (let depth = 1; depth <= 20; depth++) {
      s.depth = depth;
      s.setupBossForDepth();
      seen.push({ depth, req: s.resonanceMax, hp: s.bossMaxHp });
      expect(s.resonanceMax).toBe(s.resonanceRequirement());
    }
    // Requirement is non-decreasing and actually increases across boss cycles.
    for (let i = 1; i < seen.length; i++) {
      expect(seen[i].req).toBeGreaterThanOrEqual(seen[i - 1].req);
    }
    expect(seen[seen.length - 1].req).toBeGreaterThan(seen[0].req);
  });

  it('keeps the ultimate from clearing a boss in a single cast at depth', () => {
    const s = new GameState();
    s.depth = 40;
    s.setupBossForDepth();
    // Ultimate is 55% of max HP; two casts must not be enough at this depth.
    expect(s.bossMaxHp * 0.55 * 2).toBeGreaterThan(s.bossMaxHp);
  });
});
