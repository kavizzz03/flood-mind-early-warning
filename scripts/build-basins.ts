/**
 * Build simplified river basin GeoJSON files for FloodMind.
 *
 * Usage:
 *   node --experimental-strip-types scripts/build-basins.ts
 *
 * Expects source boundary dataset(s) in ./data/source/ (GeoJSON/JSON).
 * Outputs simplified Polygon/MultiPolygon GeoJSON (< 500 KB) to:
 *   ./frontend/public/basins/{riverId}.geojson
 */

import fs from 'node:fs';
import path from 'node:path';

type Position = [number, number];
type Ring = Position[];
type PolygonCoords = Ring[];
type MultiPolygonCoords = PolygonCoords[];

interface GeoJsonGeometry {
  type: string;
  coordinates: unknown;
  geometries?: GeoJsonGeometry[];
}

interface GeoJsonFeature {
  type: 'Feature';
  properties?: Record<string, unknown> | null;
  geometry: GeoJsonGeometry | null;
}

interface GeoJsonFeatureCollection {
  type: 'FeatureCollection';
  features: GeoJsonFeature[];
}

interface RiverTarget {
  id: string;
  label: string;
  patterns: RegExp[];
}

const RIVER_TARGETS: RiverTarget[] = [
  { id: 'kelani', label: 'Kelani River', patterns: [/kelani/i] },
  { id: 'kalu', label: 'Kalu River', patterns: [/kalu/i] },
  { id: 'gin', label: 'Gin River', patterns: [/\bgin\b/i, /gin\s*ganga/i] },
  { id: 'nilwala', label: 'Nilwala River', patterns: [/nilwala/i] },
  { id: 'mahaweli', label: 'Mahaweli River', patterns: [/mahaweli/i] },
];

const SOURCE_DIR = path.resolve(process.cwd(), 'data', 'source');
const OUTPUT_DIR = path.resolve(process.cwd(), 'frontend', 'public', 'basins');
const MAX_BYTES = 500 * 1024;

const NAME_KEYS = [
  'BASIN_NAME',
  'basin_name',
  'Basin_Name',
  'RIVER_NAME',
  'river_name',
  'RIVER',
  'river',
  'BASIN',
  'basin',
  'NAME',
  'name',
  'Name',
];

function perpendicularDistance(pt: Position, lineStart: Position, lineEnd: Position): number {
  const dx = lineEnd[0] - lineStart[0];
  const dy = lineEnd[1] - lineStart[1];
  if (dx === 0 && dy === 0) {
    return Math.hypot(pt[0] - lineStart[0], pt[1] - lineStart[1]);
  }
  const t = ((pt[0] - lineStart[0]) * dx + (pt[1] - lineStart[1]) * dy) / (dx * dx + dy * dy);
  const projX = lineStart[0] + t * dx;
  const projY = lineStart[1] + t * dy;
  return Math.hypot(pt[0] - projX, pt[1] - projY);
}

function douglasPeucker(points: Position[], tolerance: number): Position[] {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let index = 0;
  const end = points.length - 1;

  for (let i = 1; i < end; i++) {
    const d = perpendicularDistance(points[i], points[0], points[end]);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }

  if (maxDist > tolerance) {
    const left = douglasPeucker(points.slice(0, index + 1), tolerance);
    const right = douglasPeucker(points.slice(index), tolerance);
    return [...left.slice(0, -1), ...right];
  }
  return [points[0], points[end]];
}

function roundCoord(pos: number[]): Position {
  return [Math.round(pos[0] * 1e5) / 1e5, Math.round(pos[1] * 1e5) / 1e5];
}

function simplifyRing(ring: number[][], tolerance: number): Ring | null {
  const rounded = ring.map(roundCoord);
  if (rounded.length < 4) return null;
  const simplified = douglasPeucker(rounded, tolerance);
  if (simplified.length < 4) return null;
  const first = simplified[0];
  const last = simplified[simplified.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    simplified.push([first[0], first[1]]);
  }
  return simplified.length >= 4 ? simplified : null;
}

function extractPolygons(geom: GeoJsonGeometry | null): MultiPolygonCoords {
  if (!geom) return [];
  if (geom.type === 'Polygon') {
    return [geom.coordinates as PolygonCoords];
  }
  if (geom.type === 'MultiPolygon') {
    return geom.coordinates as MultiPolygonCoords;
  }
  if (geom.type === 'GeometryCollection' && Array.isArray(geom.geometries)) {
    return geom.geometries.flatMap((g) => extractPolygons(g));
  }
  return [];
}

function simplifyPolygons(polys: MultiPolygonCoords, tolerance: number): MultiPolygonCoords {
  const out: MultiPolygonCoords = [];
  for (const poly of polys) {
    const rings: PolygonCoords = [];
    for (let i = 0; i < poly.length; i++) {
      const simplified = simplifyRing(poly[i], tolerance);
      if (simplified) {
        rings.push(simplified);
      } else if (i === 0) {
        // Outer ring collapsed; drop this tiny sliver polygon
        break;
      }
    }
    if (rings.length > 0) {
      out.push(rings);
    }
  }
  return out;
}

