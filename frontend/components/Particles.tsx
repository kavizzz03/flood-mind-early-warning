'use client';

interface Particle {
  size: number;
  left: number;
  duration: number;
  delay: number;
}

// Deterministic values so SSR and client hydration always produce identical HTML.
const PARTICLES: Particle[] = Array.from({ length: 30 }, (_, i) => {
  const r = (seed: number) => ((Math.sin(seed * 9301 + 49297) * 233280) % 1 + 1) % 1;
  return {
    size: Number((r(i * 4 + 1) * 20 + 5).toFixed(2)),
    left: Number((r(i * 4 + 2) * 100).toFixed(2)),
    duration: Number((r(i * 4 + 3) * 20 + 15).toFixed(2)),
    delay: Number((r(i * 4 + 4) * 20).toFixed(2)),
  };
});

export default function Particles() {
  return (
    <div className="particles" aria-hidden>
      {PARTICLES.map((p, i) => (
        <div
          key={i}
          className="particle"
          style={{ width: p.size, height: p.size, left: `${p.left}%`, animationDuration: `${p.duration}s`, animationDelay: `${p.delay}s` }}
        />
      ))}
    </div>
  );
}
