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
    this.timeStopTimer = 0; // 必殺技演出中の時間停止タイマー (敵の動き・攻撃・弾を完全停止)

    // Load Distinct Character Sprites
    this.lapisImg = new Image();
    this.lapisImg.src = '/assets/lapis_cutout.webp';
    this.bossImg = new Image();
    this.bossImg.src = '/assets/boss_oblivion_cutout.webp';

    // Procedural Offscreen Sprite Generators for Consistent Vector-Art Granularity
    this.mobSprites = this.generateMobSpriteCanvases();

    this.animTime = 0;
    this.bindEvents();
    this.lastFrame = performance.now();

    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  generateMobSpriteCanvases() {
    return {
      slime: this.createRenderedSprite(32, 32, (ctx) => {
        const grad = ctx.createRadialGradient(16, 16, 2, 16, 16, 14);
        grad.addColorStop(0, '#38bdf8');
        grad.addColorStop(0.5, '#0284c7');
        grad.addColorStop(0.85, '#0f172a');
        grad.addColorStop(1, '#030712');

        ctx.beginPath();
        ctx.arc(16, 17, 13, 0, Math.PI, false);
        ctx.bezierCurveTo(2, 6, 10, 2, 16, 2);
        ctx.bezierCurveTo(22, 2, 30, 6, 29, 17);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(16, 14, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#fde047';
        ctx.shadowBlur = 8;
        ctx.shadowColor = '#eab308';
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(11, 12, 2.2, 0, Math.PI * 2);
        ctx.arc(21, 12, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }),

      eye: this.createRenderedSprite(40, 40, (ctx) => {
        ctx.fillStyle = '#2e1065';
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(8, 20);
        ctx.quadraticCurveTo(0, 8, 4, 28);
        ctx.quadraticCurveTo(12, 24, 16, 22);
        ctx.moveTo(32, 20);
        ctx.quadraticCurveTo(40, 8, 36, 28);
        ctx.quadraticCurveTo(28, 24, 24, 22);
        ctx.fill();
        ctx.stroke();

        const eyeGrad = ctx.createRadialGradient(20, 20, 2, 20, 20, 13);
        eyeGrad.addColorStop(0, '#fde047');
        eyeGrad.addColorStop(0.4, '#c084fc');
        eyeGrad.addColorStop(0.8, '#1e1b4b');
        eyeGrad.addColorStop(1, '#090514');

        ctx.beginPath();
        ctx.arc(20, 20, 13, 0, Math.PI * 2);
        ctx.fillStyle = eyeGrad;
        ctx.fill();
        ctx.strokeStyle = '#e9d5ff';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.ellipse(20, 20, 2.5, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }),

      skeleton: this.createRenderedSprite(36, 36, (ctx) => {
        const helmGrad = ctx.createLinearGradient(8, 8, 28, 28);
        helmGrad.addColorStop(0, '#475569');
        helmGrad.addColorStop(0.5, '#1e293b');
        helmGrad.addColorStop(1, '#020617');

        ctx.beginPath();
        ctx.arc(18, 16, 12, 0, Math.PI * 2);
        ctx.fillStyle = helmGrad;
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = '#cbd5e1';
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(10, 10);
        ctx.lineTo(4, 2);
        ctx.lineTo(14, 8);
        ctx.moveTo(26, 10);
        ctx.lineTo(32, 2);
        ctx.lineTo(22, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f43f5e';
        ctx.shadowBlur = 8;
        ctx.shadowColor = '#f43f5e';
        ctx.fillRect(11, 14, 14, 3);
        ctx.shadowBlur = 0;

        ctx.fillStyle = '#334155';
        ctx.fillRect(6, 24, 7, 7);
        ctx.fillRect(23, 24, 7, 7);
      }),

      ghost: this.createRenderedSprite(36, 36, (ctx) => {
        const cowlGrad = ctx.createLinearGradient(18, 4, 18, 32);
        cowlGrad.addColorStop(0, 'rgba(15, 23, 42, 0.95)');
        cowlGrad.addColorStop(0.6, 'rgba(2, 132, 199, 0.85)');
        cowlGrad.addColorStop(1, 'rgba(6, 182, 212, 0.2)');

        ctx.beginPath();
        ctx.moveTo(6, 30);
        ctx.bezierCurveTo(4, 12, 12, 4, 18, 4);
        ctx.bezierCurveTo(24, 4, 32, 12, 30, 30);
        ctx.quadraticCurveTo(24, 26, 18, 30);
        ctx.quadraticCurveTo(12, 26, 6, 30);
        ctx.fillStyle = cowlGrad;
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.fillStyle = '#a5f3fc';
        ctx.shadowBlur = 8;
        ctx.shadowColor = '#00e5ff';
        ctx.beginPath();
        ctx.arc(13, 15, 2.5, 0, Math.PI * 2);
        ctx.arc(23, 15, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      })
    };
  }

  createRenderedSprite(w, h, drawFn) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    drawFn(ctx);
    return c;
  }

  bindEvents() {
    window.addEventListener('resize', () => {
      this.width = this.canvas.width = this.canvas.parentElement.clientWidth;
      this.height = this.canvas.height = this.canvas.parentElement.clientHeight;
    });

    window.addEventListener('keydown', (e) => {
      this.keys[e.key] = true;
      // 必殺技はスペースキー[Space]（およびボタンクリック）のみで発動
      if (e.code === 'Space') {
        e.preventDefault();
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
    this.timeStopTimer = 110; // 必殺技発動中の演出間 (~1.8秒)、敵の移動・攻撃・弾丸を完全停止！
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

    // 2. Shooting on Mouse Hold (cadenced fire: 1発の重みと狙いを重視)
    this.shootTimer++;
    if (this.isMouseDown && this.shootTimer >= 22) { // 落ち着いた連射間隔 (~2.7発/秒) で弾幕感を排除
      this.shootTimer = 0;
      this.firePlayerStarlightShot();
    }

    // 3. Projectiles (敵の弾丸は時間停止中は完全停止)
    this.updateProjectiles();

    // 4. Enemies (必殺技演出中は敵の行動・AI・攻撃を完全フリーズ)
    if (this.timeStopTimer > 0) {
      this.timeStopTimer--;
    } else {
      this.updateEnemies();
    }

    // 5. Pickups & Altars
    this.updatePickups();

    // 6. Fog of war update
    this.dungeon.updateVisibility(this.player.x, this.player.y, 11);

    // 7. Push UI HUD update
    const explorePct = this.dungeon.totalFloorTiles > 0
      ? Math.min(100, Math.round((this.dungeon.exploredFloorTiles / this.dungeon.totalFloorTiles) * 100))
      : 0;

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
        relics: this.player.relics,
        explorePct: explorePct,
        allExplored: this.dungeon.allExplored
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

    // 弾の数を絞り、1発1発を狙い撃つ重みのある設計へ (基本1発、星核時でもコンパクトな2発)
    let count = this.player.hasRelic('星核') ? 2 : 1;
    let speed = 4.8;

    for (let i = 0; i < count; i++) {
      const spread = (i - (count - 1) / 2) * 0.08;
      const shotAngle = angle + spread;

      this.projectiles.push({
        x: this.player.x + Math.cos(angle) * 16,
        y: this.player.y + Math.sin(angle) * 16,
        vx: Math.cos(shotAngle) * speed,
        vy: Math.sin(shotAngle) * speed,
        radius: 5,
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
          // 初期状態ではクリティカル確率0%。レリック「忘却の楔」やレベルアップ恩恵「会心の星眼」で確率が上昇
          let totalCritChance = (this.player.critChance || 0) + (this.player.hasRelic('楔') ? 0.35 : 0);
          let isCrit = totalCritChance > 0 && Math.random() < totalCritChance;
          let finalDmg = p.dmg * (isCrit ? 1.8 : 1.0);

          en.hp -= finalDmg;
          en.flashTimer = 8; // 白く明滅させてヒットを直感認識
          soundEngine.playHitSound(isCrit);

          const screenX = en.x - this.camera.x;
          const screenY = en.y - this.camera.y;
          this.pixelfx.playHit(screenX, screenY, isCrit);

          // 明確で見やすいダメージポップアップ表示
          this.addFloatingText(
            isCrit ? `CRIT ${Math.round(finalDmg)}` : `${Math.round(finalDmg)}`,
            en.x,
            en.y - 18,
            isCrit ? '#ff0055' : '#fef08a',
            isCrit ? 18 : 14
          );

          if (en.hp <= 0) {
            this.handleEnemyDefeat(en, j);
          }

          this.projectiles.splice(i, 1);
          break;
        }
      }
    }

    // 敵の弾丸: 必殺技発動演出中 (timeStopTimer > 0) は静止・停止させる
    if (this.timeStopTimer <= 0) {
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
            this.player.flashTimer = 10;
            this.addFloatingText(`-${Math.round(dmgTaken)}`, this.player.x, this.player.y - 22, '#ef4444', 16);
          }
          this.enemyProjectiles.splice(i, 1);
        }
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

      if (distToPlayer < 320 || en.isBoss) {
        const angle = Math.atan2(this.player.y - en.y, this.player.x - en.x);

        if (en.type === 'eye') {
          // 1. 虚無の邪眼 (Eye Shooter): 一定距離を保ちつつ誘導性の星脈プラズマを放つ
          if (distToPlayer > 150) {
            en.x += Math.cos(angle) * en.speed;
            en.y += Math.sin(angle) * en.speed;
          } else if (distToPlayer < 90) {
            en.x -= Math.cos(angle) * en.speed;
            en.y -= Math.sin(angle) * en.speed;
          }

          en.attackCooldown--;
          if (en.attackCooldown <= 0) {
            en.attackCooldown = 130;
            this.enemyProjectiles.push({
              x: en.x,
              y: en.y,
              vx: Math.cos(angle) * 3.0,
              vy: Math.sin(angle) * 3.0,
              radius: 6,
              life: 95,
              dmg: en.atk,
              color: '#c084fc'
            });
          }
        } else if (en.type === 'skeleton') {
          // 2. 深淵の魔剣士 (Skeleton Knight): 接近し、一定距離で突進斬り(Dash Strike)を繰り出す
          if (!en.dashState) en.dashState = 0;

          if (en.dashState > 0) {
            // 突進中
            en.dashState--;
            const dashSpeed = en.speed * 2.8;
            const nx = en.x + Math.cos(en.dashAngle) * dashSpeed;
            const ny = en.y + Math.sin(en.dashAngle) * dashSpeed;
            if (!this.dungeon.checkCollision(nx, en.y, en.radius)) en.x = nx;
            if (!this.dungeon.checkCollision(en.x, ny, en.radius)) en.y = ny;
          } else {
            // 通常歩行追尾
            const nextX = en.x + Math.cos(angle) * en.speed;
            const nextY = en.y + Math.sin(angle) * en.speed;
            if (!this.dungeon.checkCollision(nextX, en.y, en.radius)) en.x = nextX;
            if (!this.dungeon.checkCollision(en.x, nextY, en.radius)) en.y = nextY;

            en.attackCooldown--;
            if (en.attackCooldown <= 0 && distToPlayer < 140) {
              en.attackCooldown = 90;
              en.dashState = 14; // 突進発動
              en.dashAngle = angle;
            }
          }

          if (distToPlayer < en.radius + this.player.radius) {
            const dmgTaken = this.player.takeDamage(en.atk);
            if (dmgTaken > 0) {
              this.player.flashTimer = 10;
              this.addFloatingText(`-${Math.round(dmgTaken)}`, this.player.x, this.player.y - 22, '#ef4444', 16);
            }
          }
        } else if (en.type === 'ghost') {
          // 3. 黄昏のレイス (Ghost / Wraith): 浮遊して障害物をすり抜けつつ、ワープしてカース呪弾を射出
          en.x += Math.cos(angle) * en.speed;
          en.y += Math.sin(angle) * en.speed;

          en.teleportCooldown--;
          if (en.teleportCooldown <= 0) {
            en.teleportCooldown = 110;
            // 短距離ワープ
            const warpAngle = Math.random() * Math.PI * 2;
            const warpDist = 70 + Math.random() * 50;
            const wx = this.player.x + Math.cos(warpAngle) * warpDist;
            const wy = this.player.y + Math.sin(warpAngle) * warpDist;
            if (!this.dungeon.checkCollision(wx, wy, en.radius)) {
              en.x = wx;
              en.y = wy;
              // ワープ直後に弾を発射
              const fireAngle = Math.atan2(this.player.y - en.y, this.player.x - en.x);
              this.enemyProjectiles.push({
                x: en.x,
                y: en.y,
                vx: Math.cos(fireAngle) * 2.5,
                vy: Math.sin(fireAngle) * 2.5,
                radius: 5,
                life: 100,
                dmg: en.atk,
                color: '#38bdf8'
              });
            }
          }

          if (distToPlayer < en.radius + this.player.radius) {
            const dmgTaken = this.player.takeDamage(en.atk);
            if (dmgTaken > 0) {
              this.player.flashTimer = 10;
              this.addFloatingText(`-${Math.round(dmgTaken)}`, this.player.x, this.player.y - 22, '#ef4444', 16);
            }
          }
        } else {
          // 4. 忘却のスライム (Slime) & ボス (Boss): 粘り強く前進・近接突進
          const nextX = en.x + Math.cos(angle) * en.speed;
          const nextY = en.y + Math.sin(angle) * en.speed;

          if (!this.dungeon.checkCollision(nextX, en.y, en.radius)) en.x = nextX;
          if (!this.dungeon.checkCollision(en.x, nextY, en.radius)) en.y = nextY;

          // ボスはプレイヤー直撃狙撃弾 + 扇状拡散弾を放ち、立ち止まっていると必ず被弾する
          if (en.isBoss) {
            en.attackCooldown--;
            if (en.attackCooldown <= 0) {
              en.attackCooldown = 120; // 攻撃間隔を短縮

              // 1. プレイヤーの現在位置へ直撃する高速ターゲット弾 (立ち止まっていると必ず命中)
              this.enemyProjectiles.push({
                x: en.x,
                y: en.y,
                vx: Math.cos(angle) * 3.8,
                vy: Math.sin(angle) * 3.8,
                radius: 8,
                life: 120,
                dmg: en.atk * 1.2,
                color: '#f43f5e'
              });

              // 2. 逃げ道を塞ぐ扇状の波状弾 (左右への移動・位置取りを強制)
              for (let b = -2; b <= 2; b++) {
                if (b === 0) continue;
                const bAngle = angle + b * 0.28;
                this.enemyProjectiles.push({
                  x: en.x,
                  y: en.y,
                  vx: Math.cos(bAngle) * 3.2,
                  vy: Math.sin(bAngle) * 3.2,
                  radius: 6.5,
                  life: 110,
                  dmg: en.atk * 0.75,
                  color: '#fb7185'
                });
              }
            }
          }

          const bossTouch = en.isBoss ? 28 : (en.radius + this.player.radius);
          if (distToPlayer < bossTouch) {
            const dmgTaken = this.player.takeDamage(en.atk);
            if (dmgTaken > 0) {
              this.player.flashTimer = 10;
              this.addFloatingText(`-${Math.round(dmgTaken)}`, this.player.x, this.player.y - 22, '#ef4444', 16);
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

    // Exit Portal: Only opens when all rooms/floor are thoroughly explored (100%探索完了)
    const portalX = this.dungeon.exitPortal.x * 32 + 16;
    const portalY = this.dungeon.exitPortal.y * 32 + 16;
    const distToPortal = Math.hypot(this.player.x - portalX, this.player.y - portalY);

    if (distToPortal < 24 && !this.isFloorClearing) {
      if (this.dungeon.allExplored) {
        this.isFloorClearing = true;
        this.isPaused = true;
        if (this.ui.onFloorClear) {
          this.ui.onFloorClear(this.floor, () => {
            this.descendNextFloor();
          });
        } else {
          this.descendNextFloor();
        }
      } else {
        const pct = Math.round((this.dungeon.exploredFloorTiles / this.dungeon.totalFloorTiles) * 100);
        this.addFloatingText(`未踏領域あり！ (探索率: ${pct}%) 全エリアを探索してください`, portalX, portalY - 24, '#fde047');
      }
    }
  }

  descendNextFloor() {
    this.floor++;
    soundEngine.playVoice('voice_greeting');

    this.dungeon = new DungeonMap(70 + this.floor * 2, 70 + this.floor * 2, this.floor);
    this.player.x = this.dungeon.playerSpawn.x * 32;
    this.player.y = this.dungeon.playerSpawn.y * 32;

    // Floor Clear Bonus: Full heal & Shard reward
    this.player.hp = this.player.maxHp;
    this.player.mana = this.player.maxMana;
    this.player.shards += 50;

    this.projectiles = [];
    this.enemyProjectiles = [];

    this.camera.x = this.player.x - this.width / 2;
    this.camera.y = this.player.y - this.height / 2;

    this.addFloatingText(`黄昏第 ${this.floor} 層 到達`, this.player.x, this.player.y - 40, '#00e5ff');
    this.isPaused = false;
    this.isFloorClearing = false;
  }

  addFloatingText(text, x, y, color = '#ffffff', fontSize = 13) {
    this.floatingTexts.push({ text, x, y, life: 42, maxLife: 42, color, fontSize });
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
          // Portal (Glowing vortex when fully explored, locked when not)
          this.ctx.fillStyle = '#0f172a';
          this.ctx.fillRect(screenX, screenY, 32, 32);
          this.ctx.save();
          this.ctx.beginPath();
          this.ctx.arc(screenX + 16, screenY + 16, 12, 0, Math.PI * 2);
          this.ctx.fillStyle = this.dungeon.allExplored ? '#9333ea' : '#475569';
          this.ctx.shadowBlur = this.dungeon.allExplored ? 16 : 0;
          this.ctx.shadowColor = '#c084fc';
          this.ctx.fill();
          this.ctx.restore();

          this.ctx.fillStyle = this.dungeon.allExplored ? '#fef08a' : '#94a3b8';
          this.ctx.font = 'bold 9px sans-serif';
          this.ctx.textAlign = 'center';
          this.ctx.fillText(this.dungeon.allExplored ? '深淵ポータル [開放]' : 'ポータル [封鎖中:全域探索が必要]', screenX + 16, screenY - 8);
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

      if (en.flashTimer > 0) en.flashTimer--;

      this.ctx.save();
      if (en.flashTimer > 0) {
        // Hit flash white outline
        this.ctx.shadowBlur = 14;
        this.ctx.shadowColor = '#ffffff';
      }

      if (en.isBoss) {
        // Boss Titan: Draw Large Boss Illustration with breathing pulse
        const bossScale = 1 + Math.sin(this.animTime * 3) * 0.04;
        this.ctx.translate(sx, sy);
        this.ctx.scale(bossScale, bossScale);
        if (this.bossImg.complete) {
          this.ctx.drawImage(this.bossImg, -38, -48, 76, 76);
        } else {
          this.ctx.beginPath();
          this.ctx.arc(0, 0, en.visualRadius || 34, 0, Math.PI * 2);
          this.ctx.fillStyle = '#f43f5e';
          this.ctx.fill();
        }
      } else {
        // Render High-Fidelity Illustrated Mob Sprite (Lapis・Bossと同一の画風・グラデーション質感)
        this.ctx.translate(sx, sy);
        const sprite = this.mobSprites[en.type] || this.mobSprites.slime;
        const sw = sprite.width;
        const sh = sprite.height;

        // Subtle animation pulse
        if (en.type === 'slime') {
          const squish = 1 + Math.sin(this.animTime * 6) * 0.12;
          this.ctx.scale(squish, 2 - squish);
        } else if (en.type === 'ghost') {
          const floatY = Math.sin(this.animTime * 5) * 3;
          this.ctx.translate(0, floatY);
        } else if (en.type === 'skeleton') {
          if (en.dashState > 0) {
            this.ctx.scale(1.2, 0.9);
          }
        }

        this.ctx.drawImage(sprite, -sw / 2, -sh / 2);
      }
      this.ctx.restore();

      // Enemy HP bar
      const barW = en.isBoss ? 52 : 24;
      const hpPct = Math.max(0, en.hp / en.maxHp);
      this.ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
      this.ctx.fillRect(sx - barW / 2, sy - en.radius - 12, barW, 4);
      this.ctx.fillStyle = en.isBoss ? '#f43f5e' : '#38bdf8';
      this.ctx.fillRect(sx - barW / 2, sy - en.radius - 12, barW * hpPct, 4);

      if (en.isBoss || en.isElite) {
        this.ctx.fillStyle = en.isBoss ? '#fef08a' : '#f59e0b';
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

    if (this.player.flashTimer > 0) {
      this.player.flashTimer--;
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.arc(psx, psy, this.player.radius + 5, 0, Math.PI * 2);
      this.ctx.fillStyle = 'rgba(239, 68, 68, 0.45)';
      this.ctx.fill();
      this.ctx.restore();
    }

    this.ctx.save();
    // Facing direction beam & Star Staff
    this.ctx.beginPath();
    this.ctx.moveTo(psx, psy);
    this.ctx.lineTo(psx + Math.cos(this.player.facingAngle) * 20, psy + Math.sin(this.player.facingAngle) * 20);
    this.ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
    this.ctx.lineWidth = 1.5;
    this.ctx.stroke();

    // Lapis Character (巫女ラピス: ゲームの世界観公式アセットスプライトを直接描画)
    this.ctx.save();
    this.ctx.translate(psx, psy);

    // Starlight Aura (足元に広がる神秘的な星脈の魔法陣オーラ)
    this.ctx.save();
    this.ctx.rotate(this.animTime * 1.2);
    this.ctx.beginPath();
    this.ctx.arc(0, 0, this.player.radius + 6, 0, Math.PI * 2);
    this.ctx.strokeStyle = 'rgba(0, 229, 255, 0.4)';
    this.ctx.lineWidth = 1.5;
    this.ctx.stroke();
    // 4 points star sigil
    for (let p = 0; p < 4; p++) {
      const pAngle = (p * Math.PI) / 2;
      this.ctx.fillStyle = '#fde047';
      this.ctx.fillRect(Math.cos(pAngle) * (this.player.radius + 5) - 1.5, Math.sin(pAngle) * (this.player.radius + 5) - 1.5, 3, 3);
    }
    this.ctx.restore();

    // Official Lapis Cutout Sprite (UI・世界観と完全一致した美麗キャラクター)
    if (this.lapisImg.complete) {
      // Facing direction flip
      const isFacingLeft = Math.cos(this.player.facingAngle) < 0;
      this.ctx.save();
      if (isFacingLeft) this.ctx.scale(-1, 1);

      // Draw Character Sprite centered
      const spriteW = 38;
      const spriteH = 38;
      this.ctx.shadowBlur = 10;
      this.ctx.shadowColor = 'rgba(0, 229, 255, 0.6)';
      this.ctx.drawImage(this.lapisImg, -spriteW / 2, -spriteH / 2 - 2, spriteW, spriteH);
      this.ctx.restore();
    } else {
      // Fallback
      this.ctx.beginPath();
      this.ctx.arc(0, 0, this.player.radius, 0, Math.PI * 2);
      this.ctx.fillStyle = '#0f172a';
      this.ctx.fill();
      this.ctx.strokeStyle = '#00e5ff';
      this.ctx.lineWidth = 2.2;
      this.ctx.stroke();
    }

    // Star-Wand Staff orb floating towards facing angle
    const staffX = Math.cos(this.player.facingAngle) * 18;
    const staffY = Math.sin(this.player.facingAngle) * 18;
    this.ctx.beginPath();
    this.ctx.arc(staffX, staffY, 3.5, 0, Math.PI * 2);
    this.ctx.fillStyle = '#ffffff';
    this.ctx.shadowBlur = 12;
    this.ctx.shadowColor = '#00e5ff';
    this.ctx.fill();

    this.ctx.restore();
    this.ctx.restore();

    // 7. Floating Text Numbers (高コントラスト・くっきりしたダメージ数値表示)
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 0.8;
      ft.life--;
      const alpha = ft.life / ft.maxLife;

      const fsx = ft.x - this.camera.x;
      const fsy = ft.y - this.camera.y;

      this.ctx.save();
      this.ctx.globalAlpha = Math.min(1, alpha * 1.3);
      this.ctx.font = `900 ${ft.fontSize || 14}px sans-serif`;
      this.ctx.textAlign = 'center';

      // Thick dark outline for readability
      this.ctx.lineWidth = 3.5;
      this.ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      this.ctx.strokeText(ft.text, fsx, fsy);

      this.ctx.fillStyle = ft.color;
      this.ctx.shadowBlur = 8;
      this.ctx.shadowColor = ft.color;
      this.ctx.fillText(ft.text, fsx, fsy);
      this.ctx.restore();

      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    // 8. In-Game Mini-Map HUD (右上ミニマップ: 一度探索した場所を記録表示)
    this.renderMiniMap();
  }

  renderMiniMap() {
    const mapSize = 110;
    const padding = 12;
    const mx = this.width - mapSize - padding;
    const my = padding;

    this.ctx.save();
    // Background frame
    this.ctx.fillStyle = 'rgba(6, 9, 22, 0.85)';
    this.ctx.fillRect(mx, my, mapSize, mapSize);
    this.ctx.strokeStyle = 'rgba(147, 197, 253, 0.35)';
    this.ctx.lineWidth = 1.5;
    this.ctx.strokeRect(mx, my, mapSize, mapSize);

    const scale = mapSize / this.dungeon.width;

    // Draw explored tiles
    for (let ty = 0; ty < this.dungeon.height; ty++) {
      for (let tx = 0; tx < this.dungeon.width; tx++) {
        if (!this.dungeon.explored[ty][tx]) continue;

        const tileType = this.dungeon.tiles[ty][tx];
        const px = mx + tx * scale;
        const py = my + ty * scale;

        if (tileType === 1) {
          this.ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
          this.ctx.fillRect(px, py, Math.ceil(scale), Math.ceil(scale));
        } else if (tileType === 2) {
          this.ctx.fillStyle = this.dungeon.allExplored ? '#a855f7' : '#64748b';
          this.ctx.fillRect(px - 1, py - 1, Math.ceil(scale) + 2, Math.ceil(scale) + 2);
        } else {
          this.ctx.fillStyle = this.dungeon.visible[ty][tx] ? 'rgba(56, 189, 248, 0.55)' : 'rgba(30, 58, 110, 0.35)';
          this.ctx.fillRect(px, py, Math.ceil(scale), Math.ceil(scale));
        }
      }
    }

    // Player icon (blinking cyan dot)
    const pX = mx + (this.player.x / 32) * scale;
    const pY = my + (this.player.y / 32) * scale;
    this.ctx.beginPath();
    this.ctx.arc(pX, pY, 2.8, 0, Math.PI * 2);
    this.ctx.fillStyle = '#00e5ff';
    this.ctx.shadowBlur = 6;
    this.ctx.shadowColor = '#00e5ff';
    this.ctx.fill();

    // Map label / status
    this.ctx.fillStyle = '#bae6fd';
    this.ctx.font = 'bold 8.5px sans-serif';
    this.ctx.textAlign = 'left';
    this.ctx.fillText('MINI-MAP', mx + 5, my + 11);

    this.ctx.restore();
  }
}
