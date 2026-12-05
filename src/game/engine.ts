// The game itself: a plain class that owns the canvas and runs the requestAnimationFrame loop.
// Everything that changes every frame lives here, outside React. React only hears about
// score / timer / combo changes through `onHud`, and the final result through `onEnd`.

import type { PunchAudio } from './audio';
import { COMIC_FONT, GLOVE_CURSOR, GLOVE_PUNCH_CURSOR } from './assets';
import {
  ARENA_COLOR,
  computeRingLayout,
  CrowdFlashes,
  renderRingBackground,
  Ropes,
  type RingLayout,
  type Side,
} from './ring';

export const ROUND_SECONDS = 60;

const MIN_TARGETS = 3;
const MAX_TARGETS = 8;
const SECONDS_PER_EXTRA_TARGET = 8; // 3 targets at 0s ... 8 targets from 40s
// Faces are tossed up from below the ring and fall back down under gravity.
const APEX_TIME: [number, number] = [0.8, 1.0]; // seconds from toss to the top of the arc, at the start
const GOLDEN_APEX_TIME: [number, number] = [0.5, 0.62]; // golden faces are flicked up faster
const MAX_SPEED_BOOST = 0.8; // the whole toss plays up to 1.8x faster by the end of the round
const KNOCKBACK_GRAVITY = 1400; // px/s² pulling punched faces down as they fly off
const TOSS_STAGGER = 0.35; // seconds between the opening tosses
const COMBO_WINDOW = 1; // seconds between hits to keep a combo going
const MAX_MULTIPLIER = 5;
const HIT_POINTS = 10;
const GOLDEN_POINTS = 50;
const HIT_DURATION = 0.55; // how long a punched face flies before vanishing
const HIT_STOP = 0.07; // tiny freeze on impact before knockback
const END_DELAY = 1.6; // "TIME!" banner before the end screen
const TAU = Math.PI * 2;

const BURST_WORDS = ['POW!', 'BAM!', 'OOF!', 'WHAM!', 'BONK!'];
const BURST_COLORS = ['#ffe600', '#ffffff', '#7ee8ff'];
const STAR_COLORS = ['#ffe600', '#ff3b3b', '#2d7dff', '#ffffff', '#ff7ae0'];
const FONT = COMIC_FONT;
const HUD_CLEARANCE = 90; // keep fresh faces from popping in under the score / timer

export interface HudState {
  score: number;
  timeLeft: number;
  multiplier: number;
  chain: number;
}

/** A face ready for the engine: its image is already loaded. */
export interface FaceInput {
  id: string;
  name: string;
  img: HTMLImageElement;
}

export interface FaceScore {
  id: string;
  name: string;
  hits: number;
  goldenHits: number;
  points: number;
}

export interface RoundStats {
  faces: FaceScore[];
  score: number;
  punches: number;
  hits: number;
  accuracy: number;
  bestChain: number;
  bestMultiplier: number;
  goldenHits: number;
}

export interface EngineEvents {
  onHud(hud: HudState): void;
  onEnd(stats: RoundStats): void;
}

type TargetState = 'alive' | 'hit' | 'gone';

interface Target {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  face: number; // index into the engine's faces
  golden: boolean;
  state: TargetState;
  timer: number;
  age: number;
  gravity: number; // px/s², chosen per toss so the arc peaks inside the ring
  rot: number;
  spin: number;
  squash: number;
  squashV: number;
  squashAngle: number;
  flash: number;
  shake: number;
  alpha: number;
  scale: number;
}

interface Burst {
  x: number;
  y: number;
  text: string;
  color: string;
  rot: number;
  spikes: number[];
  age: number;
  life: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  size: number;
  color: string;
  age: number;
  life: number;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  age: number;
  life: number;
}

