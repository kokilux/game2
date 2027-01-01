import { DungeonMap } from './dungeon.js';
import { Player } from './player.js';
import { PixelFxBridge } from './pixelfx_bridge.js';
import { soundEngine } from '../sound.js';
import confetti from 'canvas-confetti';

export class ActionRpgEngine {
  constructor(canvas, pixelfxCanvas, uiCallbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.pixelfxCanvas = pixelfxCanvas;
    this.ui = uiCallbacks;

    this.pixelfx = new PixelFxBridge(pixelfxCanvas);

    this.width = canvas.width = canvas.parentElement.clientWidth;
    this.height = canvas.height = canvas.parentElement.clientHeight;

    this.camera = { x: 0, y: 0 };
    this.keys = {};
    this.mousePos = { x: this.width / 2, y: this.height / 2 };
    this.isMouseDown = false;
    this.shootTimer = 0;

    this.projectiles = [];
    this.enemyProjectiles = [];
    this.floatingTexts = [];
    this.particles = [];

    this.floor = 1;
    this.dungeon = new DungeonMap(52, 52, this.floor);
    this.player = new Player(this.dungeon.playerSpawn.x * 32, this.dungeon.playerSpawn.y * 32);

    this.isGameOver = false;
    this.isFloorClearing = false;

    // Load Character Sprites
    this.lapisImg = new Image();
    this.lapisImg.src = '/assets/character_lapis.webp';
    this.bossImg = new Image();
    this.bossImg.src = '/assets/boss_oblivion_cutout.webp';

    this.bindEvents();
    this.lastFrame = performance.now();

    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  bindEvents() {
    window.addEventListener('resize', () => {
      this.width = this.canvas.width = this.canvas.parentElement.clientWidth;
      this.height = this.canvas.height = this.canvas.parentElement.clientHeight;
    });

    window.addEventListener('keydown', (e) => {
      this.keys[e.key] = true;
      if (e.code === 'Space') {
        e.preventDefault();
        this.player.performDash();
      }
      if (e.key === '1' || e.key === 'q' || e.key === 'Q') this.castSkill('reversal');
      if (e.key === '2' || e.key === 'e' || e.key === 'E') this.castSkill('sunburst');
      if (e.key === '3' || e.key === 'r' || e.key === 'R') this.castSkill('ultimate');
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.key] = false;
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mousePos.x = e.clientX - rect.left;
      this.mousePos.y = e.clientY - rect.top;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.isMouseDown = true;
        soundEngine.init();
        soundEngine.startAmbientMusic();
      } else if (e.button === 2) {
        // Right click dash
        this.player.performDash();
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.isMouseDown = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  castSkill(skillId) {
    const skill = this.player.skills[skillId];
    if (!skill) return;
    const now = Date.now();
    const maxCd = this.player.hasRelic('砂時計') ? skill.maxCd * 0.75 : skill.maxCd;

    if (skill.lastUsed && now - skill.lastUsed < maxCd) return;
    if (this.player.mana < skill.cost) {
      this.addFloatingText('魔力不足!', this.player.x, this.player.y - 20, '#ef4444');
      return;
    }

    this.player.mana -= skill.cost;
    skill.lastUsed = now;

    const screenPx = this.player.x - this.camera.x;
    const screenPy = this.player.y - this.camera.y;

    if (skillId === 'reversal') {
      // 1: 刻の逆行 (Chrono Nova) - Slows all enemies & deals radial AOE damage
      soundEngine.playVoice('voice_eclipse');
      this.pixelfx.playChronoBurst(screenPx, screenPy);
      this.dungeon.enemies.forEach(en => {
        const d = Math.hypot(en.x - this.player.x, en.y - this.player.y);
        if (d < 240) {
          en.hp -= this.player.atk * 2.2;
          en.attackCooldown += 90; // Stun / slow
          this.addFloatingText(`CRIT! -${Math.round(this.player.atk * 2.2)}`, en.x, en.y - 12, '#38bdf8');
        }
      });
      this.addFloatingText('刻の逆行 (CHRONO REVERSAL!)', this.player.x, this.player.y - 32, '#00e5ff');
    } else if (skillId === 'sunburst') {
      // 2: 天球調相 (Sunburst Wave) - Fires 8 radiating homing stellar spears
      soundEngine.playGlassTone(1200, 0.1, 1.2);
      this.pixelfx.playAlignSunburst(screenPx, screenPy);
      for (let a = 0; a < 8; a++) {
        const angle = (a / 8) * Math.PI * 2;
        this.projectiles.push({
          x: this.player.x,
          y: this.player.y,
          vx: Math.cos(angle) * 7.5,
          vy: Math.sin(angle) * 7.5,
          radius: 6,
          life: 80,
          dmg: this.player.atk * 1.6,
          color: '#fbbf24',
          isSunburst: true
        });
      }
      this.addFloatingText('天球調相 (STELLAR SUNBURST!)', this.player.x, this.player.y - 32, '#fbbf24');
    } else if (skillId === 'ultimate') {
      // 3: 儚き絶唱 (Supernova Ephemeral Blast) - Screen clear cut-in & Frost Nova
      soundEngine.playVoice('voice_burst');
      soundEngine.playBurstFanfare();
      if (this.ui.onCutin) this.ui.onCutin();
      this.pixelfx.playUltimateBurst(screenPx, screenPy);

      this.dungeon.enemies.forEach(en => {
        en.hp -= this.player.atk * 4.5;
        this.addFloatingText(`ECLIPSE! -${Math.round(this.player.atk * 4.5)}`, en.x, en.y - 15, '#c084fc');
      });
      this.addFloatingText('儚き絶唱 (FINAL SUPERNOVA!)', this.player.x, this.player.y - 36, '#c084fc');
    }
  }

  loop(now) {
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    if (!this.isGameOver) {
      this.update(dt);
    }
    this.render();

    requestAnimationFrame(this.loop);
  }

  update(dt) {
    // 1. Update Player
    this.player.update(this.keys, this.mousePos, this.camera, this.dungeon);

    // Camera follow player smoothly
    const targetCamX = this.player.x - this.width / 2;
    const targetCamY = this.player.y - this.height / 2;
    this.camera.x += (targetCamX - this.camera.x) * 0.12;
    this.camera.y += (targetCamY - this.camera.y) * 0.12;

    // 2. Continuous Shooting on Mouse Hold
    this.shootTimer++;
    if (this.isMouseDown && this.shootTimer >= 9) {
      this.shootTimer = 0;
      this.firePlayerStarlightShot();
    }

    // 3. Update Projectiles
    this.updateProjectiles();

    // 4. Update Enemies
    this.updateEnemies();

    // 5. Update Pickups & Altars
    this.updatePickups();

    // 6. Update FOV & Visibility
    this.dungeon.updateVisibility(this.player.x, this.player.y, 9);

    // 7. Update UI info (HP, Mana, Shards, Depth, Skills)
    if (this.ui.onUpdate) {
      this.ui.onUpdate({
        hp: Math.ceil(this.player.hp),
        maxHp: this.player.maxHp,
        mana: Math.ceil(this.player.mana),
        maxMana: this.player.maxMana,
        shards: this.player.shards,
        level: this.player.level,
        xp: this.player.xp,
        xpToNext: this.player.xpToNext,
        depth: this.floor,
        skills: this.player.skills,
        relics: this.player.relics
      });
    }

    // Check Player Death
    if (this.player.hp <= 0 && !this.isGameOver) {
      this.isGameOver = true;
      if (this.ui.onGameOver) this.ui.onGameOver(this.floor, this.player.shards);
    }
  }

  firePlayerStarlightShot() {
    const worldMouseX = this.mousePos.x + this.camera.x;
    const worldMouseY = this.mousePos.y + this.camera.y;
    const angle = Math.atan2(worldMouseY - this.player.y, worldMouseX - this.player.x);

    let speed = 8.5;
    let count = this.player.hasRelic('星核') ? 3 : 1;

    for (let i = 0; i < count; i++) {
      const spread = (i - (count - 1) / 2) * 0.14;
      const shotAngle = angle + spread;

      this.projectiles.push({
        x: this.player.x + Math.cos(angle) * 16,
        y: this.player.y + Math.sin(angle) * 16,
        vx: Math.cos(shotAngle) * speed,
        vy: Math.sin(shotAngle) * speed,
        radius: 4.5,
        life: 60,
        dmg: this.player.atk,
        color: '#00e5ff',
        pierce: this.player.hasRelic('星核') ? 1 : 0
      });
    }

    soundEngine.playNodeLink(0, 1);
  }

  updateProjectiles() {
    // Player projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life--;

      // Wall collision
      if (this.dungeon.checkCollision(p.x, p.y, p.radius) || p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Enemy hit check
      let hit = false;
      for (let j = this.dungeon.enemies.length - 1; j >= 0; j--) {
        const en = this.dungeon.enemies[j];
        const dist = Math.hypot(p.x - en.x, p.y - en.y);
        if (dist < en.radius + p.radius) {
          hit = true;
          let isCrit = Math.random() < (this.player.hasRelic('楔') ? 0.45 : 0.2);
          let finalDmg = p.dmg * (isCrit ? 1.8 : 1.0);

          en.hp -= finalDmg;
          soundEngine.playHitSound(isCrit);

          // Trigger Pixelfx spark
          const screenX = en.x - this.camera.x;
          const screenY = en.y - this.camera.y;
          this.pixelfx.playHit(screenX, screenY, isCrit);

          this.addFloatingText(isCrit ? `CRIT! -${Math.round(finalDmg)}` : `-${Math.round(finalDmg)}`, en.x, en.y - 12, isCrit ? '#f43f5e' : '#fde047');

          // Check enemy death
          if (en.hp <= 0) {
            this.handleEnemyDefeat(en, j);
          }

          if (p.pierce && p.pierce > 0) {
            p.pierce--;
          } else {
            this.projectiles.splice(i, 1);
          }
          break;
        }
      }
    }

    // Enemy projectiles
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      ep.x += ep.vx;
      ep.y += ep.vy;
      ep.life--;

      if (this.dungeon.checkCollision(ep.x, ep.y, ep.radius) || ep.life <= 0) {
        this.enemyProjectiles.splice(i, 1);
        continue;
      }

      // Hit player
      const dist = Math.hypot(ep.x - this.player.x, ep.y - this.player.y);
      if (dist < this.player.radius + ep.radius) {
        const dmgTaken = this.player.takeDamage(ep.dmg);
        if (dmgTaken > 0) {
          this.addFloatingText(`-${Math.round(dmgTaken)}`, this.player.x, this.player.y - 16, '#ef4444');
          // Relic: 日蝕の結晶 (Nova on hit)
          if (this.player.hasRelic('日蝕')) {
            this.castSkill('reversal');
          }
        }
        this.enemyProjectiles.splice(i, 1);
      }
    }
  }

  handleEnemyDefeat(enemy, index) {
    this.dungeon.enemies.splice(index, 1);
    this.player.shards += enemy.shardsReward;
    this.player.gainXp(enemy.isBoss ? 120 : 25);

    // Drop shard or heal
    this.dungeon.items.push({
      type: 'shard',
      x: enemy.x,
      y: enemy.y,
      value: enemy.shardsReward,
      radius: 12
    });

    if (enemy.isBoss) {
      soundEngine.playBurstFanfare();
      confetti({ particleCount: 100, spread: 70, origin: { y: 0.5 } });
      this.addFloatingText('BOSS DEFEATED! 巨神崩壊', enemy.x, enemy.y - 30, '#fbbf24');
    }
  }

  updateEnemies() {
    for (const en of this.dungeon.enemies) {
      const distToPlayer = Math.hypot(this.player.x - en.x, this.player.y - en.y);

      // AI: aggro when player within 280px or boss
      if (distToPlayer < 280 || en.isBoss) {
        const angle = Math.atan2(this.player.y - en.y, this.player.x - en.x);

        if (en.isShooter) {
          // Keep distance & shoot
          if (distToPlayer > 140) {
            en.x += Math.cos(angle) * en.speed;
            en.y += Math.sin(angle) * en.speed;
          } else if (distToPlayer < 90) {
            en.x -= Math.cos(angle) * en.speed;
            en.y -= Math.sin(angle) * en.speed;
          }

          en.attackCooldown--;
          if (en.attackCooldown <= 0) {
            en.attackCooldown = 75; // ~1.2s
            this.enemyProjectiles.push({
              x: en.x,
              y: en.y,
              vx: Math.cos(angle) * 4.2,
              vy: Math.sin(angle) * 4.2,
              radius: 5,
              life: 90,
              dmg: en.atk,
              color: '#c084fc'
            });
          }
        } else {
          // Melee chaser / Boss
          const moveSpeed = en.speed;
          const nextX = en.x + Math.cos(angle) * moveSpeed;
          const nextY = en.y + Math.sin(angle) * moveSpeed;

          if (!this.dungeon.checkCollision(nextX, en.y, en.radius)) en.x = nextX;
          if (!this.dungeon.checkCollision(en.x, nextY, en.radius)) en.y = nextY;

          // Melee attack contact
          if (distToPlayer < en.radius + this.player.radius) {
            const dmgTaken = this.player.takeDamage(en.atk);
            if (dmgTaken > 0) {
              this.addFloatingText(`-${Math.round(dmgTaken)}`, this.player.x, this.player.y - 16, '#ef4444');
            }
          }
        }
      }
    }
  }

  updatePickups() {
    // Pickups
    for (let i = this.dungeon.items.length - 1; i >= 0; i--) {
      const it = this.dungeon.items[i];
      const dist = Math.hypot(this.player.x - it.x, this.player.y - it.y);

      // Magnet attraction
      if (dist < 80) {
        it.x += (this.player.x - it.x) * 0.15;
        it.y += (this.player.y - it.y) * 0.15;
      }

      if (dist < this.player.radius + it.radius) {
        if (it.type === 'shard') {
          this.player.shards += it.value;
          soundEngine.playNodeLink(4, 5);
          this.addFloatingText(`+${it.value}💎`, it.x, it.y - 12, '#38bdf8');
        } else if (it.type === 'heal') {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + it.value);
          soundEngine.playVoice('voice_link');
          this.addFloatingText(`+${it.value}HP`, it.x, it.y - 12, '#10b981');
        }
        this.dungeon.items.splice(i, 1);
      }
    }

    // Relic Altars
    for (const altar of this.dungeon.relicAltars) {
      if (!altar.opened) {
        const dist = Math.hypot(this.player.x - altar.x, this.player.y - altar.y);
        if (dist < this.player.radius + altar.radius + 10) {
          altar.opened = true;
          this.player.relics.push(altar.relicName);
          soundEngine.playBurstFanfare();
          this.addFloatingText(`遺物獲得: ${altar.relicName}`, altar.x, altar.y - 25, '#fbbf24');
          if (this.ui.onRelicFound) this.ui.onRelicFound(altar.relicName);
        }
      }
    }

    // Exit Portal Check
    const portalX = this.dungeon.exitPortal.x * 32 + 16;
    const portalY = this.dungeon.exitPortal.y * 32 + 16;
    const distToPortal = Math.hypot(this.player.x - portalX, this.player.y - portalY);

    if (distToPortal < 24 && !this.isFloorClearing) {
      this.descendNextFloor();
    }
  }

  descendNextFloor() {
    this.isFloorClearing = true;
    this.floor++;
    soundEngine.playVoice('voice_greeting');

    this.dungeon = new DungeonMap(52 + this.floor * 2, 52 + this.floor * 2, this.floor);
    this.player.x = this.dungeon.playerSpawn.x * 32;
    this.player.y = this.dungeon.playerSpawn.y * 32;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 40); // Restore some HP

    this.projectiles = [];
    this.enemyProjectiles = [];

    this.addFloatingText(`黄昏第 ${this.floor} 層 到達`, this.player.x, this.player.y - 40, '#00e5ff');
    setTimeout(() => {
      this.isFloorClearing = false;
    }, 600);
  }

