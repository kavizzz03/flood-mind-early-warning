'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

const W = 8.4;
const D = 8.4;
const BASE_Y = -1.15;

const riverX = (z: number) => {
  const t = (z + D / 2) / D;
  return 1.35 - t * 2.55 + Math.sin(t * Math.PI * 2.15 + 0.35) * 1.15;
};

const riverHalfWidth = (z: number) => {
  const t = (z + D / 2) / D;
  return 0.22 + t * 0.24 + Math.sin(t * 7) * 0.03;
};

const PEAKS: [number, number, number, number][] = [
  [0.2, -2.15, 3.05, 1.85],
  [2.25, -1.75, 2.75, 1.75],
  [-1.65, -0.85, 2.25, 1.55],
  [-2.85, 0.95, 1.55, 1.35],
  [2.95, 0.55, 1.65, 1.55],
  [1.75, 2.25, 0.85, 1.45],
  [-0.55, -2.95, 1.9, 1.4],
];

function fbm(x: number, z: number) {
  return (
    Math.sin(x * 1.35 + z * 0.85) * 0.45 +
    Math.sin(x * 2.9 - z * 2.15) * 0.24 +
    Math.cos(x * 5.4 + z * 4.7) * 0.12 +
    Math.sin(x * 9.8 - z * 8.3) * 0.05
  );
}