interface Banner {
  text: string;
  color: string;
  age: number;
  life: number;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/** Removes expired effects in place (no per-frame array allocation). */
function prune<T extends { age: number; life: number }>(items: T[]): void {
  let n = 0;
  for (const item of items) if (item.age < item.life) items[n++] = item;
  items.length = n;
}

/** Square, cover-cropped copy of the photo so each frame only needs a cheap drawImage. */
function makeFaceSprite(img: HTMLImageElement, size: number, golden: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const iw = img.naturalWidth || size;
  const ih = img.naturalHeight || size;
  const side = Math.min(iw, ih);
  // Golden faces: desaturate first (where canvas filters are supported) so the gold tint reads cleanly.
  if (golden) g.filter = 'grayscale(1) brightness(1.25) contrast(1.1)';
  // Bias the crop upward: in portrait photos the face usually sits in the top half.
  g.drawImage(img, (iw - side) / 2, (ih - side) * 0.35, side, side, 0, 0, size, size);
  g.filter = 'none';
  if (golden) {
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = '#ffc21a';
    g.fillRect(0, 0, size, size);
    g.globalCompositeOperation = 'screen';
    g.fillStyle = 'rgba(120, 70, 0, 0.35)';
    g.fillRect(0, 0, size, size);
    g.globalCompositeOperation = 'source-over';
  }
  return canvas;
}

function starPath(ctx: CanvasRenderingContext2D, points: number, outer: number, inner: number): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TAU - Math.PI / 2;
    const r = i % 2 === 0 ? outer : inner;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
}

