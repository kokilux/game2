import { CHARACTER_DIALOGUES } from './dialogues.js';
import { soundEngine } from './sound.js';

/**
 * Controller for the Lapis companion that already lives in index.html
 * (#lapis-companion > #lapis-speech / #lapis-standing-img).
 *
 * This used to be a self-building widget that injected its own markup and was
 * never instantiated, so the 100+ dialogue lines in dialogues.js and every voice
 * clip were dead weight, and the `if (this.companion)` guards in main.js never
 * fired. It now attaches to the existing, already-styled markup instead of
 * appending a second, unstyled copy.
 */
export class LapisCompanion {
  /**
   * @param {HTMLElement} containerEl  #lapis-companion
   * @param {(type: string) => void} [onInteract]
   */
  constructor(containerEl, onInteract) {
    this.container = containerEl;
    this.onInteract = onInteract;
    this.dialoguePool = CHARACTER_DIALOGUES.lapis;
    this.speechEl = document.getElementById('lapis-speech');
    this.figureEl = document.getElementById('lapis-standing-img') || containerEl;
    this.timers = { speech: null, reaction: null, blush: null };
    this.bindEvents();
  }

  bindEvents() {
    if (!this.container) return;
    this.container.addEventListener('click', (e) => {
      e.stopPropagation();
      this.triggerReaction('tap');
    });
  }

  /** Pick a random line from a category, falling back to a sensible default. */
  pick(category) {
    const pool = this.dialoguePool && this.dialoguePool[category];
    if (!Array.isArray(pool) || pool.length === 0) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  speak(text, duration = 3000) {
    if (!this.speechEl || !text) return;
    this.speechEl.textContent = text;
    this.speechEl.classList.add('visible');
    clearTimeout(this.timers.speech);
    this.timers.speech = setTimeout(() => {
      this.speechEl.classList.remove('visible');
    }, duration);
  }

  /** Briefly add a CSS class to the figure, restarting the animation if needed. */
  flashClass(cls, duration) {
    const el = this.figureEl;
    if (!el) return;
    el.classList.remove('jump', 'shake', 'blush');
    // Force a reflow so re-adding the class replays the animation.
    void el.offsetWidth;
    el.classList.add(cls);
    clearTimeout(this.timers.reaction);
    this.timers.reaction = setTimeout(() => el.classList.remove(cls), duration);
  }

  /**
   * @param {'tap'|'cheer'|'super'|'hit'|'victory'} type
   */
  triggerReaction(type = 'cheer') {
    if (!this.container) return;

    switch (type) {
      case 'tap':
        soundEngine.playVoice('voice_greeting');
        this.flashClass('blush', 1200);
        this.speak(this.pick('tap'), 3600);
        if (this.onInteract) this.onInteract();
        break;

      case 'hit':
        this.flashClass('shake', 700);
        this.speak(this.pick('danger'), 3500);
        break;

      case 'victory':
        this.flashClass('jump', 900);
        this.speak(this.pick('burst_and_victory'), 4000);
        break;

      case 'super':
        this.flashClass('jump', 900);
        this.speak(this.pick('combo'), 3200);
        break;

      case 'cheer':
      default:
        this.flashClass('jump', 700);
        this.speak(this.pick('combo'), 3200);
        break;
    }
  }
}
