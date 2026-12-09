'use client';

import { useEffect, useRef, useState } from 'react';

interface RainDrop {
  x: number;
  y: number;
  length: number;
  speed: number;
  opacity: number;
  width: number;
  drift: number;
}

interface WeatherAtmosphereProps {
  onLightningFlash?: () => void;
}

export default function WeatherAtmosphere({ onLightningFlash }: WeatherAtmosphereProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const flashCallbackRef = useRef(onLightningFlash);
  const [flashOpacity, setFlashOpacity] = useState(0);
  const [flashOriginX, setFlashOriginX] = useState(58);

  useEffect(() => {
    flashCallbackRef.current = onLightningFlash;
  }, [onLightningFlash]);

  // Lightweight HTML5 canvas rain layer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionQuery.matches) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let animationId = 0;
    let width = 0;
    let height = 0;
    let drops: RainDrop[] = [];
    let lastTime = performance.now();

    const makeDrop = (randomY: boolean): RainDrop => {
      const depth = 0.25 + Math.random() * 0.75;
      return {
        x: Math.random() * (width + 120) - 60,
        y: randomY ? Math.random() * height : -20 - Math.random() * 80,
        length: 9 + depth * 15,
        speed: 360 + depth * 460,
        opacity: 0.06 + depth * 0.16,
        width: 0.6 + depth * 0.6,
        drift: -(38 + depth * 42),
      };
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      const dpr = Math.min(window.devicePixelRatio || 1, width < 640 ? 1.25 : 1.5);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = width < 640 ? 36 : width < 1024 ? 76 : 112;
      if (drops.length === 0) {
        drops = Array.from({ length: targetCount }, () => makeDrop(true));
      } else if (drops.length < targetCount) {
        while (drops.length < targetCount) drops.push(makeDrop(true));
      } else if (drops.length > targetCount) {
        drops.length = targetCount;
      }
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      resizeObserver = new ResizeObserver(() => resize());
      resizeObserver.observe(canvas.parentElement);
    }

    const render = (now: number) => {
      if (document.visibilityState === 'hidden') {
        lastTime = now;
        animationId = requestAnimationFrame(render);
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = 'round';

      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        d.x += d.drift * dt;
        d.y += d.speed * dt;

        if (d.y > height + 30 || d.x < -80) {
          drops[i] = makeDrop(false);
          continue;
        }

        const dx = (d.drift / d.speed) * d.length;
        ctx.strokeStyle = `rgba(207, 239, 245, ${d.opacity.toFixed(3)})`;
        ctx.lineWidth = d.width;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + dx, d.y + d.length);
        ctx.stroke();
      }

      animationId = requestAnimationFrame(render);
    };

    animationId = requestAnimationFrame(render);

    const handleMotionChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        cancelAnimationFrame(animationId);
        ctx.clearRect(0, 0, width, height);
      }
    };
    motionQuery.addEventListener('change', handleMotionChange);

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener('resize', resize);
      resizeObserver?.disconnect();
      motionQuery.removeEventListener('change', handleMotionChange);
    };
  }, []);

  // Occasional subtle atmospheric lightning glow (respects reduced motion)
  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionQuery.matches) return;

    let active = true;
    const timers: ReturnType<typeof setTimeout>[] = [];

    const scheduleFlash = (delayMs: number) => {
      const t = setTimeout(() => {
        if (!active) return;
        if (document.visibilityState === 'visible') {
          const origin = 32 + Math.round(Math.random() * 44);
          setFlashOriginX(origin);

          // Soft atmospheric pulse with optional gentle secondary shimmer
          setFlashOpacity(0.18);
          timers.push(setTimeout(() => active && setFlashOpacity(0.05), 110));
          timers.push(setTimeout(() => active && setFlashOpacity(0.14), 200));
          timers.push(setTimeout(() => active && setFlashOpacity(0), 520));

          flashCallbackRef.current?.();
        }
        // Next atmospheric flash in 13–24 seconds
        scheduleFlash(13000 + Math.random() * 11000);
      }, delayMs);
      timers.push(t);
    };

    // First subtle flash 7–11 seconds after entering the page
    scheduleFlash(7000 + Math.random() * 4000);

    const handleMotionChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        active = false;
        timers.forEach((t) => clearTimeout(t));
        setFlashOpacity(0);
      }
    };
    motionQuery.addEventListener('change', handleMotionChange);

    return () => {
      active = false;
      timers.forEach((t) => clearTimeout(t));
      motionQuery.removeEventListener('change', handleMotionChange);
    };
  }, []);

  return (
    <>
      {/* Subtle atmospheric sky lightning glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300 ease-out"
        style={{
          opacity: flashOpacity,
          background: `radial-gradient(ellipse 65% 48% at ${flashOriginX}% 16%, rgba(214, 244, 255, 0.92) 0%, rgba(125, 211, 252, 0.35) 45%, transparent 78%)`,
          mixBlendMode: 'screen',
        }}
      />

      {/* Lightweight animated rain canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full"
      />
    </>
  );
}