export class PunchEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly audio: PunchAudio;
  private readonly events: EngineEvents;
  private readonly sprites: { normal: HTMLCanvasElement; gold: HTMLCanvasElement }[];
  private readonly faceScores: FaceScore[];

  private w = 1;
  private h = 1;
  private dpr = 1;
  private sizeScale = 1;
  private layout: RingLayout = computeRingLayout(1, 1);
  private ringBg: HTMLCanvasElement | null = null;
  private readonly ropes = new Ropes();
  private readonly flashes = new CrowdFlashes();

  private targets: Target[] = [];
  private bursts: Burst[] = [];
  private particles: Particle[] = [];
  private floaters: Floater[] = [];
  private banner: Banner | null = null;

  private raf = 0;
  private lastTs = 0;
  private cursorTimer = 0;
  private paused = false;
  private ended = false;
  private endFired = false;
  private endTimer = 0;
  private elapsed = 0;
  private screenShake = 0;
  private nextGoldenAt = rand(6, 10);

  private score = 0;
  private punches = 0;
  private hits = 0;
  private goldenHits = 0;
  private chain = 0;
  private bestChain = 0;
  private lastHitAt = -Infinity;
  private lastHud: HudState | null = null;

  constructor(canvas: HTMLCanvasElement, faces: FaceInput[], audio: PunchAudio, events: EngineEvents) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not supported');
    if (faces.length === 0) throw new Error('PunchEngine needs at least one face');
    this.canvas = canvas;
    this.ctx = ctx;
    this.audio = audio;
    this.events = events;
    this.sprites = faces.map((f) => ({
      normal: makeFaceSprite(f.img, 384, false),
      gold: makeFaceSprite(f.img, 192, true),
    }));
    this.faceScores = faces.map((f) => ({ id: f.id, name: f.name, hits: 0, goldenHits: 0, points: 0 }));
    canvas.style.cursor = GLOVE_CURSOR;
    this.resize();
  }

  // ---------------------------------------------------------------- lifecycle

  start(): void {
    window.addEventListener('resize', this.resize);
    // Opening tosses are staggered: each face waits in the wings, then gets thrown up.
    for (let i = 0; i < MIN_TARGETS; i++) {
      const t = this.spawn(false);
      t.state = 'gone';
      t.timer = 0.25 + i * TOSS_STAGGER;
      this.targets.push(t);
    }
    this.banner = { text: 'FIGHT!', color: '#ffe600', age: 0, life: 1.1 };
    this.emitHud();
    this.lastTs = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.cursorTimer);
    window.removeEventListener('resize', this.resize);
    this.canvas.style.cursor = '';
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.lastTs = performance.now();
  }

  /** Matches the canvas backing store to its CSS size times devicePixelRatio. */
  resize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    // Faces are 60–120px across on phones, a bit bigger on large screens.
    this.sizeScale = clamp(Math.min(w, h) / 600, 1, 1.6);
    this.layout = computeRingLayout(w, h);
    this.ringBg = renderRingBackground(this.layout, dpr);
    const R = this.layout.ropes;
    for (const t of this.targets) {
      if (t.state !== 'alive') continue;
      t.x = clamp(t.x, R.x0 + t.r, Math.max(R.x0 + t.r, R.x1 - t.r));
      t.y = clamp(t.y, R.y0 + t.r, Math.max(R.y0 + t.r, R.y1 - t.r));
    }
    this.draw();
  };

  private loop = (ts: number): void => {
    this.raf = requestAnimationFrame(this.loop);
    // Clamp dt so a stalled frame (or a background tab) never teleports anything.
    const dt = clamp((ts - this.lastTs) / 1000, 0, 0.05);
    this.lastTs = ts;
    if (!this.paused) this.update(dt);
    this.draw();
  };

  // ------------------------------------------------------------------- input

  pointerDown(clientX: number, clientY: number, pointerType: string): void {
    if (this.paused || this.ended) return;
    const rect = this.canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    this.punches++;
    this.flashCursor();

    // Reverse draw order: the face drawn on top is the one that gets hit.
    const slop = pointerType === 'touch' ? 12 : 4;
    const order = this.drawOrder();
    for (let i = order.length - 1; i >= 0; i--) {
      const t = order[i];
      if (t.state !== 'alive') continue;
      if (Math.hypot(px - t.x, py - t.y) <= t.r + slop) {
        this.punch(t, px, py);
        return;
      }
    }
    this.miss(px, py);
  }

  private punch(t: Target, px: number, py: number): void {
    this.chain = this.chain > 0 && this.elapsed - this.lastHitAt <= COMBO_WINDOW ? this.chain + 1 : 1;
    this.lastHitAt = this.elapsed;
    this.bestChain = Math.max(this.bestChain, this.chain);
    const multiplier = Math.min(MAX_MULTIPLIER, this.chain);
    const points = (t.golden ? GOLDEN_POINTS : HIT_POINTS) * multiplier;
    this.score += points;
    this.hits++;
    if (t.golden) this.goldenHits++;
    const tally = this.faceScores[t.face];
    tally.hits++;
    tally.points += points;
    if (t.golden) tally.goldenHits++;

    // Knock the face away from the glove: along the vector click -> centre.
    let dx = t.x - px;
    let dy = t.y - py;
    const len = Math.hypot(dx, dy);
    if (len < 1) {
      const a = rand(0, TAU);
      dx = Math.cos(a);
      dy = Math.sin(a);
    } else {
      dx /= len;
      dy /= len;
    }
    const force = t.golden ? 1100 : 850;
    t.state = 'hit';
    t.timer = 0;
    t.vx = dx * force;
    t.vy = dy * force;
    t.spin = (Math.random() < 0.5 ? -1 : 1) * rand(6, 10);
    t.squashAngle = Math.atan2(dy, dx);
    t.squash = 0.42;
    t.squashV = 0;
    t.flash = 1;
    t.shake = 1;

    this.screenShake = Math.min(22, (t.golden ? 16 : 8) + multiplier * 1.5);
    this.flashes.burst(this.layout, 2 + multiplier + (t.golden ? 6 : 0));
    this.bursts.push({
      x: px,
      y: py,
      text: t.golden ? 'KA-CHING!' : pick(BURST_WORDS),
      color: t.golden ? '#ffd400' : pick(BURST_COLORS),
      rot: rand(-0.3, 0.3),
      spikes: Array.from({ length: 14 }, () => rand(0.78, 1.15)),
      age: 0,
      life: 0.65,
    });
    const count = t.golden ? 12 : 7;
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const speed = rand(200, 520);
      this.particles.push({
        x: px,
        y: py,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 150,
        rot: rand(0, TAU),
        spin: rand(-8, 8),
        size: rand(7, 13),
        color: t.golden ? '#ffd400' : pick(STAR_COLORS),
        age: 0,
        life: rand(0.5, 0.85),
      });
    }
    this.floaters.push({
      x: t.x,
      y: t.y - t.r * 0.6,
      text: `+${points}`,
      color: t.golden ? '#ffd400' : '#ffffff',
      size: multiplier > 1 || t.golden ? 42 : 34,
      age: 0,
      life: 0.9,
    });
    this.audio.punch(multiplier, t.golden);
    this.emitHud();
  }

  private miss(px: number, py: number): void {
    this.chain = 0;
    this.floaters.push({ x: px, y: py, text: 'WHIFF', color: '#e6e6e6', size: 24, age: 0, life: 0.6 });
    this.audio.whiff();
    this.emitHud();
  }

  private flashCursor(): void {
    this.canvas.style.cursor = GLOVE_PUNCH_CURSOR;
    window.clearTimeout(this.cursorTimer);
    this.cursorTimer = window.setTimeout(() => {
      this.canvas.style.cursor = GLOVE_CURSOR;
    }, 110);
  }

  // ------------------------------------------------------------------ update

  private update(dt: number): void {
    this.updateEffects(dt);

    if (this.ended) {
      this.updateTargets(dt, 1);
      this.endTimer -= dt;
      if (this.endTimer <= 0 && !this.endFired) {
        this.endFired = true;
        this.events.onEnd(this.getStats());
      }
      return;
    }

    this.elapsed += dt;
    if (this.elapsed >= ROUND_SECONDS) {
      this.elapsed = ROUND_SECONDS;
      this.ended = true;
      this.endTimer = END_DELAY;
      this.chain = 0;
      this.banner = { text: 'TIME!', color: '#ff3b3b', age: 0, life: END_DELAY };
      this.audio.bell();
      this.emitHud();
      return;
    }

    const speedMul = 1 + (this.elapsed / ROUND_SECONDS) * MAX_SPEED_BOOST;

    // Add faces over time, one per frame at most so they trickle in.
    const desired = Math.min(MAX_TARGETS, MIN_TARGETS + Math.floor(this.elapsed / SECONDS_PER_EXTRA_TARGET));
    let regular = 0;
    for (const t of this.targets) if (!t.golden) regular++;
    if (regular < desired) this.targets.push(this.spawn(false));

    if (this.elapsed >= this.nextGoldenAt) {
      if (!this.targets.some((t) => t.golden)) this.targets.push(this.spawn(true));
      this.nextGoldenAt = this.elapsed + rand(7, 12);
    }

    this.updateTargets(dt, speedMul);

    if (this.chain > 0 && this.elapsed - this.lastHitAt > COMBO_WINDOW) this.chain = 0;
    this.emitHud();
  }

  private updateTargets(dt: number, speedMul: number): void {
    const R = this.layout.ropes;
    for (const t of this.targets) {
      t.age += dt;
      // Damped spring drives squash & stretch back to round.
      t.squashV += (-260 * t.squash - 12 * t.squashV) * dt;
      t.squash += t.squashV * dt;
      t.flash = Math.max(0, t.flash - dt * 4);
      t.shake = Math.max(0, t.shake - dt * 3);

      switch (t.state) {
        case 'alive': {
          // Projectile motion. speedMul plays the whole arc faster without changing its shape.
          const k = dt * speedMul;
          t.vy += t.gravity * k;
          t.x += t.vx * k;
          t.y += t.vy * k;
          t.rot += t.spin * k;
          // Side and top ropes still bounce (and wobble); the bottom is open so faces drop back out.
          const hitLeft = t.x - t.r < R.x0 && t.vx < 0;
          if (hitLeft || (t.x + t.r > R.x1 && t.vx > 0)) {
            this.ropes.push((hitLeft ? 3 : 1) as Side, t.y - R.y0, Math.abs(t.vx) * speedMul * 0.035);
            t.vx = -t.vx * 0.8;
            this.bounceSquish(t, 0);
          }
          if (t.y - t.r < R.y0 && t.vy < 0) {
            this.ropes.push(0, t.x - R.x0, Math.abs(t.vy) * speedMul * 0.035);
            t.vy = -t.vy * 0.5;
            this.bounceSquish(t, Math.PI / 2);
          }
          // Fell out of the bottom unpunched: it gets tossed up again shortly.
          if (t.vy > 0 && t.y - t.r > this.h) {
            t.state = 'gone';
            t.timer = t.golden ? 0 : rand(0.15, 0.5);
          }
          break;
        }
        case 'hit': {
          t.timer += dt;
          if (t.timer > HIT_STOP) {
            const drag = Math.exp(-2.2 * dt);
            t.vx *= drag;
            t.vy = t.vy * drag + KNOCKBACK_GRAVITY * dt;
            t.x += t.vx * dt;
            t.y += t.vy * dt;
            t.rot += t.spin * dt;
          }
          const fadeStart = HIT_DURATION * 0.45;
          t.alpha = t.timer < fadeStart ? 1 : clamp(1 - (t.timer - fadeStart) / (HIT_DURATION - fadeStart), 0, 1);
          if (t.timer >= HIT_DURATION) {
            t.state = 'gone';
            t.timer = t.golden ? 0 : rand(0.35, 0.8); // respawn delay
          }
          break;
        }
        case 'gone':
          t.timer -= dt;
          break;
      }
    }

    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      if (t.state !== 'gone' || t.timer > 0) continue;
      if (t.golden || this.ended) this.targets.splice(i, 1);
      else this.targets[i] = this.spawn(false); // toss it up again from below
    }
  }

  private bounceSquish(t: Target, angle: number): void {
    if (Math.abs(t.squash) > 0.1) return;
    t.squashAngle = angle;
    t.squash = 0.14;
    t.squashV = 0;
  }

  private updateEffects(dt: number): void {
    this.screenShake = Math.max(0, this.screenShake - dt * 60);
    this.ropes.update(dt);
    this.flashes.update(dt, this.layout);

    for (const b of this.bursts) b.age += dt;
    prune(this.bursts);

    for (const p of this.particles) {
      p.age += dt;
      p.vy += 1100 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
    prune(this.particles);

    for (const f of this.floaters) {
      f.age += dt;
      f.y -= 80 * dt;
    }
    prune(this.floaters);

    if (this.banner) {
      this.banner.age += dt;
      if (this.banner.age >= this.banner.life) this.banner = null;
    }
  }

  /** Plans a toss from below the ring: where it starts, how high it peaks, where it falls back out. */
  private spawn(golden: boolean): Target {
    const { h } = this;
    const R = this.layout.ropes;
    const r = golden ? 22 * this.sizeScale : rand(30, 60) * this.sizeScale;
    const x = rand(R.x0 + r, R.x1 - r);
    const y = h + r; // just below the screen, under the bottom ropes

    // Peak somewhere in the upper part of the ring, clear of the HUD (golden ones fly higher).
    const top = Math.max(R.y0, HUD_CLEARANCE) + r;
    const apexY = rand(top, Math.max(top, R.y0 + (R.y1 - R.y0) * (golden ? 0.3 : 0.5)));
    const rise = y - apexY;

    // From the rise and the time to reach the peak: gravity g = 2h/t², launch speed v = g·t.
    const apexTime = golden ? rand(...GOLDEN_APEX_TIME) : rand(...APEX_TIME);
    const gravity = (2 * rise) / (apexTime * apexTime);
    const vy = -gravity * apexTime;

    // Drift sideways so it falls back out somewhere else across the ring.
    const fallTime = Math.sqrt((2 * (h + r * 2 - apexY)) / gravity);
    const vx = (rand(R.x0 + r, R.x1 - r) - x) / (apexTime + fallTime);
    return {
      x,
      y,
      vx,
      vy,
      r,
      gravity,
      face: golden ? Math.floor(Math.random() * this.sprites.length) : this.pickFace(),
      golden,
      state: 'alive',
      timer: 0,
      age: 0,
      rot: rand(-0.3, 0.3),
      spin: rand(-1.5, 1.5),
      squash: 0,
      squashV: 0,
      squashAngle: 0,
      flash: 0,
      shake: 0,
      alpha: 1,
      scale: 1,
    };
  }

  /** The face with the fewest copies on screen (ties broken randomly), so every face shows up. */
  private pickFace(): number {
    const counts = this.sprites.map(() => 0);
    for (const t of this.targets) if (!t.golden && t.state !== 'gone') counts[t.face]++;
    const min = Math.min(...counts);
    const candidates: number[] = [];
    counts.forEach((c, i) => c === min && candidates.push(i));
    return pick(candidates);
  }

  /** Regular faces first, golden on top. */
  private drawOrder(): Target[] {
    const regular = this.targets.filter((t) => !t.golden);
    const golden = this.targets.filter((t) => t.golden);
    return regular.concat(golden);
  }

  private emitHud(): void {
    const hud: HudState = {
      score: this.score,
      timeLeft: Math.max(0, Math.ceil(ROUND_SECONDS - this.elapsed - 1e-6)),
      multiplier: clamp(this.chain, 1, MAX_MULTIPLIER),
      chain: this.chain,
    };
    const prev = this.lastHud;
    if (prev && prev.score === hud.score && prev.timeLeft === hud.timeLeft && prev.chain === hud.chain) return;
    this.lastHud = hud;
    this.events.onHud(hud);
  }

  private getStats(): RoundStats {
    return {
      faces: this.faceScores.map((f) => ({ ...f })),
      score: this.score,
      punches: this.punches,
      hits: this.hits,
      accuracy: this.punches ? Math.round((this.hits / this.punches) * 100) : 0,
      bestChain: this.bestChain,
      bestMultiplier: Math.min(MAX_MULTIPLIER, Math.max(1, this.bestChain)),
      goldenHits: this.goldenHits,
    };
  }

  // -------------------------------------------------------------------- draw

  private draw(): void {
    const { ctx, w, h, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Solid arena colour under everything, so screen shake never reveals a blank edge.
    ctx.fillStyle = ARENA_COLOR;
    ctx.fillRect(0, 0, w, h);
    if (this.screenShake > 0) {
      const s = this.screenShake;
      ctx.translate(rand(-s, s), rand(-s, s) * 0.7);
    }

    if (this.ringBg) ctx.drawImage(this.ringBg, 0, 0, w, h);
    this.flashes.draw(ctx);
    this.ropes.draw(ctx, this.layout);

    for (const t of this.drawOrder()) if (t.state !== 'gone') this.drawTarget(t);
    for (const p of this.particles) this.drawParticle(p);
    for (const f of this.floaters) this.drawFloater(f);
    for (const b of this.bursts) this.drawBurst(b);
    if (this.banner) this.drawBanner(this.banner);
  }

  private drawTarget(t: Target): void {
    const { ctx } = this;
    const scale = t.scale;
    if (scale <= 0.01 || t.alpha <= 0) return;
    const r = t.r;

    ctx.save();
    ctx.globalAlpha = t.alpha;
    const jitter = t.shake * 8;
    ctx.translate(t.x + rand(-jitter, jitter), t.y + rand(-jitter, jitter));
    if (t.squash !== 0) {
      // Squash along the hit direction, stretch across it.
      ctx.rotate(t.squashAngle);
      ctx.scale(1 - t.squash, 1 + t.squash * 0.75);
      ctx.rotate(-t.squashAngle);
    }
    ctx.rotate(t.rot);
    ctx.scale(scale, scale);

    // Drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.arc(r * 0.08, r * 0.14, r, 0, TAU);
    ctx.fill();

    // Photo clipped to the circle, red flash and a glossy highlight on top
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.clip();
    const sprite = this.sprites[t.face];
    ctx.drawImage(t.golden ? sprite.gold : sprite.normal, -r, -r, r * 2, r * 2);
    if (t.flash > 0) {
      ctx.fillStyle = `rgba(255, 30, 30, ${t.flash * 0.7})`;
      ctx.fillRect(-r, -r, r * 2, r * 2);
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.3, -r * 0.5, r * 0.45, r * 0.2, -0.5, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Thick cartoon outline
    const lw = Math.max(4, r * 0.13);
    ctx.lineWidth = lw;
    ctx.strokeStyle = '#111';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
    // Faint light rim so the black outline still reads on the dark mat
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(0, 0, r + lw / 2 + 1, 0, TAU);
    ctx.stroke();

    if (t.golden) {
      ctx.lineWidth = lw * 0.6;
      ctx.strokeStyle = '#ffd400';
      ctx.beginPath();
      ctx.arc(0, 0, r - lw * 0.15, 0, TAU);
      ctx.stroke();
      // Orbiting sparkles
      for (let i = 0; i < 4; i++) {
        const a = t.age * 3 + (i * TAU) / 4;
        ctx.save();
        ctx.translate(Math.cos(a) * r * 1.4, Math.sin(a) * r * 1.4);
        ctx.rotate(t.age * 4);
        starPath(ctx, 4, 7, 2.5);
        ctx.fillStyle = '#fff6a8';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#111';
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawParticle(p: Particle): void {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    starPath(ctx, 5, p.size, p.size * 0.45);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#111';
    ctx.stroke();
    ctx.restore();
  }

  private drawFloater(f: Floater): void {
    const { ctx } = this;
    const p = f.age / f.life;
    const pop = f.age < 0.12 ? easeOutBack(f.age / 0.12) : 1;
    ctx.save();
    ctx.globalAlpha = clamp(1 - p * p, 0, 1);
    ctx.translate(f.x, f.y);
    ctx.scale(pop, pop);
    ctx.font = `${f.size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#111';
    ctx.strokeText(f.text, 0, 0);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, 0, 0);
    ctx.restore();
  }

  private drawBurst(b: Burst): void {
    const { ctx } = this;
    const p = b.age / b.life;
    const grow = b.age < 0.12 ? Math.max(0, easeOutBack(b.age / 0.12)) : 1;
    const long = b.text.length > 5;
    const R = long ? 74 : 60;

    ctx.save();
    ctx.globalAlpha = p > 0.7 ? clamp(1 - (p - 0.7) / 0.3, 0, 1) : 1;
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.scale(grow, grow);

    // Jagged comic "explosion" balloon
    const n = b.spikes.length;
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * TAU;
      const r = i % 2 === 0 ? R * b.spikes[i / 2] : R * 0.62;
      ctx.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.9);
    }
    ctx.closePath();
    ctx.fillStyle = b.color;
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#111';
    ctx.stroke();

    ctx.font = `${long ? 28 : 38}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeText(b.text, 0, 2);
    ctx.fillStyle = '#ff2d55';
    ctx.fillText(b.text, 0, 2);
    ctx.restore();
  }

  private drawBanner(b: Banner): void {
    const { ctx, w, h } = this;
    const p = b.age / b.life;
    const pop = b.age < 0.25 ? Math.max(0, easeOutBack(b.age / 0.25)) : 1;
    const size = clamp(Math.min(w, h) * 0.22, 64, 150);
    ctx.save();
    ctx.globalAlpha = p > 0.75 ? clamp(1 - (p - 0.75) / 0.25, 0, 1) : 1;
    const R = this.layout.ropes;
    ctx.translate((R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2);
    ctx.rotate(-0.08);
    ctx.scale(pop, pop);
    ctx.font = `${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#111';
    ctx.fillText(b.text, size * 0.06, size * 0.06);
    ctx.lineWidth = size * 0.1;
    ctx.strokeStyle = '#111';
    ctx.strokeText(b.text, 0, 0);
    ctx.fillStyle = b.color;
    ctx.fillText(b.text, 0, 0);
    ctx.restore();
  }
}