const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function heightAt(x: number, z: number) {
  let h = 0;
  for (const [px, pz, ph, r] of PEAKS) {
    const dx = x - px;
    const dz = z - pz;
    const d = Math.sqrt(dx * dx + dz * dz);
    const ridge = Math.exp(-(d * d) / (r * r));
    const sharp = Math.max(0, 1 - d / (r * 1.55));
    h += ph * (ridge * 0.65 + sharp * sharp * 0.45);
  }
  h = Math.max(0, h * (0.82 + 0.26 * fbm(x * 0.9, z * 0.9)) + 0.16 + 0.07 * fbm(x * 1.8, z * 1.8));
  const slopeBias = Math.max(0, (-z + D * 0.35) / D) * 0.28;
  h += slopeBias;
  const rw = riverHalfWidth(z);
  const dist = Math.abs(x - riverX(z));
  return h * smoothstep(rw * 0.85, rw + 1.05, dist);
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createPinTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const halo = g.createRadialGradient(128, 128, 12, 128, 128, 122);
  halo.addColorStop(0, 'rgba(103,232,249,0.95)');
  halo.addColorStop(0.42, 'rgba(34,211,238,0.45)');
  halo.addColorStop(1, 'rgba(6,182,212,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, 256, 256);
  g.save();
  g.shadowColor = '#22d3ee';
  g.shadowBlur = 24;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(128, 212);
  g.bezierCurveTo(64, 140, 70, 62, 128, 62);
  g.bezierCurveTo(186, 62, 192, 140, 128, 212);
  g.fill();
  g.restore();
  g.fillStyle = '#0284c7';
  g.beginPath();
  g.arc(128, 114, 21, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlowTexture(inner = 'rgba(103,232,249,0.9)', mid = 'rgba(14,165,233,0.35)') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.45, mid);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function RiverTerrain() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(29, 1, 0.1, 120);
    camera.position.set(0, 7.6, 13.8);
    camera.lookAt(0, 0.25, 0);

    scene.add(new THREE.HemisphereLight(0xa5d8ff, 0x0b2545, 0.95));
    const sun = new THREE.DirectionalLight(0xfff5dc, 2.2);
    sun.position.set(-6.5, 11, 7.5);
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.35);
    rim.position.set(7, 6, -9);
    scene.add(rim);
    const riverGlow1 = new THREE.PointLight(0x22d3ee, 16, 8.5);
    riverGlow1.position.set(0.1, 0.9, 0.2);
    scene.add(riverGlow1);
    const riverGlow2 = new THREE.PointLight(0x0ea5e9, 14, 7.5);
    riverGlow2.position.set(-1.1, 0.5, 3.3);
    scene.add(riverGlow2);

    const island = new THREE.Group();
    const BASE_ROT_Y = -0.58;
    island.rotation.y = BASE_ROT_Y;
    scene.add(island);

    const SX = 168;
    const SZ = 168;
    const geo = new THREE.PlaneGeometry(W, D, SX, SZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cTmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = heightAt(x, z);
      pos.setY(i, h);
      const n = fbm(x * 2.2, z * 2.2) * 0.06;
      const distR = Math.abs(x - riverX(z));
      const rw = riverHalfWidth(z);
      if (h > 2.35) cTmp.setRGB(0.84 + n, 0.9 + n, 0.93 + n);
      else if (h > 1.72) cTmp.setRGB(0.36 + n, 0.52 + n, 0.26 + n);
      else if (h > 0.95) cTmp.setRGB(0.14 + n, 0.44 + n, 0.11 + n);
      else if (h > 0.16) cTmp.setRGB(0.24 + n, 0.58 + n, 0.14 + n);
      else if (distR < rw + 0.22) cTmp.setRGB(0.28 + n, 0.44 + n, 0.36 + n);
      else cTmp.setRGB(0.22 + n, 0.48 + n, 0.14 + n);
      colors.set([cTmp.r, cTmp.g, cTmp.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    island.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.86, metalness: 0.04 })));

    const skirtPos: number[] = [];
    const skirtCol: number[] = [];
    const addSkirt = (pts: [number, number][]) => {
      const bands = 6;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, z0] = pts[i];
        const [x1, z1] = pts[i + 1];
        const h0 = heightAt(x0, z0);
        const h1 = heightAt(x1, z1);
        for (let b = 0; b < bands; b++) {
          const f0 = b / bands;
          const f1 = (b + 1) / bands;
          const y00 = h0 + (BASE_Y - h0) * f0;
          const y01 = h0 + (BASE_Y - h0) * f1;
          const y10 = h1 + (BASE_Y - h1) * f0;
          const y11 = h1 + (BASE_Y - h1) * f1;
          skirtPos.push(x0, y00, z0, x1, y10, z1, x0, y01, z0, x1, y10, z1, x1, y11, z1, x0, y01, z0);
          let r: number, g: number, bl: number;
          if (b === 0) { r = 0.22; g = 0.42; bl = 0.16; }
          else if (b === 1) { r = 0.36; g = 0.27; bl = 0.19; }
          else if (b === 2) { r = 0.28; g = 0.25; bl = 0.23; }
          else if (b === 3) { r = 0.22; g = 0.24; bl = 0.28; }
          else { const d = 0.16 - (b - 4) * 0.03; r = d; g = d + 0.02; bl = d + 0.07; }
          const jitter = fbm(x0 * 3 + b, z0 * 3) * 0.03;
          for (let k = 0; k < 6; k++) skirtCol.push(r + jitter, g + jitter, bl + jitter);
        }
      }
    };
    const edgePts = (fn: (t: number) => [number, number], n: number) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
    addSkirt(edgePts((t) => [-W / 2 + W * t, D / 2], SX));
    addSkirt(edgePts((t) => [W / 2 - W * t, -D / 2], SX));
    addSkirt(edgePts((t) => [W / 2, D / 2 - D * t], SZ));
    addSkirt(edgePts((t) => [-W / 2, -D / 2 + D * t], SZ));

    const skirtGeo = new THREE.BufferGeometry();
    skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
    skirtGeo.setAttribute('color', new THREE.Float32BufferAttribute(skirtCol, 3));
    skirtGeo.computeVertexNormals();
    island.add(new THREE.Mesh(skirtGeo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: 0.96 })));
    const bottomCap = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0b162c, roughness: 1 }));
    bottomCap.position.y = BASE_Y;
    island.add(bottomCap);

    const SEG = 180;
    const rPos: number[] = [];
    const rUv: number[] = [];
    const rIdx: number[] = [];
    const leftBankPts: THREE.Vector3[] = [];
    const rightBankPts: THREE.Vector3[] = [];
    const centerRiverPts: THREE.Vector3[] = [];

    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      const z = -D / 2 + D * t;
      const x = riverX(z);
      const w = riverHalfWidth(z);
      const y = 0.055;
      rPos.push(x - w, y, z, x + w, y, z);
      rUv.push(0, t, 1, t);
      if (i % 3 === 0) {
        leftBankPts.push(new THREE.Vector3(x - w - 0.02, y + 0.02, z));
        rightBankPts.push(new THREE.Vector3(x + w + 0.02, y + 0.02, z));
        centerRiverPts.push(new THREE.Vector3(x, y + 0.14, z));
      }
      if (i < SEG) { const a = i * 2; rIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }

    const riverGeo = new THREE.BufferGeometry();
    riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    riverGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUv, 2));
    riverGeo.setIndex(rIdx);

    const riverMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        void main() {
          float center = 1.0 - abs(vUv.x - 0.5) * 2.0;
          float edgeGlow = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
          float w1 = sin(vUv.y * 65.0 - uTime * 3.8 + sin(vUv.x * 10.0) * 1.8) * 0.5 + 0.5;
          float w2 = cos(vUv.y * 120.0 - uTime * 5.6 - vUv.x * 14.0) * 0.5 + 0.5;
          float caustic = pow(w1 * 0.65 + w2 * 0.35, 2.0);
          vec3 col = mix(vec3(0.02, 0.42, 0.98), vec3(0.08, 0.86, 1.0), center * 0.75 + w1 * 0.35);
          col = mix(col, vec3(0.82, 0.99, 1.0), caustic * 0.55 * center);
          col += vec3(0.2, 0.9, 1.0) * (1.0 - smoothstep(0.05, 0.24, center)) * 0.7;
          gl_FragColor = vec4(col, 0.55 + 0.45 * edgeGlow);
        }
      `,
    });
    island.add(new THREE.Mesh(riverGeo, riverMat));

    const bankMat = new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.75 });
    island.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(leftBankPts), bankMat));
    island.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(rightBankPts), bankMat));

    const mouthX = riverX(D / 2);
    const mouthW = riverHalfWidth(D / 2) * 0.92;
    const fallH = 0.055 - BASE_Y;
    const waterfallMat = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        void main() {
          float streaks = sin(vUv.x * 26.0) * 0.5 + 0.5;
          float fall = sin(vUv.y * 34.0 + uTime * 9.5 + streaks * 3.0) * 0.5 + 0.5;
          float crest = smoothstep(0.82, 1.0, vUv.y);
          float mist = smoothstep(0.25, 0.0, vUv.y);
          vec3 col = mix(vec3(0.05, 0.65, 1.0), vec3(0.75, 0.98, 1.0), fall * 0.55 + crest * 0.7 + mist * 0.6);
          float alpha = (0.65 + fall * 0.3) * smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const waterfall = new THREE.Mesh(new THREE.PlaneGeometry(mouthW * 2, fallH, 12, 24), waterfallMat);
    waterfall.position.set(mouthX, BASE_Y + fallH / 2, D / 2 + 0.03);
    island.add(waterfall);

    const glowTex = createGlowTexture('rgba(165,243,252,0.9)', 'rgba(34,211,238,0.45)');
    const splashGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    splashGlow.position.set(mouthX, BASE_Y + 0.12, D / 2 + 0.25);
    splashGlow.scale.set(2.4, 1.3, 1);
    island.add(splashGlow);

    const rnd = mulberry32(42);
    const canopies = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.14, 1), new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), 420);
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.022, 0.034, 0.16, 5), new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 1 }), 420);
    const mtx = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const vPos = new THREE.Vector3();
    const vScale = new THREE.Vector3();
    let tCount = 0;
    let attempts = 0;
    while (tCount < 420 && attempts < 9000) {
      attempts++;
      const x = (rnd() - 0.5) * (W - 0.45);
      const z = (rnd() - 0.5) * (D - 0.45);
      const h = heightAt(x, z);
      if (h < 0.08 || h > 1.75 || Math.abs(x - riverX(z)) < riverHalfWidth(z) + 0.18) continue;
      const s = 0.65 + rnd() * 0.95;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI * 2);
      vPos.set(x, h + 0.06 * s, z); vScale.set(s, s, s); mtx.compose(vPos, q, vScale); trunks.setMatrixAt(tCount, mtx);
      vPos.set(x, h + 0.19 * s, z); vScale.set(s * (0.95 + rnd() * 0.35), s * (0.85 + rnd() * 0.45), s * (0.95 + rnd() * 0.35)); mtx.compose(vPos, q, vScale); canopies.setMatrixAt(tCount, mtx);
      canopies.setColorAt(tCount, new THREE.Color().setHSL(0.25 + rnd() * 0.09, 0.55 + rnd() * 0.25, 0.14 + rnd() * 0.18));
      tCount++;
    }
    canopies.count = tCount;
    trunks.count = tCount;
    island.add(trunks, canopies);

    const pinZ = 0.55;
    const pinX = riverX(pinZ);
    const pinTex = createPinTexture();
    const pin = new THREE.Sprite(new THREE.SpriteMaterial({ map: pinTex, transparent: true, depthWrite: false }));
    pin.scale.set(1.15, 1.15, 1);
    pin.position.set(pinX, 1.05, pinZ);
    island.add(pin);

    const pinRadarRings: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.92, 1.0, 64).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.75, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      ring.position.set(pinX, 0.1, pinZ);
      island.add(ring);
      pinRadarRings.push(ring);
    }

    const dataCurve = new THREE.CatmullRomCurve3(centerRiverPts);
    island.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(dataCurve.getPoints(90)), new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending })));

    const resize = () => {
      const w = mount.clientWidth || 720;
      const h = mount.clientHeight || 420;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    const clock = new THREE.Clock();
    let raf = 0;
    let inView = true;
    const animate = () => {
      if (!inView) {
        raf = 0;
        return;
      }
      const t = clock.getElapsedTime();
      riverMat.uniforms.uTime.value = t;
      waterfallMat.uniforms.uTime.value = t;
      island.rotation.y = BASE_ROT_Y + Math.sin(t * 0.28) * 0.14;
      island.position.y = Math.sin(t * 0.8) * 0.05;
      pin.position.y = 1.05 + Math.sin(t * 2.4) * 0.08;
      pinRadarRings.forEach((ring, i) => {
        const p = (t * 0.45 + i / 3) % 1;
        const sc = 0.25 + p * 1.15;
        ring.scale.set(sc, 1, sc);
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - p);
      });
      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };
    const io = new IntersectionObserver(
      (entries) => {
        inView = entries.some((entry) => entry.isIntersecting);
        if (inView && !raf) animate();
      },
      { threshold: 0.01 }
    );
    io.observe(mount);
    animate();

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      pinTex.dispose();
      glowTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} className="w-full h-full overflow-hidden hidden md:block" aria-label="3D Sri Lankan river basin visualization" />;
}