  addFloatingText(text, x, y, color = '#ffffff') {
    this.floatingTexts.push({ text, x, y, life: 45, maxLife: 45, color });
  }

  render() {
    this.ctx.clearRect(0, 0, this.width, this.height);

    const startTileX = Math.max(0, Math.floor(this.camera.x / 32));
    const endTileX = Math.min(this.dungeon.width - 1, Math.ceil((this.camera.x + this.width) / 32));
    const startTileY = Math.max(0, Math.floor(this.camera.y / 32));
    const endTileY = Math.min(this.dungeon.height - 1, Math.ceil((this.camera.y + this.height) / 32));

    // 1. Draw Dungeon Tiles & Fog of War
    for (let ty = startTileY; ty <= endTileY; ty++) {
      for (let tx = startTileX; tx <= endTileX; tx++) {
        const isExplored = this.dungeon.explored[ty][tx];
        const isVisible = this.dungeon.visible[ty][tx];

        if (!isExplored) continue; // Pure black unexplored fog

        const screenX = tx * 32 - this.camera.x;
        const screenY = ty * 32 - this.camera.y;
        const tileType = this.dungeon.tiles[ty][tx];

        if (tileType === 1) {
          // Wall
          this.ctx.fillStyle = isVisible ? '#1e293b' : '#0f172a';
          this.ctx.fillRect(screenX, screenY, 32, 32);
          this.ctx.strokeStyle = isVisible ? '#334155' : '#1e293b';
          this.ctx.strokeRect(screenX, screenY, 32, 32);
        } else if (tileType === 2) {
          // Portal
          this.ctx.fillStyle = '#1e1b4b';
          this.ctx.fillRect(screenX, screenY, 32, 32);
          this.ctx.beginPath();
          this.ctx.arc(screenX + 16, screenY + 16, 12, 0, Math.PI * 2);
          this.ctx.fillStyle = '#a855f7';
          this.ctx.shadowBlur = 15;
          this.ctx.shadowColor = '#c084fc';
          this.ctx.fill();
          this.ctx.shadowBlur = 0;
        } else {
          // Floor
          this.ctx.fillStyle = isVisible ? '#090d1a' : '#04060c';
          this.ctx.fillRect(screenX, screenY, 32, 32);
          // Faint cosmic grid
          this.ctx.strokeStyle = isVisible ? 'rgba(56, 189, 248, 0.08)' : 'rgba(15, 23, 42, 0.4)';
          this.ctx.strokeRect(screenX, screenY, 32, 32);
        }
      }
    }

    // 2. Draw Relic Altars
    for (const altar of this.dungeon.relicAltars) {
      const tileX = Math.floor(altar.x / 32);
      const tileY = Math.floor(altar.y / 32);
      if (!this.dungeon.visible[tileY][tileX]) continue;

      const sx = altar.x - this.camera.x;
      const sy = altar.y - this.camera.y;

      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.arc(sx, sy, altar.radius, 0, Math.PI * 2);
      this.ctx.fillStyle = altar.opened ? '#475569' : '#ca8a04';
      this.ctx.shadowBlur = altar.opened ? 0 : 18;
      this.ctx.shadowColor = '#fbbf24';
      this.ctx.fill();
      this.ctx.restore();

      this.ctx.fillStyle = '#ffffff';
      this.ctx.font = '10px sans-serif';
      this.ctx.textAlign = 'center';
      this.ctx.fillText(altar.opened ? '調律済みの祭壇' : '✨ 古代の記憶祭壇 (近づいて調律)', sx, sy - 22);
    }

    // 3. Draw Items (Shards & Heals)
    for (const it of this.dungeon.items) {
      const tileX = Math.floor(it.x / 32);
      const tileY = Math.floor(it.y / 32);
      if (!this.dungeon.visible[tileY][tileX]) continue;

      const sx = it.x - this.camera.x;
      const sy = it.y - this.camera.y;

      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.arc(sx, sy, it.radius, 0, Math.PI * 2);
      this.ctx.fillStyle = it.type === 'shard' ? '#00e5ff' : '#10b981';
      this.ctx.shadowBlur = 10;
      this.ctx.shadowColor = this.ctx.fillStyle;
      this.ctx.fill();
      this.ctx.restore();
    }

    // 4. Draw Enemies
    for (const en of this.dungeon.enemies) {
      const tileX = Math.floor(en.x / 32);
      const tileY = Math.floor(en.y / 32);
      if (!this.dungeon.visible[tileY][tileX]) continue;

      const sx = en.x - this.camera.x;
      const sy = en.y - this.camera.y;

      // Boss or Mob Sprite
      if (en.isBoss && this.bossImg.complete) {
        this.ctx.save();
        this.ctx.drawImage(this.bossImg, sx - 32, sy - 42, 64, 64);
        this.ctx.restore();
      } else {
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.arc(sx, sy, en.radius, 0, Math.PI * 2);
        this.ctx.fillStyle = en.color;
        this.ctx.shadowBlur = 12;
        this.ctx.shadowColor = en.color;
        this.ctx.fill();
        this.ctx.restore();
      }

      // Enemy HP Bar
      const barW = en.isBoss ? 48 : 28;
      const hpPct = Math.max(0, en.hp / en.maxHp);
      this.ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
      this.ctx.fillRect(sx - barW / 2, sy - en.radius - 10, barW, 4);
      this.ctx.fillStyle = en.isBoss ? '#f43f5e' : '#eab308';
      this.ctx.fillRect(sx - barW / 2, sy - en.radius - 10, barW * hpPct, 4);

      if (en.isBoss) {
        this.ctx.fillStyle = '#f8fafc';
        this.ctx.font = 'bold 9px sans-serif';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(en.name, sx, sy - en.radius - 14);
      }
    }

    // 5. Draw Projectiles
    for (const p of this.projectiles) {
      const sx = p.x - this.camera.x;
      const sy = p.y - this.camera.y;
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.arc(sx, sy, p.radius, 0, Math.PI * 2);
      this.ctx.fillStyle = p.color;
      this.ctx.shadowBlur = 12;
      this.ctx.shadowColor = p.color;
      this.ctx.fill();
      this.ctx.restore();
    }

    for (const ep of this.enemyProjectiles) {
      const sx = ep.x - this.camera.x;
      const sy = ep.y - this.camera.y;
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.arc(sx, sy, ep.radius, 0, Math.PI * 2);
      this.ctx.fillStyle = ep.color;
      this.ctx.shadowBlur = 10;
      this.ctx.shadowColor = ep.color;
      this.ctx.fill();
      this.ctx.restore();
    }

    // 6. Draw Player (Lapis)
    const psx = this.player.x - this.camera.x;
    const psy = this.player.y - this.camera.y;

    // Afterimage trails
    for (const tr of this.player.trail) {
      const tsx = tr.x - this.camera.x;
      const tsy = tr.y - this.camera.y;
      this.ctx.save();
      this.ctx.globalAlpha = tr.alpha;
      this.ctx.beginPath();
      this.ctx.arc(tsx, tsy, this.player.radius, 0, Math.PI * 2);
      this.ctx.fillStyle = tr.color;
      this.ctx.fill();
      this.ctx.restore();
    }

    this.ctx.save();
    // Facing direction indicator / staff light
    this.ctx.beginPath();
    this.ctx.moveTo(psx, psy);
    this.ctx.lineTo(psx + Math.cos(this.player.facingAngle) * 22, psy + Math.sin(this.player.facingAngle) * 22);
    this.ctx.strokeStyle = 'rgba(0, 229, 255, 0.8)';
    this.ctx.lineWidth = 2.5;
    this.ctx.stroke();

    // Lapis Character Body
    this.ctx.beginPath();
    this.ctx.arc(psx, psy, this.player.radius, 0, Math.PI * 2);
    this.ctx.fillStyle = '#0f172a';
    this.ctx.fill();
    this.ctx.strokeStyle = '#00e5ff';
    this.ctx.lineWidth = 2;
    this.ctx.shadowBlur = 15;
    this.ctx.shadowColor = '#00e5ff';
    this.ctx.stroke();

    // Inner Glowing Rune
    this.ctx.beginPath();
    this.ctx.arc(psx, psy, 4, 0, Math.PI * 2);
    this.ctx.fillStyle = '#f8fafc';
    this.ctx.fill();
    this.ctx.restore();

    // 7. Draw Floating Damage & Status Numbers
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 0.6;
      ft.life--;
      const alpha = ft.life / ft.maxLife;

      const fsx = ft.x - this.camera.x;
      const fsy = ft.y - this.camera.y;

      this.ctx.save();
      this.ctx.globalAlpha = alpha;
      this.ctx.fillStyle = ft.color;
      this.ctx.font = 'bold 12px sans-serif';
      this.ctx.textAlign = 'center';
      this.ctx.shadowBlur = 6;
      this.ctx.shadowColor = '#000';
      this.ctx.fillText(ft.text, fsx, fsy);
      this.ctx.restore();

      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }
}
