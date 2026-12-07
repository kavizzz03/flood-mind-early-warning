'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { LandslideLevel } from '@/lib/warnings';
import WeatherAtmosphere from '@/components/WeatherAtmosphere';

interface RockParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle: number;
  vAngle: number;
  vertices: Array<{ a: number; m: number }>;
  shade: string;
  highlight: string;
  hitTreeCooldown: number;
}

interface DustPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  decay: number;
  color: string;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

function makeRockVertices(sides: number, seed: number): Array<{ a: number; m: number }> {
  const verts: Array<{ a: number; m: number }> = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const jitter = 0.78 + ((Math.sin(seed * 17.3 + i * 4.7) + 1) * 0.5) * 0.3;
    verts.push({ a, m: jitter });
  }
  return verts;
}

/**
 * Retina-crisp, physics-driven HTML5 Canvas landslide animation inspired by a steep rocky slope,
 * swaying hillside tree, continuous tumbling boulders, soil/dust impact puffs, and monsoon rain.
 */
function RealisticLandslideCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;

    // Slope height function y(x) descending from upper-left to lower-right
    const getSlopeY = (x: number, w: number, h: number): number => {
      const t = Math.max(0, Math.min(1, x / w));
      const base = h * (0.24 + t * 0.68);
      const undulation =
        Math.sin(t * Math.PI * 3.1) * (h * 0.025) +
        Math.sin(t * Math.PI * 6.5) * (h * 0.01);
      return Math.min(h * 0.9, base + undulation);
    };

    const getSlopeNormal = (x: number, w: number, h: number) => {
      const dx = 2;
      const y1 = getSlopeY(x - dx, w, h);
      const y2 = getSlopeY(x + dx, w, h);
      const slopeDx = dx * 2;
      const slopeDy = y2 - y1;
      const len = Math.hypot(slopeDx, slopeDy) || 1;
      // Outward (up-right) unit normal
      return { nx: slopeDy / len, ny: -slopeDx / len, tx: slopeDx / len, ty: slopeDy / len };
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(240, rect.width);
      height = Math.max(150, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    // Tree spring physics state (positioned partway down the slope)
    let treeTilt = 0;
    let treeVel = 0;

    // Seed rocks along the slope so action is immediate on frame 1
    const rockPalette = [
      { shade: '#64748B', highlight: '#94A3B8' },
      { shade: '#57534E', highlight: '#A8A29E' },
      { shade: '#78716C', highlight: '#D6D3D1' },
      { shade: '#6B5B4E', highlight: '#A68A6D' },
    ];

    const createRock = (seed: number, initialProgress?: number): RockParticle => {
      const isLarge = seed % 3 === 0;
      const r = isLarge
        ? Math.max(9, width * 0.036)
        : Math.max(5, width * (0.017 + (seed % 4) * 0.004));
      const x =
        initialProgress !== undefined
          ? width * initialProgress
          : -r + Math.random() * (width * 0.14);
      const y = getSlopeY(x, width, height) - r - (initialProgress !== undefined ? 4 : 10);
      const pal = rockPalette[seed % rockPalette.length];
      return {
        x,
        y,
        vx: 1.4 + (seed % 3) * 0.55,
        vy: initialProgress !== undefined ? 0.5 : -0.6,
        r,
        angle: seed * 0.9,
        vAngle: 0.06 + (seed % 4) * 0.025,
        vertices: makeRockVertices(isLarge ? 8 : 6, seed + 1),
        shade: pal.shade,
        highlight: pal.highlight,
        hitTreeCooldown: 0,
      };
    };

    const rocks: RockParticle[] = [
      createRock(0, 0.08),
      createRock(1, 0.22),
      createRock(2, 0.34),
      createRock(3, 0.52),
      createRock(4, 0.16),
      createRock(5, 0.66),
      createRock(6, 0.02),
    ];

    const dusts: DustPuff[] = [];
    const rain: RainDrop[] = Array.from({ length: 34 }, (_, i) => ({
      x: ((i * 37) % 100) * 0.01 * width,
      y: ((i * 53) % 100) * 0.01 * height,
      len: 10 + (i % 4) * 4,
      speed: 4.2 + (i % 3) * 1.4,
      alpha: 0.22 + (i % 4) * 0.09,
    }));

    const spawnDust = (x: number, y: number, intensity: number) => {
      const count = Math.min(6, Math.max(2, Math.round(intensity * 3)));
      for (let i = 0; i < count; i++) {
        dusts.push({
          x: x + (Math.random() - 0.5) * 8,
          y: y - Math.random() * 4,
          vx: (Math.random() - 0.25) * 1.6,
          vy: -0.6 - Math.random() * 1.4,
          r: 2.5 + Math.random() * 4.5,
          alpha: 0.55 + Math.random() * 0.25,
          decay: 0.018 + Math.random() * 0.014,
          color: i % 2 === 0 ? '#D6C7B2' : '#9C7A5B',
        });
      }
    };

    let cloudOffset = 0;
    let rockSeedCounter = 10;

    const drawFrame = (stepPhysics: boolean) => {
      const w = width;
      const h = height;

      // 1. Moody highland monsoon sky
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0F1B33');
      sky.addColorStop(0.52, '#1B3554');
      sky.addColorStop(1, '#2C4D66');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Subtle lavender atmospheric glow matching FloodMind
      const glow = ctx.createRadialGradient(w * 0.72, h * 0.22, 8, w * 0.72, h * 0.22, w * 0.45);
      glow.addColorStop(0, 'rgba(167, 139, 250, 0.22)');
      glow.addColorStop(1, 'rgba(167, 139, 250, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // 2. Drifting rain clouds
      if (stepPhysics) cloudOffset = (cloudOffset + 0.18) % (w + 140);
      const drawCloud = (cx: number, cy: number, scale: number, alpha: number) => {
        ctx.save();
        ctx.fillStyle = `rgba(203, 213, 225, ${alpha})`;
        ctx.beginPath();
        ctx.arc(cx, cy, 18 * scale, 0, Math.PI * 2);
        ctx.arc(cx + 18 * scale, cy - 5 * scale, 22 * scale, 0, Math.PI * 2);
        ctx.arc(cx + 40 * scale, cy, 16 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawCloud(((w * 0.55 + cloudOffset * 0.4) % (w + 100)) - 50, h * 0.17, 1.0, 0.24);
      drawCloud(((w * 0.18 + cloudOffset * 0.25) % (w + 100)) - 50, h * 0.12, 0.85, 0.2);

      // 3. Distant misty mountain ridges
      ctx.fillStyle = 'rgba(30, 58, 95, 0.65)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(w * 0.35, h * 0.42);
      ctx.lineTo(w * 0.62, h * 0.62);
      ctx.lineTo(w * 0.86, h * 0.36);
      ctx.lineTo(w, h * 0.52);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // 4. Monsoon rainfall (background layer)
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
      ctx.lineWidth = 1.1;
      ctx.lineCap = 'round';
      for (const drop of rain) {
        if (stepPhysics) {
          drop.x -= drop.speed * 0.34;
          drop.y += drop.speed;
          if (drop.y > h || drop.x < -10) {
            drop.x = Math.random() * (w + 50);
            drop.y = -12;
          }
        }
        ctx.globalAlpha = drop.alpha;
        ctx.beginPath();
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x - drop.len * 0.32, drop.y + drop.len);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // 5. Mountain road at foot of slope
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, h * 0.86, w, h * 0.14);
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.38)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(w * 0.52, h * 0.93);
      ctx.lineTo(w - 10, h * 0.93);
      ctx.stroke();
      ctx.setLineDash([]);

      // 6. Steep foreground hillside (layered topsoil + dark rocky bedrock cross-section)
      // Topsoil brown layer
      const soilGrad = ctx.createLinearGradient(0, h * 0.2, w * 0.75, h);
      soilGrad.addColorStop(0, '#9A6340');
      soilGrad.addColorStop(0.5, '#7C4A2D');
      soilGrad.addColorStop(1, '#5A341F');
      ctx.fillStyle = soilGrad;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) {
        ctx.lineTo(x, getSlopeY(x, w, h));
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Deeper dark slate bedrock stratum underneath
      const rockGrad = ctx.createLinearGradient(0, h * 0.4, w * 0.5, h);
      rockGrad.addColorStop(0, '#475569');
      rockGrad.addColorStop(1, '#1E293B');
      ctx.fillStyle = rockGrad;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w * 0.82; x += 8) {
        const sy = getSlopeY(x, w, h);
        const depth = h * 0.14 + Math.sin(x * 0.04) * 4;
        ctx.lineTo(x, Math.min(h, sy + depth));
      }
      ctx.lineTo(w * 0.82, h);
      ctx.closePath();
      ctx.fill();

      // Subtle wet ridge highlight & earth fissures along slope surface
      ctx.strokeStyle = 'rgba(217, 165, 118, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let x = 0; x <= w * 0.9; x += 6) {
        const sy = getSlopeY(x, w, h);
        if (x === 0) ctx.moveTo(x, sy);
        else ctx.lineTo(x, sy);
      }
      ctx.stroke();

      // 7. Expressive hillside tree rooted on the slope (sways with spring physics on boulder impact)
      const treeX = w * 0.47;
      const treeBaseY = getSlopeY(treeX, w, h) + 2;
      if (stepPhysics) {
        // Spring-damper returning tree toward upright/slight wind sway
        const restAngle = 0.08 + Math.sin(cloudOffset * 0.08) * 0.03;
        const accel = (restAngle - treeTilt) * 0.14 - treeVel * 0.22;
        treeVel += accel;
        treeTilt += treeVel;
      }

      ctx.save();
      ctx.translate(treeX, treeBaseY);
      ctx.rotate(treeTilt);
      // Trunk
      ctx.fillStyle = '#5C3A21';
      ctx.beginPath();
      ctx.moveTo(-4.5, 2);
      ctx.lineTo(-2.5, -28);
      ctx.lineTo(2.5, -28);
      ctx.lineTo(4.5, 2);
      ctx.closePath();
      ctx.fill();
      // Layered tropical foliage canopy
      ctx.fillStyle = '#15803D';
      ctx.beginPath();
      ctx.arc(-9, -30, 12, 0, Math.PI * 2);
      ctx.arc(9, -28, 11, 0, Math.PI * 2);
      ctx.arc(0, -39, 14, 0, Math.PI * 2);
      ctx.fill();
      // Sunlit top leaves
      ctx.fillStyle = '#4ADE80';
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.arc(-4, -41, 8, 0, Math.PI * 2);
      ctx.arc(6, -34, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();

      // 8. Update & draw tumbling boulders with real slope bounce & rotation
      const gravity = 0.21;
      for (let i = 0; i < rocks.length; i++) {
        const rk = rocks[i];
        if (stepPhysics) {
          rk.vy += gravity;
          rk.x += rk.vx;
          rk.y += rk.vy;
          rk.angle += rk.vAngle;
          if (rk.hitTreeCooldown > 0) rk.hitTreeCooldown--;

          const groundY = getSlopeY(rk.x, w, h);
          if (rk.y + rk.r >= groundY) {
            rk.y = groundY - rk.r;
            const n = getSlopeNormal(rk.x, w, h);
            const vn = rk.vx * n.nx + rk.vy * n.ny;
            if (vn < 0) {
              const restitution = 0.42;
              rk.vx -= (1 + restitution) * vn * n.nx;
              rk.vy -= (1 + restitution) * vn * n.ny;
              // Downslope acceleration along tangent
              rk.vx += n.tx * 0.28;
              rk.vy += n.ty * 0.14;
              rk.vAngle = Math.max(0.05, rk.vx / Math.max(6, rk.r));
              if (Math.abs(vn) > 1.2) {
                spawnDust(rk.x, groundY, Math.min(2, Math.abs(vn) * 0.45));
              }
            } else {
              rk.vx += n.tx * 0.14;
            }
          }

          // Check boulder passing/bumping the hillside tree
          if (rk.hitTreeCooldown === 0 && Math.abs(rk.x - treeX) < rk.r + 12 && rk.y > treeBaseY - 40) {
            treeVel += 0.11;
            rk.hitTreeCooldown = 30;
            spawnDust(treeX, treeBaseY - 6, 1.4);
          }

          // Respawn boulder at upper slope once it rolls off-screen
          if (rk.x - rk.r > w + 16 || rk.y - rk.r > h + 16) {
            rocks[i] = createRock(rockSeedCounter++);
          }
        }

        // Draw faceted 3D-shaded boulder
        ctx.save();
        ctx.translate(rk.x, rk.y);
        ctx.rotate(rk.angle);
        ctx.beginPath();
        rk.vertices.forEach((v, idx) => {
          const px = Math.cos(v.a) * rk.r * v.m;
          const py = Math.sin(v.a) * rk.r * v.m;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.fillStyle = rk.shade;
        ctx.fill();
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Top-left rock facet highlight
        ctx.beginPath();
        ctx.arc(-rk.r * 0.22, -rk.r * 0.22, rk.r * 0.36, 0, Math.PI * 2);
        ctx.fillStyle = rk.highlight;
        ctx.globalAlpha = 0.42;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.restore();
      }

      // 9. Dust & soil impact puffs
      for (let i = dusts.length - 1; i >= 0; i--) {
        const d = dusts[i];
        if (stepPhysics) {
          d.x += d.vx;
          d.y += d.vy;
          d.r += 0.18;
          d.alpha -= d.decay;
          if (d.alpha <= 0) {
            dusts.splice(i, 1);
            continue;
          }
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, d.alpha);
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 10. Crisp road-safety warning beacon on the lower-right shoulder
      const bx = w * 0.87;
      const by = h * 0.74;
      ctx.save();
      ctx.translate(bx, by);
      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = '#FEF3C7';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(14, 11);
      ctx.lineTo(-14, 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0B2340';
      ctx.fillRect(-1.5, -6, 3, 8.5);
      ctx.beginPath();
      ctx.arc(0, 6.2, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    if (reducedMotion) {
      drawFrame(false);
      return;
    }

    const tick = () => {
      drawFrame(true);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    window.addEventListener('resize', resize);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="w-full h-full block"
    />
  );
}

/**
 * Realistic, retina-crisp physics-driven landsliding transition shown before revealing the Landslides page.
 * Fits edge-to-edge in the rounded card with zero blur, FloodMind lavender/amber accents,
 * indeterminate progress bar, Skip button, and `prefers-reduced-motion` support.
 */
/**
 * Synthesizes a realistic, non-startling landslide soundscape using Web Audio API:
 *  - Deep low-frequency earth rumble (filtered brown noise, 45–160 Hz)
 *  - Cascading gravel & tumbling rock texture (bandpass-filtered noise bursts)
 * Returns a stop/cleanup callback so Skip or unmount fades it out immediately.
 */
function startLandslideSound(): () => void {
  let closed = false;
  let ctx: AudioContext | null = null;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return () => {};

    ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const duration = 1.9;
    const sampleRate = ctx.sampleRate;
    const frameCount = Math.floor(sampleRate * duration);

    // 1. Deep earth rumble (brown noise passed through lowpass sweep)
    const rumbleBuf = ctx.createBuffer(1, frameCount, sampleRate);
    const rumbleData = rumbleBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < frameCount; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.03 * white) / 1.03;
      rumbleData[i] = lastOut * 3.2;
    }

    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = rumbleBuf;

    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.setValueAtTime(110, ctx.currentTime);
    rumbleFilter.frequency.exponentialRampToValueAtTime(185, ctx.currentTime + 0.65);
    rumbleFilter.frequency.exponentialRampToValueAtTime(75, ctx.currentTime + duration);

    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.001, ctx.currentTime);
    rumbleGain.gain.linearRampToValueAtTime(0.24, ctx.currentTime + 0.28);
    rumbleGain.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 1.15);
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(ctx.destination);
    rumbleSrc.start();

    // 2. Rolling rocks & gravel cascade (modulated bandpass noise)
    const gravelBuf = ctx.createBuffer(1, frameCount, sampleRate);
    const gravelData = gravelBuf.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      const t = i / sampleRate;
      // Sparse crackle bursts mixed with continuous gravel hiss
      const burst = Math.random() < 0.012 ? 1.8 : 0.45;
      const envelope = Math.min(1, t / 0.35) * Math.max(0, 1 - Math.max(0, t - 1.1) / 0.8);
      gravelData[i] = (Math.random() * 2 - 1) * burst * envelope;
    }

    const gravelSrc = ctx.createBufferSource();
    gravelSrc.buffer = gravelBuf;

    const gravelFilter = ctx.createBiquadFilter();
    gravelFilter.type = 'bandpass';
    gravelFilter.frequency.setValueAtTime(620, ctx.currentTime);
    gravelFilter.frequency.exponentialRampToValueAtTime(340, ctx.currentTime + duration);
    gravelFilter.Q.value = 1.4;

    const gravelGain = ctx.createGain();
    gravelGain.gain.setValueAtTime(0.001, ctx.currentTime);
    gravelGain.gain.linearRampToValueAtTime(0.09, ctx.currentTime + 0.35);
    gravelGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    gravelSrc.connect(gravelFilter);
    gravelFilter.connect(gravelGain);
    gravelGain.connect(ctx.destination);
    gravelSrc.start();

    const closeTimer = window.setTimeout(() => {
      if (!closed && ctx && ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
    }, Math.ceil(duration * 1000) + 120);

    return () => {
      closed = true;
      window.clearTimeout(closeTimer);
      if (ctx && ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
    };
  } catch {
    return () => {};
  }
}

export function LandslideEntryAnimation({
  dataReady,
  onComplete,
}: {
  dataReady: boolean;
  onComplete: () => void;
}) {
  const t = useTranslations('landslides');
  const [minElapsed, setMinElapsed] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const id = window.setTimeout(() => {
        setReducedMotion(true);
        setMinElapsed(true);
      }, 0);
      return () => window.clearTimeout(id);
    }

    const stopSound = startLandslideSound();
    const minTimer = window.setTimeout(() => setMinElapsed(true), 1750);
    return () => {
      window.clearTimeout(minTimer);
      stopSound();
    };
  }, []);

  useEffect(() => {
    if (!minElapsed || !dataReady) return;

    if (reducedMotion) {
      onComplete();
      return;
    }

    const exitTimer = window.setTimeout(() => setExiting(true), 0);
    const doneTimer = window.setTimeout(() => onComplete(), 260);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [minElapsed, dataReady, reducedMotion, onComplete]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={t('entryTitle')}
      className={`fixed inset-0 z-[120] flex items-center justify-center p-4 bg-[#0B2340] overflow-hidden transition-opacity duration-250 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* River-loading ambient cyan & teal radial lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 60% 45% at 50% 18%, rgba(24,182,210,0.16) 0%, transparent 70%), radial-gradient(ellipse 50% 40% at 80% 85%, rgba(8,121,133,0.18) 0%, transparent 70%)',
        }}
      />

      {/* Live raining animation behind the card */}
      <WeatherAtmosphere />

      <div
        className={`relative z-10 w-full max-w-md rounded-2xl bg-white/95 border border-[#18B6D2]/35 shadow-[0_24px_64px_rgba(3,12,26,0.55)] overflow-hidden transition-all duration-250 ${
          exiting ? 'opacity-0 scale-95 translate-y-1' : 'opacity-100 scale-100 translate-y-0'
        }`}
      >
        {/* Top lavender-to-amber accent bar */}
        <div
          className="h-1 w-full bg-gradient-to-r from-[#7C3AED] via-[#A78BFA] to-[#F59E0B]"
          aria-hidden="true"
        />

        <div className="p-5 sm:p-6 flex flex-col items-center text-center gap-4">
          {/* Retina-Crisp Physics Landslide Canvas Container */}
          <div className="relative w-full aspect-[16/10] rounded-xl bg-[#0F1B33] border border-[#C4B5FD]/40 shadow-inner overflow-hidden">
            <RealisticLandslideCanvas reducedMotion={reducedMotion} />
          </div>

          {/* Clean Title & Supporting Text */}
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-[#0B2340]">
              {t('entryTitle')}
            </h2>
            <p className="text-xs text-[#475569] leading-relaxed">
              {t('entrySubtitle')}
            </p>
          </div>

          {/* Subtle Indeterminate Progress Indicator + Skip */}
          <div className="w-full space-y-2.5">
            <div
              className="w-full h-1.5 rounded-full bg-[#EDE9FE] overflow-hidden"
              aria-hidden="true"
            >
              <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-[#7C3AED] via-[#A78BFA] to-[#F59E0B] fm-top-progress" />
            </div>

            <button
              type="button"
              onClick={onComplete}
              className="text-[11px] font-semibold text-[#64748B] hover:text-[#6D28D9] transition cursor-pointer focus:outline-none focus-visible:underline"
            >
              {t('skipAnimation')} &rarr;
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Small animated water-flow & ripple illustration for flood warnings inside the location modal.
 */
export function FloodRippleAnimation({ className = '' }: { className?: string }) {
  return (
    <div
      className={`relative w-full h-24 rounded-xl bg-gradient-to-br from-[#0B2340] via-[#0E3F5E] to-[#087985] border border-[#38BDF8]/30 overflow-hidden flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 280 96" className="w-full h-full">
        <defs>
          <linearGradient id="fmWaterGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#0284C7" stopOpacity="0.95" />
          </linearGradient>
        </defs>
        {/* Expanding ripples */}
        <circle
          cx="140"
          cy="44"
          r="14"
          fill="none"
          stroke="#7DD3FC"
          strokeWidth="1.6"
          className="fm-map-pulse"
        />
        <circle
          cx="140"
          cy="44"
          r="24"
          fill="none"
          stroke="#38BDF8"
          strokeWidth="1.2"
          opacity="0.55"
          className="fm-map-pulse"
        />
        {/* Water drop icon */}
        <path
          d="M140 20 C140 20 128 34 128 42 C128 48.6 133.4 54 140 54 C146.6 54 152 48.6 152 42 C152 34 140 20 140 20 Z"
          fill="#E0F2FE"
          opacity="0.95"
        />
        {/* Flowing wave layers */}
        <g className="fm-wave-flow">
          <path
            d="M0,66 Q35,56 70,66 T140,66 T210,66 T280,66 T350,66 T420,66 L420,96 L0,96 Z"
            fill="url(#fmWaterGrad)"
            opacity="0.75"
          />
        </g>
        <g className="fm-wave-flow-slow">
          <path
            d="M0,74 Q35,66 70,74 T140,74 T210,74 T280,74 T350,74 T420,74 L420,96 L0,96 Z"
            fill="#0EA5E9"
            opacity="0.55"
          />
        </g>
      </svg>
    </div>
  );
}

/**
 * Small animated mountain/slope illustration with severity accents for landslide hero & modal.
 */
export function LandslideSlopeAnimation({
  active,
  severity = 'amber',
  badgeText,
  className = '',
}: {
  active: boolean;
  severity?: LandslideLevel;
  badgeText?: string;
  className?: string;
}) {
  const accentColor =
    severity === 'red' ? '#EF4444' : severity === 'amber' ? '#F59E0B' : '#EAB308';
  const badgeClasses = !active
    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
    : severity === 'red'
      ? 'bg-red-500/25 border-red-400/60 text-red-100'
      : 'bg-amber-500/20 border-amber-400/50 text-amber-100';

  return (
    <div
      className={`relative w-full sm:w-56 h-28 rounded-xl bg-gradient-to-br from-[#0B2340] via-[#133357] to-[#1E456E] border border-white/15 overflow-hidden shrink-0 flex items-center justify-center shadow-inner ${className}`}
    >
      <svg viewBox="0 0 220 110" className="w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id="fmHillGrad2" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <linearGradient id="fmSlopeGrad2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#92400E" />
            <stop offset="100%" stopColor="#451A03" />
          </linearGradient>
        </defs>

        <path d="M0,110 L0,22 L78,34 L126,82 L220,82 L220,110 Z" fill="url(#fmHillGrad2)" />
        <path d="M0,26 L75,38 L120,84 L92,88 L55,54 L0,45 Z" fill="url(#fmSlopeGrad2)" opacity="0.92" />

        <rect x="0" y="84" width="220" height="26" fill="#0F172A" />
        <line x1="12" y1="97" x2="42" y2="97" stroke="#F8FAFC" strokeWidth="2" strokeDasharray="8 6" opacity="0.55" />
        <line x1="158" y1="97" x2="210" y2="97" stroke="#F8FAFC" strokeWidth="2" strokeDasharray="8 6" opacity="0.55" />

        <g className={active ? 'fm-ls-mini-rocks' : ''}>
          <circle cx="84" cy="54" r="6.5" fill="#B45309" stroke={accentColor} strokeWidth="1.2" />
          <circle cx="98" cy="67" r="5" fill="#92400E" stroke="#FBBF24" strokeWidth="1" />
          <circle cx="110" cy="77" r="7.5" fill="#78350F" stroke={accentColor} strokeWidth="1.2" />
          <polygon points="90,84 103,72 118,84" fill="#92400E" />
        </g>

        <g transform="translate(132, 64)">
          <rect x="6" y="18" width="4" height="14" fill="#94A3B8" />
          <rect x="34" y="18" width="4" height="14" fill="#94A3B8" />
          <rect x="0" y="8" width="44" height="12" rx="2.5" fill={accentColor} stroke="#78350F" strokeWidth="1.2" />
          <path d="M7,8 L14,20 M19,8 L26,20 M31,8 L38,20" stroke="#0F172A" strokeWidth="3" />
          <circle
            cx="22"
            cy="3"
            r="4.5"
            fill={active ? accentColor : '#10B981'}
            className={active ? 'animate-ping' : ''}
            opacity="0.75"
          />
          <circle cx="22" cy="3" r="3" fill={active ? accentColor : '#10B981'} />
        </g>

        {active && (
          <g stroke="#38BDF8" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" className="animate-pulse">
            <line x1="150" y1="10" x2="145" y2="24" />
            <line x1="172" y1="14" x2="167" y2="28" />
            <line x1="194" y1="8" x2="189" y2="22" />
            <line x1="125" y1="16" x2="120" y2="30" />
          </g>
        )}
      </svg>
      {badgeText && (
        <span
          className={`absolute bottom-1.5 left-2 px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wide backdrop-blur-xs border ${badgeClasses}`}
        >
          {badgeText}
        </span>
      )}
    </div>
  );
}
