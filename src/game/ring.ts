// The boxing ring, seen from above: crowd, apron, canvas mat, three ropes per side and corner posts.
// Everything that never moves is painted once into an offscreen canvas (re-painted on resize);
// only the ropes (which wobble when a face bounces off them) and camera flashes are drawn every frame.

import { COMIC_FONT } from './assets';

const TAU = Math.PI * 2;

export const ARENA_COLOR = '#1b1530';
const MAT_COLOR = '#f3ead2';
const APRON_COLOR = '#d62839';
const ROPE_COLORS = ['#e53935', '#ffffff', '#1e63d6']; // inner -> outer
const PAD_COLORS = ['#e53935', '#fafafa', '#1e63d6', '#fafafa']; // TL red corner, TR, BR blue corner, BL
const CROWD_BODIES = ['#3a2f5b', '#4b3b6e', '#2e4a62', '#5a3f4f', '#3d5a40', '#6b4a3a'];
const CROWD_SKIN = ['#8d6e63', '#c69c7a', '#5d4037', '#e0b48f', '#a1887f'];

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface RingLayout {
  w: number;
  h: number;
  /** Outer edge of the ring platform. */
  platform: Rect;
  /** The innermost rope: what faces bounce off. */
  ropes: Rect;
  ropeGap: number;
  ropeWidth: number;
  postR: number;
}

/** 0 top, 1 right, 2 bottom, 3 left */
export type Side = 0 | 1 | 2 | 3;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

export function computeRingLayout(w: number, h: number): RingLayout {
  const m = Math.min(w, h);
  const crowd = clamp(m * 0.06, 12, 64);
  const apron = clamp(m * 0.045, 14, 38);
  return {
    w,
    h,
    platform: { x0: crowd, y0: crowd, x1: w - crowd, y1: h - crowd },
    ropes: { x0: crowd + apron, y0: crowd + apron, x1: w - crowd - apron, y1: h - crowd - apron },
    ropeGap: apron * 0.24,
    ropeWidth: clamp(apron * 0.2, 3, 7),
    postR: apron * 0.6,
  };
}

// ------------------------------------------------------------ static background

