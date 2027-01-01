import { soundEngine } from '../sound.js';

export class DungeonMap {
  constructor(width = 54, height = 54, floor = 1) {
    this.width = width;
    this.height = height;
    this.floor = floor;
    this.tiles = Array.from({ length: height }, () => Array(width).fill(1)); // 1: Wall, 0: Floor, 2: Exit
    this.explored = Array.from({ length: height }, () => Array(width).fill(false));
    this.visible = Array.from({ length: height }, () => Array(width).fill(false));
    this.rooms = [];
    this.enemies = [];
    this.items = [];
    this.relicAltars = [];
    this.playerSpawn = { x: 27, y: 27 };
    this.exitPortal = { x: 27, y: 27 };

    this.generate();
  }

  generate() {
    const roomCount = 7 + Math.min(5, this.floor);
    const minSize = 7;
    const maxSize = 13;

    for (let i = 0; i < roomCount * 5; i++) {
      if (this.rooms.length >= roomCount) break;

      const w = Math.floor(minSize + Math.random() * (maxSize - minSize));
      const h = Math.floor(minSize + Math.random() * (maxSize - minSize));
      const x = Math.floor(2 + Math.random() * (this.width - w - 4));
      const y = Math.floor(2 + Math.random() * (this.height - h - 4));

      const newRoom = { x, y, w, h, cx: Math.floor(x + w / 2), cy: Math.floor(y + h / 2) };

      let overlap = false;
      for (const r of this.rooms) {
        if (
          x <= r.x + r.w + 2 &&
          x + w + 2 >= r.x &&
          y <= r.y + r.h + 2 &&
          y + h + 2 >= r.y
        ) {
          overlap = true;
          break;
        }
      }

      if (!overlap) {
        this.carveRoom(newRoom);
        if (this.rooms.length > 0) {
          const prev = this.rooms[this.rooms.length - 1];
          this.carveCorridor(prev.cx, prev.cy, newRoom.cx, newRoom.cy);
        }
        this.rooms.push(newRoom);
      }
    }

    if (this.rooms.length > 2) {
      const first = this.rooms[0];
      const last = this.rooms[this.rooms.length - 1];
      this.carveCorridor(first.cx, first.cy, last.cx, last.cy);
    }

    if (this.rooms.length > 0) {
      this.playerSpawn = { x: this.rooms[0].cx, y: this.rooms[0].cy };
    }

    const exitRoom = this.rooms[this.rooms.length - 1] || this.rooms[0];
    this.exitPortal = { x: exitRoom.cx, y: exitRoom.cy };
    this.tiles[this.exitPortal.y][this.exitPortal.x] = 2;

    this.populate();
  }

