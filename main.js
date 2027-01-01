import { ActionRpgEngine } from './src/action_rpg.js';
import { soundEngine } from './sound.js';
import { AmbientVisualizer } from './ambient.js';

class GameApp {
  constructor() {
    this.engine = null;
    this.visualizer = null;
  }

  init() {
    const dungeonCanvas = document.getElementById('dungeon-canvas');
    const pixelfxCanvas = document.getElementById('pixelfx-canvas');
    const ambCanvas = document.getElementById('ambient-canvas');

    if (ambCanvas) {
      this.visualizer = new AmbientVisualizer(ambCanvas);
    }

    if (dungeonCanvas && pixelfxCanvas) {
      this.engine = new ActionRpgEngine(dungeonCanvas, pixelfxCanvas, {
        onUpdate: (stats) => this.updateHUD(stats),
        onCutin: () => this.showCutin(),
        onLevelUp: (level) => this.showLevelUpModal(level),
        onGameOver: (floor, shards) => this.showGameOver(floor, shards),
        onRelicFound: (relicName) => this.addRelicUI(relicName)
      });
    }

    this.bindDOM();
  }

  bindDOM() {
    // Sound toggle
    const btnSound = document.getElementById('btn-sound-toggle');
    const soundIcon = document.getElementById('sound-icon');
    if (btnSound) {
      btnSound.addEventListener('click', () => {
        const enabled = soundEngine.toggle();
        soundIcon.textContent = enabled ? '🔊' : '🔇';
      });
    }

    // Restart buttons
    document.getElementById('btn-restart')?.addEventListener('click', () => {
      if (confirm('深淵の第1層から再挑戦しますか？')) location.reload();
    });
    document.getElementById('btn-retry-game')?.addEventListener('click', () => {
      location.reload();
    });

    // Single intuitive ultimate action button
    document.getElementById('btn-cast-ultimate')?.addEventListener('click', () => {
      this.engine?.castUltimate();
    });

    // Companion interaction quote
    const comp = document.getElementById('lapis-companion');
    const speech = document.getElementById('lapis-speech');
    if (comp && speech) {
      comp.addEventListener('click', () => {
        soundEngine.playVoice('voice_greeting');
        const quotes = [
          '「星の経験値を集めると、星脈の恩恵を選べます！」',
          '「Spaceキーで回避しながら距離を取って魔法を放ちましょう」',
          '「ゲージが溜まったら、Eキーで必殺技【儚き絶唱】です！」',
          '「最深部の巨神を倒すと、次の深淵へ進めます……！」'
        ];
        speech.textContent = quotes[Math.floor(Math.random() * quotes.length)];
      });
    }
  }

  updateHUD(stats) {
    // HP Bar
    const hpPct = Math.max(0, Math.min(100, (stats.hp / stats.maxHp) * 100));
    document.getElementById('player-hp-fill').style.width = `${hpPct}%`;
    document.getElementById('player-hp-text').textContent = `${stats.hp}/${stats.maxHp}`;

    // XP Bar
    const xpPct = Math.max(0, Math.min(100, (stats.xp / stats.xpToNext) * 100));
    document.getElementById('player-xp-fill').style.width = `${xpPct}%`;
    document.getElementById('player-xp-text').textContent = `${stats.xp}/${stats.xpToNext}`;

    // Shards & Level & Floor
    document.getElementById('memory-shards-count').textContent = stats.shards.toLocaleString();
    document.getElementById('spirit-level').textContent = `Lv.${stats.level}`;
    document.getElementById('dungeon-floor-text').textContent = `第 ${stats.depth} 層`;

    // Ultimate Action Button Cooldown / Charge Mask
    const ultChargePct = Math.min(100, Math.round((stats.ultimate.charge / stats.ultimate.maxCharge) * 100));
    const ultText = document.getElementById('ult-charge-text');
    const ultMask = document.getElementById('ult-charge-mask');

    if (ultText) ultText.textContent = `${ultChargePct}%`;
    if (ultMask) ultMask.style.height = `${100 - ultChargePct}%`;
  }

  showLevelUpModal(level) {
    const modal = document.getElementById('levelup-modal');
    const container = document.getElementById('levelup-choices-container');
    if (!modal || !container) return;

    container.innerHTML = '';

    // Roguelike 3-choice upgrade options pool
    const pool = [
      { id: 'atk', icon: '⚔️', title: '星脈魔法の鋭化', desc: '通常魔法弾の威力が +6 増加する' },
      { id: 'hp', icon: '❤️', title: '生命の調律', desc: '最大HPが +30 増加し、HPが全回復する' },
      { id: 'spd', icon: '👢', title: '軽やかな天歩', desc: '基本移動速度が +15% 上昇する' },
      { id: 'fire_rate', icon: '⚡', title: '魔力律動の加速', desc: '魔法弾の連射速度が +20% 向上する' },
      { id: 'ult_charge', icon: '🌌', title: '絶唱の共鳴', desc: '必殺技ゲージが即座に全回復し、チャージ速度+25%' }
    ];

    // Pick 3 unique random choices
    const shuffled = [...pool].sort(() => 0.5 - Math.random()).slice(0, 3);

    shuffled.forEach(choice => {
      const btn = document.createElement('button');
      btn.className = 'upgrade-choice-btn';
      btn.innerHTML = `
        <div class="choice-icon">${choice.icon}</div>
        <div>
          <div class="choice-title">${choice.title}</div>
          <div class="choice-desc">${choice.desc}</div>
        </div>
      `;

      btn.addEventListener('click', () => {
        this.applyLevelUpUpgrade(choice.id);
        modal.classList.add('hidden');
        if (this.engine) this.engine.isPaused = false;
        soundEngine.playUpgradeSound();
      });

      container.appendChild(btn);
    });

    modal.classList.remove('hidden');
  }

  applyLevelUpUpgrade(choiceId) {
    if (!this.engine) return;
    const player = this.engine.player;

    if (choiceId === 'atk') {
      player.atk += 6;
    } else if (choiceId === 'hp') {
      player.maxHp += 30;
      player.hp = player.maxHp;
    } else if (choiceId === 'spd') {
      player.speed *= 1.15;
    } else if (choiceId === 'fire_rate') {
      // faster shoot cadence
      this.engine.shootTimer = 10;
    } else if (choiceId === 'ult_charge') {
      player.ultimate.charge = player.ultimate.maxCharge;
    }
  }

  showCutin() {
    const cutin = document.getElementById('cutin-layer');
    if (cutin) {
      cutin.classList.remove('hidden');
      setTimeout(() => cutin.classList.add('hidden'), 1800);
    }
  }

  showGameOver(floor, shards) {
    const modal = document.getElementById('gameover-modal');
    const stats = document.getElementById('gameover-stats');
    if (modal && stats) {
      stats.textContent = `第 ${floor} 層 / ${shards} 💎`;
      modal.classList.remove('hidden');
    }
  }

  addRelicUI(relicName) {
    const list = document.getElementById('acquired-relics-list');
    if (list) {
      const empty = list.querySelector('.empty-relic-hint');
      if (empty) empty.remove();

      const card = document.createElement('div');
      card.className = 'acquired-relic-card';
      card.textContent = `✦ ${relicName}`;
      list.appendChild(card);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const app = new GameApp();
  app.init();
});
