import { soundEngine } from '../sound.js';

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 13;
    this.speed = 2.4; // Controlled, deliberate movement speed
    this.vx = 0;
    this.vy = 0;
    this.facingAngle = 0;

    // Stats
    this.maxHp = 100;
    this.hp = 100;
    this.mana = 100;
    this.maxMana = 100;
    this.atk = 24;
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 40;
    this.shards = 0;

    // Relics & Passives
    this.relics = [];
    this.dashCooldown = 0;
    this.isDashing = false;
    this.dashTimer = 0;
    this.invulnerableTimer = 0;

    // SINGLE intuitive signature ultimate ability: 儚き絶唱 (COSMIC SUPERNOVA)
    this.ultimate = {
      charge: 100, // 0 to 100%
      maxCharge: 100,
      cost: 100,
      name: '儚き絶唱 (SUPERNOVA)'
    };

    // Auto Mana Regen
    this.manaRegen = 0.2;

    // Animation frames
    this.walkCycle = 0;
    this.trail = [];
  }

  update(keys, mousePos, camera, dungeon) {
    if (this.dashCooldown > 0) this.dashCooldown--;
    if (this.invulnerableTimer > 0) this.invulnerableTimer--;

    // Mana & Ultimate passive trickle
    this.mana = Math.min(this.maxMana, this.mana + this.manaRegen);
    this.ultimate.charge = Math.min(this.ultimate.maxCharge, this.ultimate.charge + 0.05);

    if (this.isDashing) {
      this.dashTimer--;
      if (this.dashTimer <= 0) {
        this.isDashing = false;
      }
    } else {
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
      this.vx = dx * moveSpeed;
      this.vy = dy * moveSpeed;

      if (dx !== 0 || dy !== 0) {
        this.walkCycle += 0.2;
      }
    }

    const nextX = this.x + this.vx;
    if (!dungeon.checkCollision(nextX, this.y, this.radius)) {
      this.x = nextX;
    }
    const nextY = this.y + this.vy;
    if (!dungeon.checkCollision(this.x, nextY, this.radius)) {
      this.y = nextY;
    }

    const worldMouseX = mousePos.x + camera.x;
    const worldMouseY = mousePos.y + camera.y;
    this.facingAngle = Math.atan2(worldMouseY - this.y, worldMouseX - this.x);

    if (this.isDashing) {
      this.trail.push({ x: this.x, y: this.y, alpha: 0.65, color: '#00e5ff' });
    }
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].alpha -= 0.06;
      if (this.trail[i].alpha <= 0) this.trail.splice(i, 1);
    }
  }

  performDash() {
    if (this.dashCooldown > 0) return false;

    this.isDashing = true;
    this.dashTimer = 8;
    this.dashCooldown = this.hasRelic('砂時計') ? 30 : 42;
    this.invulnerableTimer = 16;

    let dashSpeed = this.hasRelic('砂時計') ? 10.5 : 8.5;
    this.vx = Math.cos(this.facingAngle) * dashSpeed;
    this.vy = Math.sin(this.facingAngle) * dashSpeed;

    soundEngine.playGlassTone(920, 0.08, 0.8);
    return true;
  }

  hasRelic(keyword) {
    return this.relics.some(r => r.includes(keyword));
  }

  takeDamage(amount) {
    if (this.invulnerableTimer > 0) return 0;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnerableTimer = 24;
    soundEngine.playHitSound(true);
    return amount;
  }

  gainXp(amount) {
    this.xp += amount;
    this.ultimate.charge = Math.min(this.ultimate.maxCharge, this.ultimate.charge + amount * 0.4);

    if (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.xpToNext = Math.round(this.xpToNext * 1.45);
      soundEngine.playBurstFanfare();
      return true; // Leveled up! Triggers 3-choice upgrade modal
    }
    return false;
  }
}
