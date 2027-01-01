import { ActionRpgEngine } from './src/action_rpg.js';
import { soundEngine } from './sound.js';
import { AmbientVisualizer } from './ambient.js';
import { GameRecorder } from './recorder.js';

class GameApp {
  constructor() {
    this.engine = null;
    this.visualizer = null;
    this.recorder = null;

    this.upgrades = {
      atk: { lvl: 1, cost: 30 },
      hp: { lvl: 1, cost: 40 },
      mp: { lvl: 1, cost: 35 },
      spd: { lvl: 1, cost: 50 }
    };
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
        onGameOver: (floor, shards) => this.showGameOver(floor, shards),
        onRelicFound: (relicName) => this.addRelicUI(relicName)
      });
    }

    this.bindDOM();
  }

  bindDOM() {
    // Sound button
    const btnSound = document.getElementById('btn-sound-toggle');
    const soundIcon = document.getElementById('sound-icon');
    if (btnSound) {
      btnSound.addEventListener('click', () => {
        const enabled = soundEngine.toggle();
        soundIcon.textContent = enabled ? '🔊' : '🔇';
      });
    }

    // Restart button
    const btnRestart = document.getElementById('btn-restart');
    if (btnRestart) {
      btnRestart.addEventListener('click', () => {
        if (confirm('深淵の第1層から再挑戦しますか？')) {
          location.reload();
        }
      });
    }

    // Retry modal button
    const btnRetry = document.getElementById('btn-retry-game');
    if (btnRetry) {
      btnRetry.addEventListener('click', () => {
        location.reload();
      });
    }

    // Skill buttons
    document.getElementById('btn-skill-reversal')?.addEventListener('click', () => {
      this.engine?.castSkill('reversal');
    });
    document.getElementById('btn-skill-sunburst')?.addEventListener('click', () => {
      this.engine?.castSkill('sunburst');
    });
    document.getElementById('btn-skill-ultimate')?.addEventListener('click', () => {
      this.engine?.castSkill('ultimate');
    });

    // Sidebar tabs
    document.querySelectorAll('.sidebar-tabs .tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.sidebar-tabs .tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.sidebar-tab-content').forEach(c => c.classList.remove('active'));
        btn.classList.add('active');
        const tabTarget = btn.getAttribute('data-arpg-tab');
        document.getElementById(tabTarget)?.classList.add('active');
      });
    });

    // Companion click quotes
    const comp = document.getElementById('lapis-companion');
    const speech = document.getElementById('lapis-speech');
    if (comp && speech) {
      comp.addEventListener('click', () => {
        soundEngine.playVoice('voice_greeting');
        const quotes = [
          '「旅人さん、星脈の光が私たちを導いてくれます……！」',
          '「危ない時はSpaceキーで星脈ダッシュを使ってくださいね」',
          '「忘却の巨神を倒すと、次の深淵への道が開かれます」',
          '「世界が消えても、この記憶だけは……！」'
        ];
        speech.textContent = quotes[Math.floor(Math.random() * quotes.length)];
      });
    }

    // Upgrades
    document.getElementById('btn-buy-atk')?.addEventListener('click', () => this.buyUpgrade('atk'));
    document.getElementById('btn-buy-hp')?.addEventListener('click', () => this.buyUpgrade('hp'));
    document.getElementById('btn-buy-mp')?.addEventListener('click', () => this.buyUpgrade('mp'));
    document.getElementById('btn-buy-spd')?.addEventListener('click', () => this.buyUpgrade('spd'));
  }

  buyUpgrade(type) {
    if (!this.engine) return;
    const player = this.engine.player;
    const upg = this.upgrades[type];

    if (player.shards >= upg.cost) {
      player.shards -= upg.cost;
      upg.lvl++;
      upg.cost = Math.round(upg.cost * 1.7);
      soundEngine.playUpgradeSound();

      if (type === 'atk') player.atk += 5;
      else if (type === 'hp') {
        player.maxHp += 25;
        player.hp = player.maxHp;
      }
      else if (type === 'mp') player.manaRegen += 0.12;
      else if (type === 'spd') player.speed *= 1.15;

      document.getElementById(`lvl-${type}`).textContent = `強化段階: Lv.${upg.lvl}`;
      document.getElementById(`cost-${type}`).textContent = `${upg.cost} 💎`;
    }
  }

  updateHUD(stats) {
    // HP bar
    const hpPct = Math.max(0, Math.min(100, (stats.hp / stats.maxHp) * 100));
    document.getElementById('player-hp-fill').style.width = `${hpPct}%`;
    document.getElementById('player-hp-text').textContent = `${stats.hp}/${stats.maxHp}`;

    // MP bar
    const mpPct = Math.max(0, Math.min(100, (stats.mana / stats.maxMana) * 100));
    document.getElementById('player-mana-fill').style.width = `${mpPct}%`;
    document.getElementById('player-mana-text').textContent = `${stats.mana}/${stats.maxMana}`;

    // Shards & Level & Floor
    document.getElementById('memory-shards-count').textContent = stats.shards.toLocaleString();
    document.getElementById('spirit-level').textContent = `Lv.${stats.level}`;
    document.getElementById('dungeon-floor-text').textContent = `黄昏の深淵 · 第 ${stats.depth} 層`;

    // Skills Cooldown Masks
    const cdRev = document.getElementById('cd-reversal');
    const cdSun = document.getElementById('cd-sunburst');
    const cdUlt = document.getElementById('cd-ultimate');

    if (cdRev) cdRev.style.height = `${(stats.skills.reversal.cdRatio || 0) * 100}%`;
    if (cdSun) cdSun.style.height = `${(stats.skills.sunburst.cdRatio || 0) * 100}%`;
    if (cdUlt) cdUlt.style.height = `${(stats.skills.ultimate.cdRatio || 0) * 100}%`;

    // Upgrade buttons disabled state
    for (const key in this.upgrades) {
      const btn = document.getElementById(`btn-buy-${key}`);
      if (btn) btn.disabled = stats.shards < this.upgrades[key].cost;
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
