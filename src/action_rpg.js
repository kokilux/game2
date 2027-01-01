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

    this.floor = 1;
    this.dungeon = new DungeonMap(52, 52, this.floor);
    this.player = new Player(this.dungeon.playerSpawn.x * 32, this.dungeon.playerSpawn.y * 32);

    this.isPaused = false;
    this.isGameOver = false;
    this.isFloorClearing = false;

    // Load Distinct Character Sprites
    this.lapisImg = new Image();
    this.lapisImg.src = '/assets/character_lapis.webp';
    this.bossImg = new Image();
    this.bossImg.src = '/assets/boss_oblivion_cutout.webp';

    this.animTime = 0;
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
      if (e.code === 'KeyE' || e.code === 'KeyQ' || e.key === '1') {
        this.castUltimate();
      }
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
        this.player.performDash();
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.isMouseDown = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  castUltimate() {
    if (this.player.ultimate.charge < this.player.ultimate.maxCharge) {
      this.addFloatingText('絶唱ゲージ未完了!', this.player.x, this.player.y - 20, '#ef4444');
      return;
    }

    this.player.ultimate.charge = 0;
    soundEngine.playVoice('voice_burst');
    soundEngine.playBurstFanfare();

    if (this.ui.onCutin) this.ui.onCutin();

    const screenPx = this.player.x - this.camera.x;
    const screenPy = this.player.y - this.camera.y;
    this.pixelfx.playUltimateBurst(screenPx, screenPy);

    // Screen wipe damage
    this.dungeon.enemies.forEach(en => {
      const dmg = this.player.atk * 4.5;
      en.hp -= dmg;
      this.addFloatingText(`ECLIPSE! -${Math.round(dmg)}`, en.x, en.y - 15, '#c084fc');
    });

    confetti({ particleCount: 120, spread: 80, origin: { y: 0.5 } });
  }

  loop(now) {
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.animTime += dt;

    if (!this.isPaused && !this.isGameOver) {
      this.update(dt);
    }
    this.render();

    requestAnimationFrame(this.loop);
  }

  update(dt) {
    // 1. Update Player
    this.player.update(this.keys, this.mousePos, this.camera, this.dungeon);

    // Smooth Camera Track
    const targetCamX = this.player.x - this.width / 2;
    const targetCamY = this.player.y - this.height / 2;
    this.camera.x += (targetCamX - this.camera.x) * 0.1;
    this.camera.y += (targetCamY - this.camera.y) * 0.1;

    // 2. Shooting on Mouse Hold (cadenced fire)
    this.shootTimer++;
    if (this.isMouseDown && this.shootTimer >= 12) { // Deliberate fire rate (5 shots/sec)
      this.shootTimer = 0;
      this.firePlayerStarlightShot();
    }

    // 3. Projectiles
    this.updateProjectiles();

    // 4. Enemies
    this.updateEnemies();

    // 5. Pickups & Altars
    this.updatePickups();

    // 6. Fog of war update
    this.dungeon.updateVisibility(this.player.x, this.player.y, 11);

    // 7. Push UI HUD update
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
        ultimate: this.player.ultimate,
        relics: this.player.relics
      });
    }

    // Check Death
    if (this.player.hp <= 0 && !this.isGameOver) {
      this.isGameOver = true;
      if (this.ui.onGameOver) this.ui.onGameOver(this.floor, this.player.shards);
    }
  }

  firePlayerStarlightShot() {
    const worldMouseX = this.mousePos.x + this.camera.x;
    const worldMouseY = this.mousePos.y + this.camera.y;
    const angle = Math.atan2(worldMouseY - this.player.y, worldMouseX - this.player.x);

    let count = this.player.hasRelic('星核') ? 2 : 1;
    let speed = 7.2;

    for (let i = 0; i < count; i++) {
      const spread = (i - (count - 1) / 2) * 0.15;
      const shotAngle = angle + spread;

      this.projectiles.push({
        x: this.player.x + Math.cos(angle) * 16,
        y: this.player.y + Math.sin(angle) * 16,
        vx: Math.cos(shotAngle) * speed,
        vy: Math.sin(shotAngle) * speed,
        radius: 4,
        life: 55,
        dmg: this.player.atk,
        color: '#00e5ff'
      });
    }

    soundEngine.playNodeLink(0, 1);
  }

  updateProjectiles() {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life--;

      if (this.dungeon.checkCollision(p.x, p.y, p.radius) || p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      for (let j = this.dungeon.enemies.length - 1; j >= 0; j--) {
        const en = this.dungeon.enemies[j];
        const dist = Math.hypot(p.x - en.x, p.y - en.y);
        if (dist < en.radius + p.radius) {
          let isCrit = Math.random() < (this.player.hasRelic('楔') ? 0.45 : 0.2);
          let finalDmg = p.dmg * (isCrit ? 1.8 : 1.0);

          en.hp -= finalDmg;
          soundEngine.playHitSound(isCrit);

          const screenX = en.x - this.camera.x;
          const screenY = en.y - this.camera.y;
          this.pixelfx.playHit(screenX, screenY, isCrit);

          this.addFloatingText(isCrit ? `CRIT! -${Math.round(finalDmg)}` : `-${Math.round(finalDmg)}`, en.x, en.y - 12, isCrit ? '#f43f5e' : '#fde047');

          if (en.hp <= 0) {
            this.handleEnemyDefeat(en, j);
          }

          this.projectiles.splice(i, 1);
          break;
        }
      }
    }

    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      ep.x += ep.vx;
      ep.y += ep.vy;
      ep.life--;

      if (this.dungeon.checkCollision(ep.x, ep.y, ep.radius) || ep.life <= 0) {
        this.enemyProjectiles.splice(i, 1);
        continue;
      }

      const dist = Math.hypot(ep.x - this.player.x, ep.y - this.player.y);
      if (dist < this.player.radius + ep.radius) {
        const dmgTaken = this.player.takeDamage(ep.dmg);
        if (dmgTaken > 0) {
          this.addFloatingText(`-${Math.round(dmgTaken)}`, this.player.x, this.player.y - 16, '#ef4444');
        }
        this.enemyProjectiles.splice(i, 1);
      }
    }
  }

  handleEnemyDefeat(enemy, index) {
    this.dungeon.enemies.splice(index, 1);

    // Drop Starlight XP Orb (Gold Star)
    this.dungeon.items.push({
      type: 'xp',
      x: enemy.x,
      y: enemy.y,
      value: enemy.xpReward,
      radius: 10
    });

    // Boss defeat fanfare & Portal open
    if (enemy.isBoss) {
      soundEngine.playBurstFanfare();
      confetti({ particleCount: 140, spread: 85, origin: { y: 0.45 } });
      this.addFloatingText('忘却の巨神 討伐完了！ ポータルが解放されました', enemy.x, enemy.y - 30, '#fbbf24');
    }
  }

  updateEnemies() {
    for (const en of this.dungeon.enemies) {
      const distToPlayer = Math.hypot(this.player.x - en.x, this.player.y - en.y);

      if (distToPlayer < 260 || en.isBoss) {
        const angle = Math.atan2(this.player.y - en.y, this.player.x - en.x);

        if (en.type === 'eye') {
          // Eye Shooter AI: Hover at range and shoot plasma
          if (distToPlayer > 130) {
            en.x += Math.cos(angle) * en.speed;
            en.y += Math.sin(angle) * en.speed;
          } else if (distToPlayer < 80) {
            en.x -= Math.cos(angle) * en.speed;
            en.y -= Math.sin(angle) * en.speed;
          }

          en.attackCooldown--;
          if (en.attackCooldown <= 0) {
            en.attackCooldown = 80;
            this.enemyProjectiles.push({
              x: en.x,
              y: en.y,
              vx: Math.cos(angle) * 3.8,
              vy: Math.sin(angle) * 3.8,
              radius: 5,
              life: 90,
              dmg: en.atk,
              color: '#c084fc'
            });
          }
        } else {
          // Slime or Boss Melee AI
          const nextX = en.x + Math.cos(angle) * en.speed;
          const nextY = en.y + Math.sin(angle) * en.speed;

          if (!this.dungeon.checkCollision(nextX, en.y, en.radius)) en.x = nextX;
          if (!this.dungeon.checkCollision(en.x, nextY, en.radius)) en.y = nextY;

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
    for (let i = this.dungeon.items.length - 1; i >= 0; i--) {
      const it = this.dungeon.items[i];
      const dist = Math.hypot(this.player.x - it.x, this.player.y - it.y);

      // Vacuum attraction
      if (dist < 85) {
        it.x += (this.player.x - it.x) * 0.16;
        it.y += (this.player.y - it.y) * 0.16;
      }

      if (dist < this.player.radius + it.radius) {
        if (it.type === 'xp') {
          const leveledUp = this.player.gainXp(it.value);
          soundEngine.playNodeLink(3, 4);
          this.addFloatingText(`+${it.value} XP`, it.x, it.y - 12, '#fbbf24');

          if (leveledUp && this.ui.onLevelUp) {
            this.isPaused = true;
            this.ui.onLevelUp(this.player.level);
          }
        } else if (it.type === 'shard') {
          this.player.shards += it.value;
          soundEngine.playNodeLink(1, 2);
          this.addFloatingText(`+${it.value} 💎`, it.x, it.y - 12, '#00e5ff');
        }
        this.dungeon.items.splice(i, 1);
      }
    }

    // Altar interact
    for (const altar of this.dungeon.relicAltars) {
      if (!altar.opened) {
        const dist = Math.hypot(this.player.x - altar.x, this.player.y - altar.y);
        if (dist < this.player.radius + altar.radius + 12) {
          altar.opened = true;
          this.player.relics.push(altar.relicName);
          soundEngine.playBurstFanfare();
          this.addFloatingText(`遺物獲得: ${altar.relicName}`, altar.x, altar.y - 25, '#fbbf24');
          if (this.ui.onRelicFound) this.ui.onRelicFound(altar.relicName);
        }
      }
    }

    // Exit Portal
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

    this.dungeon = new DungeonMap(52 + this.floor, 52 + this.floor, this.floor);
    this.player.x = this.dungeon.playerSpawn.x * 32;
    this.player.y = this.dungeon.playerSpawn.y * 32;

    if (this.player.hasRelic('泉香')) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.player.maxHp * 0.5);
    } else {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30);
    }

    this.projectiles = [];
    this.enemyProjectiles = [];

    this.addFloatingText(`黄昏第 ${this.floor} 層 到達`, this.player.x, this.player.y - 40, '#00e5ff');
    setTimeout(() => {
      this.isFloorClearing = false;
    }, 600);
  }

  addFloatingText(text, x, y, color = '#ffffff') {
    this.floatingTexts.push({ text, x, y, life: 40, maxLife: 40, color });
  }

  render() {
    this.ctx.clearRect(0, 0, this.width, this.height);

    const startTileX = Math.max(0, Math.floor(this.camera.x / 32));
    const endTileX = Math.min(this.dungeon.width - 1, Math.ceil((this.camera.x + this.width) / 32));
    const startTileY = Math.max(0, Math.floor(this.camera.y / 32));
    const endTileY = Math.min(this.dungeon.height - 1, Math.ceil((this.camera.y + this.height) / 32));

    // 1. Draw Dungeon Tiles
    for (let ty = startTileY; ty <= endTileY; ty++) {
      for (let tx = startTileX; tx <= endTileX; tx++) {
        const isExplored = this.dungeon.explored[ty][tx];
        const isVisible = this.dungeon.visible[ty][tx];

        if (!isExplored) continue;

        const screenX = tx * 32 - this.camera.x;
        const screenY = ty * 32 - this.camera.y;
        const tileType = this.dungeon.tiles[ty][tx];

        if (tileType === 1) {
          // Wall
          this.ctx.fillStyle = isVisible ? '#1a233a' : '#0b1122';
          this.ctx.fillRect(screenX, screenY, 32, 32);
          this.ctx.strokeStyle = isVisible ? '#27385e' : '#141e33';
          this.ctx.strokeRect(screenX, screenY, 32, 32);
        } else if (tileType === 2) {
          // Portal (Glowing vortex)
          this.ctx.fillStyle = '#0f172a';
          this.ctx.fillRect(screenX, screenY, 32, 32);
          this.ctx.save();
          this.ctx.beginPath();
          this.ctx.arc(screenX + 16, screenY + 16, 12, 0, Math.PI * 2);
          this.ctx.fillStyle = '#9333ea';
          this.ctx.shadowBlur = 16;
          this.ctx.shadowColor = '#c084fc';
          this.ctx.fill();
          this.ctx.restore();
        } else {
          // Floor
          this.ctx.fillStyle = isVisible ? '#090d1a' : '#04060c';
          this.ctx.fillRect(screenX, screenY, 32, 32);
          this.ctx.strokeStyle = isVisible ? 'rgba(56, 189, 248, 0.08)' : 'rgba(15, 23, 42, 0.3)';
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
      this.ctx.fillStyle = altar.opened ? '#334155' : '#b45309';
      this.ctx.shadowBlur = altar.opened ? 0 : 20;
      this.ctx.shadowColor = '#fbbf24';
      this.ctx.fill();
      this.ctx.restore();

      this.ctx.fillStyle = '#fef08a';
      this.ctx.font = 'bold 10px sans-serif';
      this.ctx.textAlign = 'center';
      this.ctx.fillText(altar.opened ? '調律済の祭壇' : '✨ 記憶の祭壇 (近づいて遺物調律)', sx, sy - 24);
    }

    // 3. Draw Items (XP Stars & Shards)
    for (const it of this.dungeon.items) {
      const tileX = Math.floor(it.x / 32);
      const tileY = Math.floor(it.y / 32);
      if (!this.dungeon.visible[tileY][tileX]) continue;

      const sx = it.x - this.camera.x;
      const sy = it.y - this.camera.y;

      this.ctx.save();
      if (it.type === 'xp') {
        // Glowing Gold Star (経験値オーブ: 敵の丸と完全区別)
        this.ctx.translate(sx, sy);
        this.ctx.rotate(this.animTime * 2.5);
        this.ctx.beginPath();
        for (let s = 0; s < 5; s++) {
          this.ctx.lineTo(Math.cos((18 + s * 72) * 0.01745) * 8, -Math.sin((18 + s * 72) * 0.01745) * 8);
          this.ctx.lineTo(Math.cos((54 + s * 72) * 0.01745) * 3.5, -Math.sin((54 + s * 72) * 0.01745) * 3.5);
        }
        this.ctx.closePath();
        this.ctx.fillStyle = '#fde047';
        this.ctx.shadowBlur = 12;
        this.ctx.shadowColor = '#eab308';
        this.ctx.fill();
      } else if (it.type === 'shard') {
        // Blue Diamond Crystal (💎 雫)
        this.ctx.translate(sx, sy);
        this.ctx.beginPath();
        this.ctx.moveTo(0, -9);
        this.ctx.lineTo(7, 0);
        this.ctx.lineTo(0, 9);
        this.ctx.lineTo(-7, 0);
        this.ctx.closePath();
        this.ctx.fillStyle = '#00e5ff';
        this.ctx.shadowBlur = 10;
        this.ctx.shadowColor = '#00e5ff';
        this.ctx.fill();
      }
      this.ctx.restore();
    }

    // 4. Draw Enemies (Procedural Monster Pixel-Art to match Canvas & Boss)
    for (const en of this.dungeon.enemies) {
      const tileX = Math.floor(en.x / 32);
      const tileY = Math.floor(en.y / 32);
      if (!this.dungeon.visible[tileY][tileX]) continue;

      const sx = en.x - this.camera.x;
      const sy = en.y - this.camera.y;

      this.ctx.save();
      if (en.isBoss) {
        // Boss Titan: Draw Large Boss Illustration with breathing pulse
        const bossScale = 1 + Math.sin(this.animTime * 3) * 0.04;
        this.ctx.translate(sx, sy);
        this.ctx.scale(bossScale, bossScale);
        if (this.bossImg.complete) {
          this.ctx.drawImage(this.bossImg, -36, -46, 72, 72);
        } else {
          this.ctx.beginPath();
          this.ctx.arc(0, 0, en.radius, 0, Math.PI * 2);
          this.ctx.fillStyle = '#f43f5e';
          this.ctx.fill();
        }
      } else if (en.type === 'eye') {
        // Winged Void Eye-Beast (羽毛と瞳孔をもつ邪眼モンスター)
        this.ctx.translate(sx, sy);
        // Shadow bat wings
        const wingFlap = Math.sin(this.animTime * 8) * 6;
        this.ctx.beginPath();
        this.ctx.moveTo(-12, 0);
        this.ctx.quadraticCurveTo(-20, -10 + wingFlap, -22, 4);
        this.ctx.quadraticCurveTo(-14, 2, -10, 4);
        this.ctx.moveTo(12, 0);
        this.ctx.quadraticCurveTo(20, -10 + wingFlap, 22, 4);
        this.ctx.quadraticCurveTo(14, 2, 10, 4);
        this.ctx.fillStyle = '#4c1d95';
        this.ctx.fill();

        // Eye sphere & glowing iris
        this.ctx.beginPath();
        this.ctx.arc(0, 0, 11, 0, Math.PI * 2);
        this.ctx.fillStyle = '#1e1b4b';
        this.ctx.fill();
        this.ctx.strokeStyle = '#a855f7';
        this.ctx.lineWidth = 2;
        this.ctx.stroke();

        this.ctx.beginPath();
        this.ctx.arc(0, 0, 4, 0, Math.PI * 2);
        this.ctx.fillStyle = '#c084fc';
        this.ctx.shadowBlur = 8;
        this.ctx.shadowColor = '#c084fc';
        this.ctx.fill();
      } else {
        // Slime Monster (プルプルと伸縮する粘液スライム)
        const squishX = 1 + Math.sin(this.animTime * 6) * 0.15;
        const squishY = 1 - Math.sin(this.animTime * 6) * 0.15;
        this.ctx.translate(sx, sy);
        this.ctx.scale(squishX, squishY);

        this.ctx.beginPath();
        this.ctx.arc(0, 2, 12, 0, Math.PI, false);
        this.ctx.quadraticCurveTo(-12, -8, 0, -12);
        this.ctx.quadraticCurveTo(12, -8, 12, 2);
        this.ctx.fillStyle = '#0284c7';
        this.ctx.shadowBlur = 8;
        this.ctx.shadowColor = '#38bdf8';
        this.ctx.fill();

        // Slime eyes
        this.ctx.fillStyle = '#ffffff';
        this.ctx.fillRect(-5, -4, 3, 4);
        this.ctx.fillRect(2, -4, 3, 4);
        this.ctx.fillStyle = '#0f172a';
        this.ctx.fillRect(-4, -3, 2, 2);
        this.ctx.fillRect(3, -3, 2, 2);
      }
      this.ctx.restore();

      // Enemy HP bar
      const barW = en.isBoss ? 52 : 24;
      const hpPct = Math.max(0, en.hp / en.maxHp);
      this.ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
      this.ctx.fillRect(sx - barW / 2, sy - en.radius - 12, barW, 4);
      this.ctx.fillStyle = en.isBoss ? '#f43f5e' : '#38bdf8';
      this.ctx.fillRect(sx - barW / 2, sy - en.radius - 12, barW * hpPct, 4);

      if (en.isBoss) {
        this.ctx.fillStyle = '#ffffff';
        this.ctx.font = 'bold 9.5px sans-serif';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(en.name, sx, sy - en.radius - 16);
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

    // 6. Draw Player (Lapis - Maiden with Star-staff)
    const psx = this.player.x - this.camera.x;
    const psy = this.player.y - this.camera.y;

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
    // Facing direction beam
    this.ctx.beginPath();
    this.ctx.moveTo(psx, psy);
    this.ctx.lineTo(psx + Math.cos(this.player.facingAngle) * 22, psy + Math.sin(this.player.facingAngle) * 22);
    this.ctx.strokeStyle = 'rgba(0, 229, 255, 0.7)';
    this.ctx.lineWidth = 2.5;
    this.ctx.stroke();

    // Lapis Character
    this.ctx.beginPath();
    this.ctx.arc(psx, psy, this.player.radius, 0, Math.PI * 2);
    this.ctx.fillStyle = '#0f172a';
    this.ctx.fill();
    this.ctx.strokeStyle = '#00e5ff';
    this.ctx.lineWidth = 2.5;
    this.ctx.shadowBlur = 14;
    this.ctx.shadowColor = '#00e5ff';
    this.ctx.stroke();

    // Center Starlight Crystal
    this.ctx.beginPath();
    this.ctx.arc(psx, psy, 4.5, 0, Math.PI * 2);
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fill();
    this.ctx.restore();

    // 7. Floating Text Numbers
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