/** Approximate geodesic area in km² using spherical excess. */
function ringAreaKm2(ring: Ring): number {
  const R = 6371.0088;
  const rad = Math.PI / 180;
  let total = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [lon1, lat1] = ring[i];
    const [lon2, lat2] = ring[i + 1];
    total += (lon2 - lon1) * rad * (2 + Math.sin(lat1 * rad) + Math.sin(lat2 * rad));
  }
  return Math.abs((total * R * R) / 2);
}

function polygonsAreaKm2(polys: MultiPolygonCoords): number {
  let area = 0;
  for (const poly of polys) {
    if (poly.length === 0) continue;
    area += ringAreaKm2(poly[0]);
    for (let i = 1; i < poly.length; i++) {
      area -= ringAreaKm2(poly[i]);
    }
  }
  return Math.round(area);
}

function featureMatchesTarget(feature: GeoJsonFeature, target: RiverTarget): boolean {
  const props = feature.properties;
  if (!props) return false;
  for (const key of NAME_KEYS) {
    const val = props[key];
    if (typeof val === 'string' && target.patterns.some((p) => p.test(val))) {
      return true;
    }
  }
  return false;
}

function loadSourceFeatures(): GeoJsonFeature[] {
  if (!fs.existsSync(SOURCE_DIR)) {
    return [];
  }
  const files = fs.readdirSync(SOURCE_DIR);
  const geojsonFiles = files.filter((f) => /\.(geo)?json$/i.test(f));
  const shpFiles = files.filter((f) => /\.shp$/i.test(f));

  if (geojsonFiles.length === 0 && shpFiles.length > 0) {
    console.error(
      `Found shapefile(s) (${shpFiles.join(', ')}) in ${SOURCE_DIR}, but no GeoJSON.\n` +
        `Please convert to GeoJSON first (e.g. ogr2ogr -f GeoJSON data/source/basins.geojson data/source/${shpFiles[0]}) and re-run.`
    );
    process.exit(1);
  }

  const allFeatures: GeoJsonFeature[] = [];
  for (const file of geojsonFiles) {
    const raw = JSON.parse(fs.readFileSync(path.join(SOURCE_DIR, file), 'utf8')) as
      | GeoJsonFeatureCollection
      | GeoJsonFeature;
    if (raw.type === 'FeatureCollection' && Array.isArray(raw.features)) {
      allFeatures.push(...raw.features);
    } else if (raw.type === 'Feature') {
      allFeatures.push(raw);
    }
  }
  return allFeatures;
}

function main() {
  const features = loadSourceFeatures();
  if (features.length === 0) {
    console.error(
      `No source GeoJSON datasets found in ${SOURCE_DIR}.\n` +
        `Place HydroBASINS or Sri Lanka Survey Department river basin GeoJSON files in:\n` +
        `  ${SOURCE_DIR}\n` +
        `and re-run: node --experimental-strip-types scripts/build-basins.ts`
    );
    process.exit(1);
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  for (const target of RIVER_TARGETS) {
    const matched = features.filter((f) => featureMatchesTarget(f, target));
    if (matched.length === 0) {
      console.warn(`[skip] No polygons matched "${target.id}" in ${SOURCE_DIR}`);
      continue;
    }

    const rawPolys = matched.flatMap((f) => extractPolygons(f.geometry));
    if (rawPolys.length === 0) {
      console.warn(`[skip] Matched features for "${target.id}" contained no Polygon/MultiPolygon geometries.`);
      continue;
    }

    let tolerance = 0.001;
    let simplified = simplifyPolygons(rawPolys, tolerance);
    let payload = '';

    while (tolerance <= 0.05) {
      const geometry =
        simplified.length === 1
          ? { type: 'Polygon', coordinates: simplified[0] }
          : { type: 'MultiPolygon', coordinates: simplified };

      const areaKm2 = polygonsAreaKm2(simplified);
      const outFeature: GeoJsonFeature = {
        type: 'Feature',
        properties: {
          id: target.id,
          name: target.label,
          area_km2: areaKm2,
        },
        geometry,
      };
      payload = JSON.stringify(outFeature);
      if (Buffer.byteLength(payload, 'utf8') <= MAX_BYTES) {
        const outPath = path.join(OUTPUT_DIR, `${target.id}.geojson`);
        fs.writeFileSync(outPath, payload, 'utf8');
        const sizeKb = (Buffer.byteLength(payload, 'utf8') / 1024).toFixed(1);
        console.log(`[ok] ${target.id}: ${sizeKb} KB, ~${areaKm2} km² -> ${outPath}`);
        break;
      }
      tolerance *= 1.5;
      simplified = simplifyPolygons(rawPolys, tolerance);
    }

    if (Buffer.byteLength(payload, 'utf8') > MAX_BYTES) {
      console.warn(`[warn] ${target.id} exceeded 500 KB even at tolerance ${tolerance.toFixed(4)}.`);
    }
  }
}

main();
