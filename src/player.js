import { soundEngine } from '../sound.js';

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 13;
    this.speed = 4.2; // 滑らかで狙いやすく、操作しやすい心地よい移動速度へ微調整 (5.2 -> 4.2)
    this.vx = 0;
    this.vy = 0;
    this.facingAngle = 0;

    // Stats
    this.maxHp = 100;
    this.hp = 100;
    this.mana = 100;
    this.maxMana = 100;
    this.atk = 38; // 1発の弾丸ダメージを引き上げ、弾数減でも爽快な撃破感を両立
    this.critChance = 0.0; // 最初はクリティカル確率0% (能力・レリックで確率強化)
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 40;
    this.shards = 0;

    // Relics & Passives
    this.relics = [];
    this.invulnerableTimer = 0;

    // SINGLE intuitive signature ultimate ability: 儚き絶唱 (SPACEで発動)
    this.ultimate = {
      charge: 100, // 0 to 100%
      maxCharge: 100,
      cost: 100,
      name: '儚き絶唱 [SPACE]'
    };

    // Auto Mana Regen
    this.manaRegen = 0.2;

    // Animation frames
    this.walkCycle = 0;
  }

  update(keys, mousePos, camera, dungeon) {
    if (this.invulnerableTimer > 0) this.invulnerableTimer--;

    // Mana & Ultimate passive trickle
    this.mana = Math.min(this.maxMana, this.mana + this.manaRegen);
    this.ultimate.charge = Math.min(this.ultimate.maxCharge, this.ultimate.charge + 0.05);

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
