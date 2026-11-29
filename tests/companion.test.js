// LapisCompanion used to be imported but never instantiated, which tree-shook
// the whole dialogue catalogue out of the build. These tests keep the wiring
// alive: the controller must attach to existing markup (not duplicate it) and
// every dialogue category must actually be reachable.

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

let LapisCompanion;
let CHARACTER_DIALOGUES;
let window;

beforeEach(async () => {
  ({ window } = new JSDOM(
    `<!doctype html><html><body>
       <div id="lapis-companion">
         <div id="lapis-speech"></div>
         <img id="lapis-standing-img" />
       </div>
     </body></html>`,
    { pretendToBeVisual: true }
  ));
  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  // jsdom has no audio playback; the companion voices go through Audio elements.
  globalThis.Audio = class {
    constructor() {
      this.volume = 1;
      this.currentTime = 0;
      this.preload = '';
    }
    play() {
      return Promise.resolve();
    }
  };
  vi.resetModules();
  ({ LapisCompanion } = await import('../companion.js'));
  ({ CHARACTER_DIALOGUES } = await import('../dialogues.js'));
});

function mount() {
  const el = window.document.getElementById('lapis-companion');
  return { el, companion: new LapisCompanion(el) };
}

describe('LapisCompanion', () => {
  it('attaches to the existing markup instead of appending a duplicate', () => {
    const before = window.document.querySelectorAll('#lapis-companion').length;
    mount();
    expect(window.document.querySelectorAll('#lapis-companion').length).toBe(before);
  });

  it('resolves the speech bubble and figure from the page', () => {
    const { companion } = mount();
    expect(companion.speechEl).toBe(window.document.getElementById('lapis-speech'));
    expect(companion.figureEl).toBe(window.document.getElementById('lapis-standing-img'));
  });

  it.each(['tap', 'combo', 'danger', 'burst_and_victory'])(
    'can pick a line from the %s pool',
    (category) => {
      const { companion } = mount();
      const line = companion.pick(category);
      expect(typeof line).toBe('string');
      expect(CHARACTER_DIALOGUES.lapis[category]).toContain(line);
    }
  );

  it('survives a missing dialogue pool', () => {
    const { companion } = mount();
    companion.dialoguePool = {};
    expect(companion.pick('tap')).toBeNull();
    expect(() => companion.triggerReaction('tap')).not.toThrow();
  });

  it('shows a reaction line when tapped', () => {
    const { companion } = mount();
    const speech = window.document.getElementById('lapis-speech');
    companion.triggerReaction('tap');
    expect(speech.textContent).not.toBe('');
    expect(speech.classList.contains('visible')).toBe(true);
  });

  it('reports interaction through the callback', () => {
    const onInteract = vi.fn();
    const el = window.document.getElementById('lapis-companion');
    new LapisCompanion(el, onInteract).triggerReaction('tap');
    expect(onInteract).toHaveBeenCalledOnce();
  });

  it('fires on a real click on the companion element', () => {
    const onInteract = vi.fn();
    const el = window.document.getElementById('lapis-companion');
    new LapisCompanion(el, onInteract);
    el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    expect(onInteract).toHaveBeenCalled();
  });

  it.each([
    ['hit', 'shake'],
    ['victory', 'jump'],
    ['super', 'jump']
  ])('animates the figure on %s', (type, cls) => {
    const { companion } = mount();
    companion.triggerReaction(type);
    expect(companion.figureEl.classList.contains(cls)).toBe(true);
  });
});