/** Paints crowd, platform, mat and logo into an offscreen canvas at device resolution. */
export function renderRingBackground(L: RingLayout, dpr: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(L.w * dpr));
  canvas.height = Math.max(1, Math.round(L.h * dpr));
  const g = canvas.getContext('2d')!;
  g.scale(dpr, dpr);
  const { w, h, platform: P, ropes: R } = L;
  const cx = (R.x0 + R.x1) / 2;
  const cy = (R.y0 + R.y1) / 2;

  // Arena floor + a warm glow from the overhead lights
  g.fillStyle = ARENA_COLOR;
  g.fillRect(0, 0, w, h);
  const glow = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.75);
  glow.addColorStop(0, 'rgba(255, 220, 150, 0.35)');
  glow.addColorStop(1, 'rgba(255, 220, 150, 0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);

  drawCrowd(g, L);

  // Platform: drop shadow, red apron band, black outline
  g.fillStyle = 'rgba(0, 0, 0, 0.45)';
  g.fillRect(P.x0 + 6, P.y0 + 8, P.x1 - P.x0, P.y1 - P.y0);
  g.fillStyle = APRON_COLOR;
  g.fillRect(P.x0, P.y0, P.x1 - P.x0, P.y1 - P.y0);
  g.lineWidth = 4;
  g.strokeStyle = '#111';
  g.strokeRect(P.x0, P.y0, P.x1 - P.x0, P.y1 - P.y0);

  // Stitched trim along the apron
  const apron = R.x0 - P.x0;
  g.save();
  g.setLineDash([6, 5]);
  g.lineWidth = 1.5;
  g.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  const inset = Math.max(4, apron * 0.16);
  g.strokeRect(P.x0 + inset, P.y0 + inset, P.x1 - P.x0 - inset * 2, P.y1 - P.y0 - inset * 2);
  g.restore();

  // Canvas mat, extended under the ropes
  const under = L.ropeGap * 2.5;
  const mx0 = R.x0 - under;
  const my0 = R.y0 - under;
  const mw = R.x1 - R.x0 + under * 2;
  const mh = R.y1 - R.y0 + under * 2;
  g.fillStyle = MAT_COLOR;
  g.fillRect(mx0, my0, mw, mh);

  // Comic halftone texture on the mat
  g.save();
  g.beginPath();
  g.rect(mx0, my0, mw, mh);
  g.clip();
  g.fillStyle = 'rgba(120, 90, 40, 0.07)';
  const step = 12;
  for (let y = my0; y < my0 + mh; y += step) {
    const shift = (Math.round((y - my0) / step) % 2) * (step / 2);
    for (let x = mx0 + shift; x < mx0 + mw; x += step) {
      g.beginPath();
      g.arc(x, y, 2.2, 0, TAU);
      g.fill();
    }
  }
  g.restore();

  drawLogo(g, cx, cy, Math.min(R.x1 - R.x0, R.y1 - R.y0));

  // Soft shadow of the ropes on the mat, then a vignette toward the corners
  g.strokeStyle = 'rgba(0, 0, 0, 0.12)';
  g.lineWidth = L.ropeWidth * 2;
  g.strokeRect(R.x0 + 4, R.y0 + 6, R.x1 - R.x0, R.y1 - R.y0);
  const vignette = g.createRadialGradient(cx, cy, Math.min(mw, mh) * 0.3, cx, cy, Math.hypot(mw, mh) * 0.6);
  vignette.addColorStop(0, 'rgba(60, 40, 10, 0)');
  vignette.addColorStop(1, 'rgba(60, 40, 10, 0.22)');
  g.fillStyle = vignette;
  g.fillRect(mx0, my0, mw, mh);
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(17, 17, 17, 0.5)';
  g.strokeRect(mx0, my0, mw, mh);

  // Apron lettering, when there's room for it
  if (apron >= 22) {
    g.font = `${Math.round(apron * 0.62)}px ${COMIC_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff';
    g.lineWidth = 3;
    g.strokeStyle = '#111';
    const label = '★ MUG SHOT ★';
    const midTop = (P.y0 + my0) / 2;
    const midBottom = (P.y1 + my0 + mh) / 2;
    for (const y of [midTop, midBottom]) {
      g.strokeText(label, cx, y + 1);
      g.fillText(label, cx, y + 1);
    }
  }

  return canvas;
}

function drawCrowd(g: CanvasRenderingContext2D, L: RingLayout): void {
  const { w, h, platform: P } = L;
  const margin = P.x0;
  const hr = clamp(margin * 0.17, 3.5, 9);
  const spacing = hr * 2.7;
  for (let y = hr; y < h + hr; y += spacing) {
    for (let x = hr; x < w + hr; x += spacing) {
      const px = x + rand(-hr * 0.5, hr * 0.5);
      const py = y + rand(-hr * 0.4, hr * 0.4);
      const inside = px > P.x0 - hr && px < P.x1 + hr && py > P.y0 - hr && py < P.y1 + hr;
      if (inside) continue;
      g.fillStyle = pick(CROWD_BODIES);
      g.beginPath();
      g.ellipse(px, py + hr * 1.1, hr * 1.5, hr * 0.9, 0, 0, TAU);
      g.fill();
      g.fillStyle = pick(CROWD_SKIN);
      g.beginPath();
      g.arc(px, py, hr, 0, TAU);
      g.fill();
    }
  }
  // Dim the crowd so the lit ring pops
  g.fillStyle = 'rgba(20, 14, 40, 0.45)';
  g.fillRect(0, 0, w, h);
}

function drawLogo(g: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
  const r = clamp(size * 0.26, 50, 190);
  g.save();
  g.translate(cx, cy);
  g.rotate(-0.08);
  g.globalAlpha = 0.18;
  g.fillStyle = APRON_COLOR;
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  g.globalAlpha = 0.35;
  g.lineWidth = Math.max(3, r * 0.05);
  g.strokeStyle = APRON_COLOR;
  g.beginPath();
  g.arc(0, 0, r * 0.86, 0, TAU);
  g.stroke();
  g.font = `${Math.round(r * 0.5)}px ${COMIC_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = APRON_COLOR;
  g.fillText('MUG', 0, -r * 0.2);
  g.fillText('SHOT!', 0, r * 0.3);
  g.restore();
}

// ---------------------------------------------------------------------- ropes

interface Push {
  side: Side;
  pos: number; // px along the side
  amp: number;
  age: number;
}

const ROPE_SEGMENTS = 32;
const PUSH_LIFE = 1.1;

/** Three ropes per side that bulge outward and wobble when something hits them. */
export class Ropes {
  private pushes: Push[] = [];

  push(side: Side, pos: number, strength: number): void {
    this.pushes.push({ side, pos, amp: clamp(strength, 3, 18), age: 0 });
    if (this.pushes.length > 24) this.pushes.shift();
  }

  update(dt: number): void {
    let n = 0;
    for (const p of this.pushes) {
      p.age += dt;
      if (p.age < PUSH_LIFE) this.pushes[n++] = p;
    }
    this.pushes.length = n;
  }

  draw(ctx: CanvasRenderingContext2D, L: RingLayout): void {
    // Outer rope first so the inner ones sit on top.
    for (let k = ROPE_COLORS.length - 1; k >= 0; k--) {
      for (let side = 0 as Side; side < 4; side = (side + 1) as Side) this.drawRope(ctx, L, side, k);
    }
    this.drawPosts(ctx, L);
  }

  private displacement(side: Side, pos: number, length: number): number {
    let d = 0;
    for (const p of this.pushes) {
      if (p.side !== side) continue;
      const sigma = 70;
      const spread = Math.exp(-(((pos - p.pos) / sigma) ** 2));
      const wobble = Math.cos(p.age * 24) * Math.exp(-p.age * 4.5);
      d += p.amp * spread * wobble;
    }
    // Pinned at the corner posts
    return d * Math.sin((Math.PI * clamp(pos, 0, length)) / length);
  }

  private drawRope(ctx: CanvasRenderingContext2D, L: RingLayout, side: Side, k: number): void {
    const R = L.ropes;
    const out = k * L.ropeGap; // each rope sits a little further out
    const horizontal = side === 0 || side === 2;
    const length = horizontal ? R.x1 - R.x0 : R.y1 - R.y0;
    const sign = side === 0 || side === 3 ? -1 : 1; // outward direction
    const damp = 1 - k * 0.18;

    ctx.beginPath();
    for (let i = 0; i <= ROPE_SEGMENTS; i++) {
      const pos = (i / ROPE_SEGMENTS) * length;
      const bulge = (out + this.displacement(side, pos, length) * damp) * sign;
      const x = horizontal ? R.x0 + pos : (side === 1 ? R.x1 : R.x0) + bulge;
      const y = horizontal ? (side === 0 ? R.y0 : R.y1) + bulge : R.y0 + pos;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = L.ropeWidth + 3;
    ctx.strokeStyle = '#111';
    ctx.stroke();
    ctx.lineWidth = L.ropeWidth;
    ctx.strokeStyle = ROPE_COLORS[k];
    ctx.stroke();
  }

  private drawPosts(ctx: CanvasRenderingContext2D, L: RingLayout): void {
    const R = L.ropes;
    const o = L.ropeGap; // centre of the rope bundle
    const corners: [number, number][] = [
      [R.x0 - o, R.y0 - o],
      [R.x1 + o, R.y0 - o],
      [R.x1 + o, R.y1 + o],
      [R.x0 - o, R.y1 + o],
    ];
    const cx = (R.x0 + R.x1) / 2;
    const cy = (R.y0 + R.y1) / 2;
    corners.forEach(([x, y], i) => {
      // Steel post
      ctx.beginPath();
      ctx.arc(x, y, L.postR, 0, TAU);
      ctx.fillStyle = '#cfd8dc';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#111';
      ctx.stroke();
      // Turnbuckle pad, angled toward the centre of the ring
      const s = L.postR * 1.25;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(cy - y, cx - x));
      ctx.beginPath();
      ctx.roundRect(-s * 0.2, -s * 0.55, s * 1.1, s * 1.1, s * 0.3);
      ctx.fillStyle = PAD_COLORS[i];
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    });
  }
}

// ------------------------------------------------------------ camera flashes

interface Flash {
  x: number;
  y: number;
  size: number;
  age: number;
  life: number;
}

/** Photographers in the crowd: a few random flashes, plus a burst on every punch. */
export class CrowdFlashes {
  private flashes: Flash[] = [];

  burst(L: RingLayout, count: number): void {
    for (let i = 0; i < count; i++) this.spawn(L);
  }

  update(dt: number, L: RingLayout): void {
    if (Math.random() < dt * 1.8) this.spawn(L);
    let n = 0;
    for (const f of this.flashes) {
      f.age += dt;
      if (f.age < f.life) this.flashes[n++] = f;
    }
    this.flashes.length = n;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const f of this.flashes) {
      const a = 1 - f.age / f.life;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.globalAlpha = a;
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, f.size);
      glow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, f.size, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-f.size * 1.3, 0);
      ctx.lineTo(f.size * 1.3, 0);
      ctx.moveTo(0, -f.size * 1.3);
      ctx.lineTo(0, f.size * 1.3);
      ctx.stroke();
      ctx.restore();
    }
  }

  private spawn(L: RingLayout): void {
    const { w, h, platform: P } = L;
    const band = P.x0;
    if (band < 8) return;
    let x: number;
    let y: number;
    switch (Math.floor(Math.random() * 4)) {
      case 0:
        x = rand(0, w);
        y = rand(0, band);
        break;
      case 1:
        x = rand(w - band, w);
        y = rand(0, h);
        break;
      case 2:
        x = rand(0, w);
        y = rand(h - band, h);
        break;
      default:
        x = rand(0, band);
        y = rand(0, h);
    }
    this.flashes.push({ x, y, size: rand(6, 14), age: 0, life: rand(0.12, 0.22) });
  }
}
