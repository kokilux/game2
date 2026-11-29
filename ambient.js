// Particles & Ambient Star Dust Canvas Visualizer
export class AmbientVisualizer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.initParticles(60);
    this.lastFrameTime = null;
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  resize() {
    // Backing store in device pixels, drawing coordinates in CSS pixels.
    this.dpr = window.devicePixelRatio || 1;
    this.width = this.canvas.parentElement.clientWidth;
    this.height = this.canvas.parentElement.clientHeight;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  initParticles(count) {
    this.particles = [];
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: (Math.random() - 0.5) * 0.4,
        vy: -0.2 - Math.random() * 0.6, // float upward like dissolving soul fragments
        radius: 1 + Math.random() * 2.5,
        alpha: 0.1 + Math.random() * 0.7,
        alphaSpeed: 0.005 + Math.random() * 0.01,
        color: ['#7dd3fc', '#d8b4fe', '#fde047', '#ffffff'][Math.floor(Math.random() * 4)]
      });
    }
  }

  // Burst effect when tapping or finishing boss
  createBurst(x, y, color = '#38bdf8', count = 25) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 4.5;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 1.5 + Math.random() * 3,
        alpha: 1,
        alphaSpeed: 0.02 + Math.random() * 0.03,
        color: color,
        ephemeral: true
      });
    }
  }

  /**
   * Elapsed time in 60 Hz frame units, clamped so a backgrounded tab does not
   * fast-forward every particle on return.
   */
  frameDelta(now) {
    const t = typeof now === 'number' ? now : performance.now();
    if (this.lastFrameTime == null) {
      this.lastFrameTime = t;
      return 1;
    }
    const dt = (t - this.lastFrameTime) / (1000 / 60);
    this.lastFrameTime = t;
    if (!Number.isFinite(dt) || dt <= 0) return 1;
    return Math.min(dt, 6); // 100 ms
  }

  animate(now) {
    // Per-frame constants below are calibrated for 60 Hz; scale by real time so
    // drift speed and spark decay are identical on 60 Hz and 120 Hz displays.
    const k = this.frameDelta(now);

    this.ctx.clearRect(0, 0, this.width, this.height);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * k;
      p.y += p.vy * k;

      if (p.ephemeral) {
        p.alpha -= p.alphaSpeed * k;
        p.vy += 0.03 * k; // slight gravity for burst sparks
        if (p.alpha <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
      } else {
        p.alpha += p.alphaSpeed * k;
        if (p.alpha > 0.8 || p.alpha < 0.1) {
          p.alphaSpeed = -p.alphaSpeed;
        }
        if (p.y < 0) {
          p.y = this.height;
          p.x = Math.random() * this.width;
        }
        if (p.x < 0) p.x = this.width;
        if (p.x > this.width) p.x = 0;
      }

      this.ctx.save();
      this.ctx.globalAlpha = Math.max(0, p.alpha);
      this.ctx.fillStyle = p.color;
      this.ctx.shadowBlur = p.ephemeral ? 12 : 6;
      this.ctx.shadowColor = p.color;
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.restore();
    }

    requestAnimationFrame(this.animate);
  }
}
