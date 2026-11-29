// The boss countdown is the single most punishing piece of the game: when it
// runs while a modal is open, the player is penalised for reading. These tests
// pin down when it may and may not advance.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { JSDOM } from 'jsdom';

let EphemereGame;

beforeEach(async () => {
  // pretendToBeVisual matters: jsdom reports document.hidden === true by
  // default, which would make every case look 'paused'.
  const { window } = new JSDOM('<!doctype html><html><body></body></html>', {
    pretendToBeVisual: true
  });
  globalThis.window = window;
  globalThis.document = window.document;
  // Node already provides a real `performance`; overriding it with jsdom's
  // wrapper recurses.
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
  ({ EphemereGame } = await import('../main.js'));
});

function modal(hidden) {
  const el = document.createElement('div');
  el.className = hidden ? 'modal-backdrop hidden' : 'modal-backdrop';
  return el;
}

function makeGame({ bossHp = 500, storyHidden = true, victoryHidden = true } = {}) {
  const game = new EphemereGame();
  game.dom = { storyModal: modal(storyHidden), victoryModal: modal(victoryHidden) };
  game.state.bossHp = bossHp;
  return game;
}

describe('isBossTimerPaused()', () => {
  it('runs while the player is actually playing', () => {
    expect(makeGame().isBossTimerPaused()).toBe(false);
  });

  it('pauses while the story modal is up', () => {
    expect(makeGame({ storyHidden: false }).isBossTimerPaused()).toBe(true);
  });

  it('pauses on the victory modal', () => {
    expect(makeGame({ bossHp: 0, victoryHidden: false }).isBossTimerPaused()).toBe(true);
  });

  it('pauses when the boss is dead even if no modal is shown yet', () => {
    expect(makeGame({ bossHp: 0 }).isBossTimerPaused()).toBe(true);
  });

  it('pauses when the tab is in the background', () => {
    const spy = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    try {
      expect(makeGame().isBossTimerPaused()).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });

  it('tolerates missing modal references', () => {
    const game = makeGame();
    game.dom = {};
    expect(game.isBossTimerPaused()).toBe(false);
  });
});

describe('boss countdown advance', () => {
  it('does not move the countdown while paused', () => {
    const game = makeGame({ storyHidden: false });
    const start = game.state.bossAttackTimer;

    vi.useFakeTimers();
    // Stand in for the interval body's guard without booting the whole game.
    const tick = () => {
      if (game.isBossTimerPaused()) return;
      game.state.bossAttackTimer -= 0.1;
    };
    for (let i = 0; i < 50; i++) tick();
    vi.useRealTimers();

    expect(game.state.bossAttackTimer).toBe(start);
  });
});
