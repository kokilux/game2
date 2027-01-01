import { soundEngine } from '../sound.js';

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 12;
    this.speed = 3.6;
    this.vx = 0;
    this.vy = 0;
    this.facingAngle = 0;

    // Stats
    this.maxHp = 100;
    this.hp = 100;
    this.mana = 100;
    this.maxMana = 100;
    this.atk = 22;
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 50;
    this.shards = 0;
    this.stardust = 0;

    // Relics & Passives
    this.relics = [];
    this.dashCooldown = 0;
    this.isDashing = false;
    this.dashTimer = 0;
    this.invulnerableTimer = 0;

    // Skills Cooldowns
    this.skills = {
      reversal: { cd: 0, maxCd: 6000, name: '刻の逆行', cost: 25 },
      sunburst: { cd: 0, maxCd: 4500, name: '天球調相', cost: 20 },
      ultimate: { cd: 0, maxCd: 12000, name: '儚き絶唱', cost: 60 }
    };

    // Auto Mana Regen
    this.manaRegen = 0.25;

    // Animation frames
    this.walkCycle = 0;
    this.trail = [];
  }

  update(keys, mousePos, camera, dungeon) {
    // Dash / Movement Decay
    if (this.dashCooldown > 0) this.dashCooldown--;
    if (this.invulnerableTimer > 0) this.invulnerableTimer--;

    // Mana Regen
    this.mana = Math.min(this.maxMana, this.mana + this.manaRegen);

    if (this.isDashing) {
      this.dashTimer--;
      if (this.dashTimer <= 0) {
        this.isDashing = false;
      }
    } else {
      // Normal Input Movement (WASD or Arrow Keys)
      let dx = 0;
      let dy = 0;

      if (keys['w'] || keys['W'] || keys['ArrowUp']) dy -= 1;
      if (keys['s'] || keys['S'] || keys['ArrowDown']) dy += 1;
      if (keys['a'] || keys['A'] || keys['ArrowLeft']) dx -= 1;
      if (keys['d'] || keys['D'] || keys['ArrowRight']) dx += 1;

      if (dx !== 0 && dy !== 0) {
        const inv = 1 / Math.SQRT2;
        dx *= inv;
        dy *= inv;
      }

      let moveSpeed = this.speed;
      if (this.hasRelic('羽衣')) moveSpeed *= 1.25;

      this.vx = dx * moveSpeed;
      this.vy = dy * moveSpeed;

      if (dx !== 0 || dy !== 0) {
        this.walkCycle += 0.25;
      }
    }

    // Attempt Collision Move X then Y
    const nextX = this.x + this.vx;
    if (!dungeon.checkCollision(nextX, this.y, this.radius)) {
      this.x = nextX;
    }
    const nextY = this.y + this.vy;
    if (!dungeon.checkCollision(this.x, nextY, this.radius)) {
      this.y = nextY;
    }

    // Aim facing angle towards Mouse in world space
    const worldMouseX = mousePos.x + camera.x;
    const worldMouseY = mousePos.y + camera.y;
    this.facingAngle = Math.atan2(worldMouseY - this.y, worldMouseX - this.x);

    // Afterimage trail for dash / swiftness
    if (this.isDashing || this.hasRelic('羽衣')) {
      if (Math.random() < 0.4) {
        this.trail.push({ x: this.x, y: this.y, alpha: 0.6, color: '#00e5ff' });
      }
    }
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].alpha -= 0.05;
      if (this.trail[i].alpha <= 0) this.trail.splice(i, 1);
    }

    // Skill cooldown updates
    const now = Date.now();
    for (const key in this.skills) {
      if (this.skills[key].lastUsed) {
        const passed = now - this.skills[key].lastUsed;
        const maxCd = this.hasRelic('砂時計') ? this.skills[key].maxCd * 0.75 : this.skills[key].maxCd;
        this.skills[key].cdRatio = Math.max(0, 1 - passed / maxCd);
      } else {
        this.skills[key].cdRatio = 0;
      }
    }
  }

  performDash() {
    if (this.dashCooldown > 0) return false;

    this.isDashing = true;
    this.dashTimer = 9;
    this.dashCooldown = 40; // ~0.65s
    this.invulnerableTimer = 14;

    let dashSpeed = 11.5;
    this.vx = Math.cos(this.facingAngle) * dashSpeed;
    this.vy = Math.sin(this.facingAngle) * dashSpeed;

    soundEngine.playGlassTone(980, 0.08, 0.8);
    return true;
  }

  hasRelic(keyword) {
    return this.relics.some(r => r.includes(keyword));
  }

  takeDamage(amount) {
    if (this.invulnerableTimer > 0) return 0;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnerableTimer = 22; // Brief grace period
    soundEngine.playHitSound(true);
    return amount;
  }

  gainXp(amount) {
    this.xp += amount;
    if (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.xpToNext = Math.round(this.xpToNext * 1.5);
      this.maxHp += 15;
      this.hp = this.maxHp;
      this.atk += 4;
      soundEngine.playBurstFanfare();
      return true; // Leveled up
    }
    return false;
  }
}