  carveRoom(room) {
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) {
        this.tiles[y][x] = 0;
      }
    }
  }

  carveCorridor(x1, y1, x2, y2) {
    let cx = x1;
    let cy = y1;

    while (cx !== x2) {
      this.tiles[cy][cx] = 0;
      this.tiles[Math.min(this.height - 2, cy + 1)][cx] = 0;
      cx += (x2 > cx) ? 1 : -1;
    }
    while (cy !== y2) {
      this.tiles[cy][cx] = 0;
      this.tiles[cy][Math.min(this.width - 2, cx + 1)] = 0;
      cy += (y2 > cy) ? 1 : -1;
    }
  }

  populate() {
    this.enemies = [];
    this.items = [];
    this.relicAltars = [];

    for (let i = 1; i < this.rooms.length; i++) {
      const room = this.rooms[i];
      const isBossRoom = (i === this.rooms.length - 1);

      if (isBossRoom) {
        // Boss Entity
        this.enemies.push({
          id: `boss_${this.floor}`,
          isBoss: true,
          type: 'boss',
          name: this.floor % 2 === 0 ? '忘却の巨神・オブリビオン' : '黄昏の巨影・エコーゴーレム',
          x: room.cx * 32,
          y: room.cy * 32,
          hp: 400 + this.floor * 220,
          maxHp: 400 + this.floor * 220,
          speed: 1.05 + this.floor * 0.08,
          radius: 30,
          atk: 15 + this.floor * 5,
          attackCooldown: 0,
          xpReward: 90 + this.floor * 30
        });
      } else {
        // Regular enemies: slimes (crawler) & eye-beasts (shooter)
        const count = 2 + Math.floor(Math.random() * 2);
        for (let j = 0; j < count; j++) {
          const ex = (room.x + 1.5 + Math.random() * (room.w - 3)) * 32;
          const ey = (room.y + 1.5 + Math.random() * (room.h - 3)) * 32;
          const isShooter = Math.random() < 0.45;

          this.enemies.push({
            id: `enemy_${i}_${j}`,
            isBoss: false,
            type: isShooter ? 'eye' : 'slime',
            name: isShooter ? '虚無の邪眼' : '忘却のスライム',
            x: ex,
            y: ey,
            hp: 35 + this.floor * 15,
            maxHp: 35 + this.floor * 15,
            speed: isShooter ? 1.05 : 1.35,
            radius: isShooter ? 15 : 14,
            atk: 7 + this.floor * 2.5,
            attackCooldown: Math.random() * 50,
            xpReward: 12 + this.floor * 4
          });
        }
      }

      // Memory Shards placed on floor
      if (!isBossRoom) {
        this.items.push({
          type: 'shard',
          x: (room.cx + (Math.random() - 0.5) * 4) * 32,
          y: (room.cy + (Math.random() - 0.5) * 4) * 32,
          value: 8 + this.floor * 4,
          radius: 12
        });
      }

      // Special Room: Relic Altar
      if (i === Math.floor(this.rooms.length / 2)) {
        this.relicAltars.push({
          x: room.cx * 32,
          y: room.cy * 32,
          radius: 20,
          opened: false,
          relicName: this.getRandomRelicName()
        });
      }
    }
  }

  getRandomRelicName() {
    const relics = [
      '黄昏の砂時計 (ダッシュ速度+25% & 再使用短縮)',
      '天球の星核 (通常魔法弾が2連射化)',
      '忘却の楔 (クリティカル率+25%)',
      '日蝕の結晶 (被弾時に自動で衝撃波反撃)',
      '生命の泉香 (フロア移動時にHPが50%回復)'
    ];
    return relics[Math.floor(Math.random() * relics.length)];
  }

  updateVisibility(playerX, playerY, sightRadius = 10) {
    const pTileX = Math.floor(playerX / 32);
    const pTileY = Math.floor(playerY / 32);

    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        this.visible[y][x] = false;
      }
    }

    const r2 = sightRadius * sightRadius;
    const startY = Math.max(0, pTileY - sightRadius);
    const endY = Math.min(this.height - 1, pTileY + sightRadius);
    const startX = Math.max(0, pTileX - sightRadius);
    const endX = Math.min(this.width - 1, pTileX + sightRadius);

    for (let y = startY; y <= endY; y++) {
      for (let x = startX; x <= endX; x++) {
        const d2 = (x - pTileX) * (x - pTileX) + (y - pTileY) * (y - pTileY);
        if (d2 <= r2) {
          if (this.hasLineOfSight(pTileX, pTileY, x, y)) {
            this.visible[y][x] = true;
            this.explored[y][x] = true;
          }
        }
      }
    }
  }

  hasLineOfSight(x0, y0, x1, y1) {
    let dx = Math.abs(x1 - x0);
    let dy = Math.abs(y1 - y0);
    let sx = (x0 < x1) ? 1 : -1;
    let sy = (y0 < y1) ? 1 : -1;
    let err = dx - dy;

    let cx = x0;
    let cy = y0;

    while (cx !== x1 || cy !== y1) {
      if ((cx !== x0 || cy !== y0) && this.tiles[cy][cx] === 1) {
        return false;
      }
      let e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        cx += sx;
      }
      if (e2 < dx) {
        err += dx;
        cy += sy;
      }
    }
    return true;
  }

  isWall(tileX, tileY) {
    if (tileX < 0 || tileX >= this.width || tileY < 0 || tileY >= this.height) return true;
    return this.tiles[tileY][tileX] === 1;
  }

  checkCollision(x, y, radius = 11) {
    const left = Math.floor((x - radius) / 32);
    const right = Math.floor((x + radius) / 32);
    const top = Math.floor((y - radius) / 32);
    const bottom = Math.floor((y + radius) / 32);

    for (let ty = top; ty <= bottom; ty++) {
      for (let tx = left; tx <= right; tx++) {
        if (this.isWall(tx, ty)) {
          return true;
        }
      }
    }
    return false;
  }
}
