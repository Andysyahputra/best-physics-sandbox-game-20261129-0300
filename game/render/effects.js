// CYMATICA — render/effects.js
// One job: transient effects. Break particles (shards that fly and fade),
// lock sparkles, pulser rings and damper heat shimmer. Effects are pure
// visual state: they never touch the physics.

import { mulberry32 } from '../core/physics.js';

class Particle {
  constructor(x, y, vx, vy, life, size, colour) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.life = life; // seconds remaining
    this.maxLife = life;
    this.size = size;
    this.colour = colour;
    this.spin = (Math.random() - 0.5) * 8;
    this.angle = Math.random() * Math.PI * 2;
  }
}

export class Effects {
  constructor() {
    this.particles = [];
    this.rings = []; // {x, y, r, maxR, life, colour}
    this.sparkles = []; // {x, y, life, size}
    this.rng = mulberry32(4242);
  }

  /** A strut snap: 14 shards in the break colours + a shockwave ring. */
  burst(x, y) {
    for (let i = 0; i < 14; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = 60 + this.rng() * 160;
      const colours = ['#f43f5e', '#f97316', '#facc15', '#e2e8f0'];
      this.particles.push(new Particle(
        x, y, Math.cos(a) * sp, Math.sin(a) * sp - 40,
        0.5 + this.rng() * 0.5, 2 + this.rng() * 3.5,
        colours[Math.floor(this.rng() * colours.length)],
      ));
    }
    this.rings.push({ x, y, r: 4, maxR: 90, life: 0.45, maxLife: 0.45, colour: '#f43f5e' });
  }

  /** An anchor snapping off the wall: heavier debris. */
  anchorBurst(x, y) {
    for (let i = 0; i < 22; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = 40 + this.rng() * 200;
      this.particles.push(new Particle(
        x, y, Math.cos(a) * sp, Math.sin(a) * sp - 60,
        0.6 + this.rng() * 0.6, 3 + this.rng() * 4,
        i % 3 === 0 ? '#f43f5e' : '#94a3b8',
      ));
    }
    this.rings.push({ x, y, r: 6, maxR: 130, life: 0.6, maxLife: 0.6, colour: '#fda4af' });
  }

  /** A node locking to an antinode: a quick sparkle at the node. */
  sparkle(x, y) {
    for (let i = 0; i < 6; i++) {
      this.sparkles.push({
        x: x + (this.rng() - 0.5) * 22,
        y: y + (this.rng() - 0.5) * 22,
        life: 0.5 + this.rng() * 0.3,
        maxLife: 0.8,
        size: 1.5 + this.rng() * 2.5,
      });
    }
  }

  /** A pulser firing: an expanding ring in pulser yellow. */
  pulserRing(x, y) {
    this.rings.push({ x, y, r: 10, maxR: 170, life: 0.9, maxLife: 0.9, colour: '#facc15' });
  }

  /** A resonator dumping its stored energy: a blue shockwave ring. */
  resonatorRing(x, y, energy) {
    this.rings.push({
      x, y, r: 8, maxR: 60 + energy * 1.4, life: 0.8, maxLife: 0.8, colour: '#38bdf8',
    });
  }

  /** Advance all effects by dt seconds. */
  update(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 320 * dt; // screen gravity for shards
      p.angle += p.spin * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const r of this.rings) {
      r.r += (r.maxR - r.r) * dt * 6;
      r.life -= dt;
    }
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const s of this.sparkles) s.life -= dt;
    this.sparkles = this.sparkles.filter((s) => s.life > 0);
  }

  /** Draw all live effects on top of the parts. */
  draw(ctx) {
    ctx.save();
    for (const r of this.rings) {
      const a = Math.max(0, r.life / r.maxLife) * 0.8;
      ctx.strokeStyle = r.colour;
      ctx.globalAlpha = a;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const p of this.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.colour;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (const s of this.sparkles) {
      const a = Math.max(0, s.life / s.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = '#a5f3fc';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Damper heat shimmer: wavy lines above a hot damper's midpoint. */
  drawHeatShimmer(ctx, sim, camera) {
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.5)';
    ctx.lineWidth = 1.5;
    for (const link of sim.links) {
      if (link.kind !== 'damper') continue;
      const heat = Math.min(1, link.constraint.heat);
      if (heat < 0.25) continue;
      const mx = camera.worldToScreenX((link.a.x + link.b.x) / 2);
      const my = camera.worldToScreenY((link.a.y + link.b.y) / 2);
      const t = performance.now() / 1000;
      for (let i = 0; i < 3; i++) {
        const x0 = mx - 12 + i * 12;
        ctx.beginPath();
        for (let yy = 0; yy <= 18; yy += 3) {
          const xx = x0 + Math.sin(yy * 0.5 + t * 6 + i) * 3 * heat;
          if (yy === 0) ctx.moveTo(xx, my - yy);
          else ctx.lineTo(xx, my - yy);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}
