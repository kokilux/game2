import { GameState } from './state.js';
import { asset } from './assets.js';
import { soundEngine } from './sound.js';
import { AmbientVisualizer } from './ambient.js';
import { GameRecorder } from './recorder.js';
import { RingFieldEngine } from './ring_field.js';
import { LapisCompanion } from './companion.js';
import { PixelFxBridge } from './src/pixelfx_bridge.js';
import confetti from 'canvas-confetti';

/** Boss countdown (s) at which the incoming-attack warning plays. */
const BOSS_WARNING_AT = 2.0;

/** How long 刻の逆行 rewinds time for (ms). */
export const REVERSAL_WINDOW_MS = 6000;

export class EphemereGame {
  constructor() {
    this.state = new GameState();
    this.visualizer = null;
    this.recorder = null;
    this.ringEngine = null;
    this.companion = null;
    this.pixelfx = null;
    this.dom = {};

    this.bossTimerInterval = null;
    // Debounced persistence: shards are earned far more often than a boss dies,
    // so saving only on boss kill lost every bit of a run to a reload.
    this.saveTimer = null;
    this.SAVE_DEBOUNCE_MS = 2000;
  }

  /** Coalesced save: many shard gains in a row collapse into one write. */
  scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.state.save();
    }, this.SAVE_DEBOUNCE_MS);
  }

  /** Persist immediately (page hide / unload paths cannot wait for a timer). */
  flushSave() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.state.save();
  }

  init() {
    this.state.load();
    this.cacheDom();
    this.bindEvents();
    this.renderHeader();
    this.renderBoss();
    this.renderTranscendence();
    this.renderUpgrades();
    this.renderRelics();

    // Mount Concentric Astral Dial Field
    const dialCanvas = document.getElementById('dial-canvas');
    const pixelfxCanvas = document.getElementById('pixelfx-canvas');
    const astralArena = document.getElementById('astral-arena');
    const battleStage = document.getElementById('battle-stage');

    if (pixelfxCanvas) {
      this.pixelfx = new PixelFxBridge(pixelfxCanvas);
    }

    if (dialCanvas && astralArena) {
      this.ringEngine = new RingFieldEngine(
        dialCanvas,
        astralArena,
        (result) => this.handleRingChainResolved(result),
        (count, isClosed, color) => this.handleRingComboStep(count, isClosed, color)
      );

    }

    // Companion controller: wires the 100+ dialogue lines and voice clips to the
    // companion markup that already exists in index.html.
    const companionMount = document.getElementById('lapis-companion');
    if (companionMount) {
      this.companion = new LapisCompanion(companionMount);
    }

    // Setup ambient background visualizer
    const ambCanvas = document.getElementById('ambient-canvas');
    if (ambCanvas) {
      this.visualizer = new AmbientVisualizer(ambCanvas);
    }

    // Mount recorder UI (optional dev tooling: must never block the game itself)
    try {
      this.recorder = new GameRecorder(document.getElementById('web-game-wrapper'));
      this.recorder.mountUI();
    } catch (err) {
      console.warn('Recorder unavailable:', err);
      this.recorder = null;
    }

    // Boss Countdown Loop
    this.startBossTimer();

    this.cutinLayer = document.getElementById('cutin-layer');
    if (this.cutinLayer) {
      const cutinImg = this.cutinLayer.querySelector('img');
      if (cutinImg) {
        cutinImg.src = asset('lapis_cyber_burst.webp');
      }
    }

    // Never lose a session to a tab close, a phone lock or a backgrounding.
    window.addEventListener('pagehide', () => this.flushSave());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.flushSave();
    });

    // Initial Story modal
    if (this.state.depth === 1 && this.state.memoryShards === 0) {
      this.showStoryModal(
        'ラピス',
        asset('character_lapis.webp'),
        '「旅人さん……目を覚まして。\n天球に浮かぶ同心円の軌道をなぞり、星脈を紡いでください。\n星々を一周させて環を閉じると、【日蝕解放（COSMIC ECLIPSE）】が巻き起こります……」'
      );
    }
  }

  cacheDom() {
    this.dom = {
      shardsCount: document.getElementById('memory-shards-count'),
      spiritLevel: document.getElementById('spirit-level'),
      bossName: document.getElementById('boss-name'),
      bossTitle: document.getElementById('boss-title'),
      currentDepth: document.getElementById('current-depth'),
      bossAvatar: document.getElementById('boss-standing-img'),
      bossHpText: document.getElementById('boss-hp-text'),
      bossHpFill: document.getElementById('boss-hp-fill'),
      bossAttackTimer: document.getElementById('boss-attack-timer'),
      bossAttackFill: document.getElementById('boss-attack-fill'),
      resonancePct: document.getElementById('resonance-pct'),
      resonanceFill: document.getElementById('resonance-fill'),
      chainIndicator: document.getElementById('chain-indicator'),
      chainCount: document.getElementById('chain-count'),
      loopBadge: document.getElementById('loop-badge'),
      floatLayer: document.getElementById('float-damage-layer'),
      cutinLayer: document.getElementById('cutin-layer'),
      transcendenceGainVal: document.getElementById('transcendence-gain-val'),
      transcendenceOwnedVal: document.getElementById('transcendence-owned-val'),
      btnDoTranscendence: document.getElementById('btn-do-transcendence'),
      transcendenceTree: document.getElementById('transcendence-tree'),
      upgradesList: document.getElementById('upgrades-list'),
      relicsList: document.getElementById('relics-list'),
      storyModal: document.getElementById('story-modal'),
      modalSpeaker: document.getElementById('modal-speaker'),
      modalDialogue: document.getElementById('modal-dialogue'),
      modalCharImg: document.getElementById('modal-char-img'),
      btnModalNext: document.getElementById('btn-modal-next'),
      victoryModal: document.getElementById('victory-modal'),
      victoryTitle: document.getElementById('victory-title'),
      victoryDesc: document.getElementById('victory-desc'),
      victoryReward: document.getElementById('victory-reward'),
      btnNextDepth: document.getElementById('btn-next-depth'),
      btnSoundToggle: document.getElementById('btn-sound-toggle'),
      soundIcon: document.getElementById('sound-icon'),
      btnReset: document.getElementById('btn-reset'),
      skillReversal: document.getElementById('skill-reversal'),
      skillAlign: document.getElementById('skill-align'),
      skillBurst: document.getElementById('skill-burst'),
      skillReversalCd: document.getElementById('skill-reversal-cd'),
      skillCrystallizeCd: document.getElementById('skill-crystallize-cd'),
      a11yLive: document.getElementById('a11y-live')
    };
  }

  bindEvents() {
    // Web Right Sidebar Tab Switcher
    const tabs = Array.from(document.querySelectorAll('.sidebar-tabs .tab-btn'));

    const selectTab = (btn, { focus = false } = {}) => {
      tabs.forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.sidebar-tab-content').forEach(c => c.classList.remove('active'));
      btn.classList.add('active');

      const tabTarget = btn.getAttribute('data-web-tab');
      const content = document.getElementById(tabTarget);
      if (content) {
        content.classList.add('active');
        if (tabTarget === 'tab-transcendence') this.renderTranscendence();
        else if (tabTarget === 'tab-upgrades') this.renderUpgrades();
        else if (tabTarget === 'tab-relics') this.renderRelics();
      }

      // Keep the ARIA state in step with the visual state.
      tabs.forEach(b => b.setAttribute('aria-selected', String(b === btn)));
      btn.setAttribute('tabindex', '0');
      tabs.filter(b => b !== btn).forEach(b => b.setAttribute('tabindex', '-1'));
      if (focus) btn.focus();

      soundEngine.init();
    };

    tabs.forEach((btn, index) => {
      btn.addEventListener('click', () => selectTab(btn));
      // Tabs must be operable from the keyboard, as the tablist role promises.
      btn.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = tabs[(index + 1) % tabs.length];
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = tabs[(index - 1 + tabs.length) % tabs.length];
        else if (e.key === 'Home') next = tabs[0];
        else if (e.key === 'End') next = tabs[tabs.length - 1];
        if (next) {
          e.preventDefault();
          selectTab(next, { focus: true });
        }
      });
    });

    // The companion is now a real control (role=button), so it must respond to
    // Enter/Space as well as a pointer.
    const companionControl = document.getElementById('lapis-companion');
    if (companionControl) {
      companionControl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault();
          if (this.companion) this.companion.triggerReaction('tap');
        }
      });
    }

    this.dom.btnSoundToggle.addEventListener('click', () => {
      const enabled = soundEngine.toggle();
      this.dom.soundIcon.textContent = enabled ? '🔊' : '🔇';
    });

    this.dom.btnReset.addEventListener('click', () => {
      if (confirm('記憶をすべて手放し、最初の黄昏へと還りますか？')) {
        this.state.reset();
      }
    });

    this.dom.btnModalNext.addEventListener('click', () => {
      this.dom.storyModal.classList.add('hidden');
      soundEngine.startAmbientMusic();
    });

    this.dom.btnNextDepth.addEventListener('click', () => {
      this.advanceToNextDepth();
    });

    // Transcendence button
    this.dom.btnDoTranscendence.addEventListener('click', () => {
      const gain = this.state.calcTranscendenceGain();
      if (confirm(`世界を再誕させ、${gain} 個の「昇華の星種⭐」を受け取りますか？（現在の階層と雫はリセットされますが、永続強化が手に入ります）`)) {
        this.state.doTranscendence();
        soundEngine.playBurstFanfare();
        this.renderHeader();
        this.renderBoss();
        this.renderTranscendence();
        this.renderUpgrades();
        const firstTab = document.querySelector('.sidebar-tabs .tab-btn[data-web-tab="tab-upgrades"]');
        if (firstTab) firstTab.click();
      }
    });

    // Skills
    this.dom.skillReversal.addEventListener('click', () => this.useSkillReversal());
    this.dom.skillAlign.addEventListener('click', () => this.useSkillAlign());
    this.dom.skillBurst.addEventListener('click', () => this.useSkillBurst());
  }

  /**
   * Announce state changes that are otherwise purely visual (damage, boss HP,
   * combo, dialogue). Screen-reader users previously got nothing at all.
   */
  announce(message) {
    if (!this.dom.a11yLive || !message) return;
    // Re-assigning identical text does not re-announce; clear first.
    this.dom.a11yLive.textContent = '';
    const region = this.dom.a11yLive;
    // A microtask is enough to let the clear land before the new text.
    Promise.resolve().then(() => {
      region.textContent = message;
    });
  }

  handleRingComboStep(count, isClosed, color) {
    if (count > 1) {
      this.dom.chainIndicator.classList.add('visible');
      this.dom.chainCount.textContent = count;
      // All companion reactions go through the controller, so the dialogue pools
      // and animation resets live in one place.
      if (isClosed) {
        this.announce(`星脈 ${count} 連鎖、環を閉じて日蝕解放！`);
        this.dom.loopBadge.classList.add('active');
        if (this.companion) this.companion.speak('「すごいです！日蝕の環が閉じました！」', 2500);
      } else {
        this.dom.loopBadge.classList.remove('active');
      }

      if (count === 6 && !isClosed) {
        soundEngine.playVoice('voice_link');
        if (this.companion) this.companion.speak('「星脈、繋がって……！お願い！」', 2500);
      }
    } else {
      this.dom.chainIndicator.classList.remove('visible');
    }
  }

  handleRingChainResolved({ count, isClosed, color, nodes }) {
    const stats = this.state.calcStats();
    let damage = stats.baseDmg * count * Math.pow(stats.chainPow, Math.max(0, count - 1));
    let shardReward = Math.max(1, Math.round(count * 3.0 * stats.shardMult));

    if (isClosed) {
      damage *= stats.loopPow;
      shardReward *= 2.5;
      this.state.bossAttackTimer = Math.min(this.state.bossAttackMax, this.state.bossAttackTimer + 4.5);
      soundEngine.playVoice('voice_eclipse');
    }

    if (this.isTimeReversed()) damage *= 1.5; // 刻の逆行 damage window

    damage = Math.max(1, Math.round(damage));
    shardReward = Math.round(shardReward);

    const resAdd = (count * 5 + (isClosed ? 20 : 0)) * (1 + (this.state.upgrades.tapPower.lvl - 1) * 0.1);
    this.state.resonance = Math.min(this.state.resonanceMax, this.state.resonance + resAdd);

    this.state.memoryShards += shardReward;

    const midNode = nodes && nodes.length > 0 ? nodes[Math.floor(nodes.length / 2)] : { x: 100, y: 100 };
    const arenaRect = document.getElementById('astral-arena').getBoundingClientRect();
    this.dealDamage(damage, isClosed, arenaRect.left + midNode.x, arenaRect.top + midNode.y, isClosed);

    // Trigger PixelFX pixel-art retro effects!
    if (this.pixelfx) {
      if (isClosed) {
        this.pixelfx.playEclipseNova(midNode.x, midNode.y);
      } else {
        this.pixelfx.playHit(midNode.x, midNode.y, count >= 3);
      }
    }

    if (this.visualizer) {
      nodes.forEach(n => {
        this.visualizer.createBurst(arenaRect.left + n.x, arenaRect.top + n.y, '#38bdf8', 12);
      });
    }

    this.dom.chainIndicator.classList.remove('visible');
    this.dom.loopBadge.classList.remove('active');
    this.renderHeader();
    this.renderResonance();
    this.updateUpgradesAvailability();
    this.scheduleSave();
  }

  startBossTimer() {
    clearInterval(this.bossTimerInterval);
    // Elapsed real time, not tick counts: background tabs get their timers
    // throttled, and counting ticks would silently slow the boss down.
    this.lastBossTick = performance.now();

    this.bossTimerInterval = setInterval(() => {
      if (this.isBossTimerPaused()) {
        // Keep the baseline moving so a pause doesn't dump a huge delta on resume.
        this.lastBossTick = performance.now();
        return;
      }

      const now = performance.now();
      const elapsed = Math.min((now - this.lastBossTick) / 1000, 1.0); // clamp long stalls
      this.lastBossTick = now;
      if (elapsed <= 0) return;

      const before = this.state.bossAttackTimer;
      this.state.bossAttackTimer -= elapsed;

      // Crossing the warning threshold, rather than landing inside it on one
      // exact tick, so the cue cannot be missed by a long frame.
      if (before > BOSS_WARNING_AT && this.state.bossAttackTimer <= BOSS_WARNING_AT) {
        soundEngine.playWarningDrone();
      }

      if (this.state.bossAttackTimer <= 0) {
        this.triggerBossOblivionWave();
        this.state.bossAttackTimer = this.state.bossAttackMax;
      }

      this.renderBoss();
      this.updateSkillCooldowns();
    }, 100);
  }

  /**
   * The countdown must not run while the player is reading a modal, choosing an
   * upgrade, or has the tab in the background. Without this, a first-time player
   * was hit by the boss before they had finished the tutorial dialogue.
   */
  isBossTimerPaused() {
    if (document.hidden) return true;
    if (this.isTimeReversed()) return true; // 刻の逆行 freezes the countdown
    if (this.state.bossHp <= 0) return true; // victory modal / between depths
    const modals = [this.dom.storyModal, this.dom.victoryModal];
    return modals.some((m) => m && !m.classList.contains('hidden'));
  }

  triggerBossOblivionWave() {
    soundEngine.playHitSound(true);
    soundEngine.playVoice('voice_hit');
    if (this.companion) this.companion.triggerReaction('hit');

    const arena = document.getElementById('astral-arena');
    if (arena) {
      arena.style.animation = 'shake 0.4s both';
      setTimeout(() => arena.style.animation = '', 400);
    }

    const lostShards = Math.min(this.state.memoryShards, Math.round(15 + this.state.depth * 8));
    this.state.memoryShards -= lostShards;
    this.state.resonance = Math.max(0, this.state.resonance - 25);

    const rect = this.dom.bossAvatar.getBoundingClientRect();
    this.showDamagePop(`忘却波: -${lostShards}💎`, true, rect.left + rect.width / 2, rect.top + rect.height / 2, true);

    this.renderHeader();
    this.renderResonance();
    this.scheduleSave();
  }

  dealDamage(amount, isCrit, clientX, clientY, isSupernova = false) {
    this.state.bossHp = Math.max(0, this.state.bossHp - amount);
    soundEngine.playHitSound(isCrit);

    const bossEntity = document.getElementById('boss-entity');
    if (bossEntity) {
      bossEntity.classList.remove('hit');
      void bossEntity.offsetWidth;
      bossEntity.classList.add('hit');
      setTimeout(() => bossEntity.classList.remove('hit'), 300);
    }

    this.showDamagePop(amount, isCrit, clientX, clientY, isSupernova);
    this.renderBoss();
    this.announce(
      `${isSupernova ? '絶唱！' : ''}${amount} ダメージ。ボス残りHP ${Math.ceil(this.state.bossHp)}。`
    );

    if (this.state.bossHp <= 0) {
      this.handleBossDefeat();
    }
  }

  showDamagePop(text, isCrit, x, y, isSupernova = false) {
    const pop = document.createElement('div');
    pop.className = `damage-pop ${isCrit ? 'crit' : ''} ${isSupernova ? 'supernova' : ''}`;
    pop.textContent = typeof text === 'number' ? (isSupernova ? `ECLIPSE! -${text}` : (isCrit ? `CRIT! -${text}` : `-${text}`)) : text;
    pop.style.left = `${x - 30 + (Math.random() * 40 - 20)}px`;
    pop.style.top = `${y - 40}px`;

    this.dom.floatLayer.appendChild(pop);
    setTimeout(() => pop.remove(), 900);
  }

  // Skills
  useSkillReversal() {
    const now = Date.now();
    const sk = this.state.skills.reversal;
    if (now - sk.lastUsed < this.state.skillCooldownMs('reversal')) return;

    sk.lastUsed = now;
    // The skill's whole promise is a window of rewound time: while it is open the
    // boss countdown is frozen (see isBossTimerPaused) and chains deal extra
    // damage. Before this, activeUntil was written and never read anywhere, so
    // the skill was only a sound effect.
    sk.activeUntil = now + REVERSAL_WINDOW_MS;
    this.state.bossAttackTimer = Math.min(this.state.bossAttackMax, this.state.bossAttackTimer + 2.0);

    soundEngine.playGlassTone(880, 0.1, 0.8);
    this.dom.skillReversal.classList.add('active');

    // Trigger PixelFX Mana/Chrono Burst at center of astral arena
    if (this.pixelfx && this.ringEngine) {
      this.pixelfx.playChronoBurst(this.ringEngine.center.x, this.ringEngine.center.y);
    }

    setTimeout(() => {
      this.dom.skillReversal.classList.remove('active');
    }, REVERSAL_WINDOW_MS);

    this.updateSkillCooldowns();
  }

  /** True while 刻の逆行 has rewound time. */
  isTimeReversed() {
    return Date.now() < this.state.skills.reversal.activeUntil;
  }

  useSkillAlign() {
    const now = Date.now();
    const sk = this.state.skills.crystallize;
    if (now - sk.lastUsed < this.state.skillCooldownMs('crystallize')) return;

    sk.lastUsed = now;
    soundEngine.playGlassTone(1200, 0.12, 1.2);

    if (this.ringEngine) {
      this.ringEngine.rotateRing(1, Math.PI / 4);
      this.ringEngine.rotateRing(2, -Math.PI / 6);

      // Trigger PixelFX Golden Sunburst alignment wave
      if (this.pixelfx) {
        this.pixelfx.playAlignSunburst(this.ringEngine.center.x, this.ringEngine.center.y);
      }
    }

    this.updateSkillCooldowns();
  }

  useSkillBurst() {
    if (this.state.resonance < this.state.resonanceMax) return;
    this.state.resonance = 0;
    this.renderResonance();

    soundEngine.playBurstFanfare();
    soundEngine.playVoice('voice_burst');
    if (this.companion) this.companion.triggerReaction('super');

    this.dom.cutinLayer.classList.remove('hidden');
    setTimeout(() => {
      this.dom.cutinLayer.classList.add('hidden');
    }, 1800);

    let burstDmg = Math.round(this.state.bossMaxHp * 0.55);
    if (this.state.relics[3].unlocked) burstDmg *= 2;

    const rect = this.dom.bossAvatar.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    this.dealDamage(burstDmg, true, cx, cy, true);

    // Trigger PixelFX Ultimate Frost Nova & Lightning Burst
    if (this.pixelfx && this.ringEngine) {
      this.pixelfx.playUltimateBurst(this.ringEngine.center.x, this.ringEngine.center.y);
    }

    confetti({
      particleCount: 140,
      spread: 85,
      origin: { y: 0.35 },
      colors: ['#38bdf8', '#c084fc', '#fde047', '#2dd4bf']
    });

    if (this.visualizer) {
      this.visualizer.createBurst(cx, cy, '#fde047', 80);
    }
  }

  updateSkillCooldowns() {
    const now = Date.now();

    // Read the *effective* cooldown (relic-adjusted), not the raw base value.
    const setCooldown = (skillKey, el, bar) => {
      if (!el || !bar) return;
      const cd = this.state.skillCooldownMs(skillKey);
      const passed = now - this.state.skills[skillKey].lastUsed;
      if (passed < cd) {
        bar.style.height = `${100 - (passed / cd) * 100}%`;
        el.disabled = true;
      } else {
        bar.style.height = '0%';
        el.disabled = false;
      }
    };

    setCooldown('reversal', this.dom.skillReversal, this.dom.skillReversalCd);
    setCooldown('crystallize', this.dom.skillAlign, this.dom.skillCrystallizeCd);

    this.dom.skillBurst.disabled = (this.state.resonance < this.state.resonanceMax);
  }

  handleBossDefeat() {
    const bossData = this.state.bosses[(this.state.depth - 1) % this.state.bosses.length];
    const reward = Math.round(bossData.reward * Math.pow(1.35, this.state.depth - 1));
    this.state.memoryShards += reward;

    confetti({
      particleCount: 120,
      spread: 90,
      origin: { y: 0.4 },
      colors: ['#38bdf8', '#a855f7', '#fbbf24', '#2dd4bf']
    });

    this.state.relics.forEach(r => {
      if (r.reqDepth && this.state.depth + 1 >= r.reqDepth) {
        r.unlocked = true;
      }
    });

    this.state.save();

    this.dom.victoryTitle.textContent = `星盤調律完了：深度 ${this.state.depth}m`;
    this.dom.victoryDesc.textContent = `「${bossData.name}」の忘却は解かれ、光の記憶となって心に宿りました。`;
    this.dom.victoryReward.textContent = `+${reward} 💎 記憶の雫`;
    this.dom.victoryModal.classList.remove('hidden');
    this.announce(`深度 ${this.state.depth} の巨神を調律しました。報酬 ${reward} 記憶の雫。`);
  }

  advanceToNextDepth() {
    this.dom.victoryModal.classList.add('hidden');
    this.state.depth++;
    this.state.spiritLevel = Math.floor(this.state.depth * 1.5);
    this.state.setupBossForDepth();
    this.state.save();

    this.renderHeader();
    this.renderBoss();
    this.renderRelics();
    if (this.ringEngine) {
      this.ringEngine.spawnAllNodes();
    }
  }

  showStoryModal(speaker, avatar, text) {
    this.dom.modalSpeaker.textContent = speaker;
    this.dom.modalCharImg.src = avatar;
    this.dom.modalDialogue.textContent = text;
    this.dom.storyModal.classList.remove('hidden');
  }

  renderHeader() {
    this.dom.shardsCount.textContent = this.state.memoryShards.toLocaleString();
    this.dom.spiritLevel.textContent = `Lv.${this.state.spiritLevel}`;
  }

  renderBoss() {
    const bossData = this.state.bosses[(this.state.depth - 1) % this.state.bosses.length];
    this.dom.bossName.textContent = bossData.name;
    this.dom.bossTitle.textContent = bossData.title;
    this.dom.bossAvatar.src = bossData.avatar;
    this.dom.currentDepth.textContent = `深度: ${this.state.depth}.0m`;

    this.dom.bossHpText.textContent = `${Math.ceil(this.state.bossHp).toLocaleString()} / ${this.state.bossMaxHp.toLocaleString()}`;
    const hpPct = Math.max(0, Math.min(100, (this.state.bossHp / this.state.bossMaxHp) * 100));
    this.dom.bossHpFill.style.width = `${hpPct}%`;

    this.dom.bossAttackTimer.textContent = `${Math.max(0, this.state.bossAttackTimer).toFixed(1)}s`;
    const attackPct = Math.max(0, Math.min(100, (1 - this.state.bossAttackTimer / this.state.bossAttackMax) * 100));
    this.dom.bossAttackFill.style.width = `${attackPct}%`;
  }

  renderResonance() {
    const pct = Math.round((this.state.resonance / this.state.resonanceMax) * 100);
    this.dom.resonancePct.textContent = `${pct}%`;
    this.dom.resonanceFill.style.width = `${pct}%`;
    this.updateSkillCooldowns();
  }

  renderTranscendence() {
    const gain = this.state.calcTranscendenceGain();
    this.dom.transcendenceGainVal.textContent = `+${gain} ⭐`;
    this.dom.transcendenceOwnedVal.textContent = `${this.state.astralSeeds} ⭐`;

    const tree = this.dom.transcendenceTree;
    tree.innerHTML = '';

    for (let k in this.state.perks) {
      const perk = this.state.perks[k];
      const card = document.createElement('div');
      card.className = 'perk-card';
      card.innerHTML = `
        <div class="perk-left">
          <div class="perk-icon">${perk.icon}</div>
          <div>
            <div class="perk-title">${perk.name}</div>
            <div class="perk-desc">${perk.desc}</div>
            <div class="perk-lvl">習得ランク: Rank ${perk.lvl}</div>
          </div>
        </div>
        <button class="btn-buy-perk" data-id="${perk.id}">
          <span>習得</span>
          <span>${perk.cost} ⭐</span>
        </button>
      `;

      const btn = card.querySelector('.btn-buy-perk');
      btn.disabled = this.state.astralSeeds < perk.cost;
      btn.addEventListener('click', () => {
        if (this.state.astralSeeds >= perk.cost) {
          this.state.astralSeeds -= perk.cost;
          perk.lvl++;
          perk.cost = Math.round(perk.cost * 1.8);
          soundEngine.playUpgradeSound();
          this.renderTranscendence();
          this.state.save();
        }
      });
      tree.appendChild(card);
    }
  }

  renderUpgrades() {
    const list = this.dom.upgradesList;
    list.innerHTML = '';

    for (let key in this.state.upgrades) {
      const upg = this.state.upgrades[key];
      const card = document.createElement('div');
      card.className = 'upgrade-card';
      card.innerHTML = `
        <div class="upgrade-left">
          <div class="upgrade-icon-box">${upg.icon}</div>
          <div>
            <div class="upgrade-title">${upg.name}</div>
            <div class="upgrade-desc">${upg.desc}</div>
            <div class="upgrade-lvl">強化段階: Lv.${upg.lvl}</div>
          </div>
        </div>
        <button class="btn-buy-upgrade" data-id="${upg.id}">
          <span>強化</span>
          <span>${upg.cost} 💎</span>
        </button>
      `;

      card.querySelector('.btn-buy-upgrade').addEventListener('click', () => this.buyUpgrade(upg.id));
      list.appendChild(card);
    }
    this.updateUpgradesAvailability();
  }

  updateUpgradesAvailability() {
    for (let key in this.state.upgrades) {
      const upg = this.state.upgrades[key];
      const btn = document.querySelector(`.btn-buy-upgrade[data-id="${upg.id}"]`);
      if (btn) btn.disabled = this.state.memoryShards < upg.cost;
    }
  }

  buyUpgrade(id) {
    const upg = this.state.upgrades[id];
    if (this.state.memoryShards >= upg.cost) {
      this.state.memoryShards -= upg.cost;
      upg.lvl++;
      upg.cost = Math.round(upg.cost * upg.mult);
      soundEngine.playUpgradeSound();

      this.renderHeader();
      this.renderUpgrades();
      this.state.save();
    }
  }

  renderRelics() {
    const list = this.dom.relicsList;
    list.innerHTML = '';

    this.state.relics.forEach(r => {
      const card = document.createElement('div');
      card.className = `relic-card ${r.unlocked ? '' : 'locked'}`;
      card.innerHTML = `
        <div class="relic-icon">${r.icon}</div>
        <div class="relic-name">${r.unlocked ? r.name : '封印された遺物'}</div>
        <div class="relic-effect">${r.unlocked ? r.effect : `深度 ${r.reqDepth}m 到達で解放`}</div>
        <div class="relic-lore">${r.unlocked ? r.lore : '未だ光を見出せぬ世界の残滓。'}</div>
      `;
      list.appendChild(card);
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const game = new EphemereGame();
  game.init();
  window.__EPHEMERE__ = game;
});
