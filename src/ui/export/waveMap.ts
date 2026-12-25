/**
 * Map figure of the wave report (U37): the fetch rays from the site position drawn on OpenStreetMap
 * tiles, each ray in the colour of its sector's result, the longest ray of each sector labelled
 * with its fetch, a north arrow, a scale bar, a legend and the map attribution.
 *
 * `waveMapPlan` is pure (testable): it chooses the zoom and the tiles and places everything in
 * image pixels. `renderWaveMap` draws the plan on a canvas in the browser. Latitude and longitude
 * are only used to place the drawing on the map; the fetches themselves are the lookup's metres.
 */
import { sectorFetches } from '../../engine/fetchRays';
import type { AutoFetch, WaveAssessment } from '../../engine/waves';
import { WAVE_SECTOR_DEG, WAVE_SECTORS } from '../../engine/waves';
import { localToLatLon, TILE_PIXELS, WGS84_A } from '../../state/geo';

export type RayStatus = 'exceeds' | 'ok' | 'unknown';

export interface WaveMapRay {
  to: { x: number; y: number };
  status: RayStatus;
  /** The sector's longest ray (its fetch), drawn thicker and labelled. */
  main: boolean;
  /** The ray reached the search radius: the fetch is at least this long. */
  open: boolean;
  /** The ray is longer than the figure's clip radius and drawn only up to it. */
  clipped: boolean;
  /** Label of a main ray: sector name and fetch, m. */
  sector?: string;
  fetch?: number;
}

export interface WaveMapPlan {
  width: number;
  height: number;
  zoom: number;
  /** Tiles to draw and where their top-left corner goes, image pixels. */
  tiles: { z: number; x: number; y: number; left: number; top: number }[];
  /** The site position, image pixels. */
  centre: { x: number; y: number };
  rays: WaveMapRay[];
  /** Scale bar: a round length and its pixels. */
  scale: { metres: number; pixels: number };
}

/** Web Mercator pixel coordinates at zoom `z` (the slippy-map tile grid). */
export function worldPixel(lat: number, lon: number, z: number): { x: number; y: number } {
  const size = TILE_PIXELS * 2 ** z;
  const phi = (lat * Math.PI) / 180;
  return {
    x: ((lon + 180) / 360) * size,
    y: ((1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2) * size,
  };
}

const ROUND = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];

/** Most tiles one figure may request (OSM Tile Usage Policy: only what is shown). */
export const MAX_FIGURE_TILES = 48;

export interface WaveMapInput {
  autoFetch: AutoFetch;
  /** The screening, for the colours; null = every ray grey. */
  result: WaveAssessment | null;
  width?: number;
  height?: number;
  maxZoom?: number;
  /** A close-up: rays longer than this are drawn only up to it, m. */
  clipRadius?: number;
}

/**
 * The figure for a map lookup of the fetches: the largest zoom (≤ maxZoom) at which every ray end
 * fits inside the image with a margin, the tiles under the image, and the rays in image pixels.
 */
export function waveMapPlan(input: WaveMapInput): WaveMapPlan {
  const { autoFetch: af, result } = input;
  const width = input.width ?? 1200;
  const height = input.height ?? 780;
  const maxZoom = input.maxZoom ?? 16;
  const origin = af.position;
  const clip = input.clipRadius ?? Infinity;
  const ends = af.distances.map((dist, i) => {
    const d = Math.min(dist, clip);
    const b = (i * af.stepDeg * Math.PI) / 180;
    return localToLatLon(origin, { x: d * Math.sin(b), y: d * Math.cos(b) });
  });
  const statusOf = (k: number): RayStatus => result?.sectors.find((s) => s.sector === k)?.status ?? 'unknown';
  const sectorOf = (bearing: number) => Math.round((((bearing % 360) + 360) % 360) / WAVE_SECTOR_DEG) % WAVE_SECTORS.length;
  const longest = sectorFetches(af.distances, af.radius, af.stepDeg);

  // Zoom: the largest at which the rays fit inside 84 % of the image.
  let zoom = 1;
  for (let z = maxZoom; z >= 1; z--) {
    const pts = [worldPixel(origin.lat, origin.lon, z), ...ends.map((e) => worldPixel(e.lat, e.lon, z))];
    const w = Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x));
    const h = Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y));
    if (w <= width * 0.84 && h <= height * 0.84) {
      zoom = z;
      break;
    }
  }
  const pts = [worldPixel(origin.lat, origin.lon, zoom), ...ends.map((e) => worldPixel(e.lat, e.lon, zoom))];
  const midX = (Math.max(...pts.map((p) => p.x)) + Math.min(...pts.map((p) => p.x))) / 2;
  const midY = (Math.max(...pts.map((p) => p.y)) + Math.min(...pts.map((p) => p.y))) / 2;
  const left = midX - width / 2;
  const top = midY - height / 2;
  const toImage = (p: { x: number; y: number }) => ({ x: p.x - left, y: p.y - top });

  const tiles: WaveMapPlan['tiles'] = [];
  const n = 2 ** zoom;
  for (let ty = Math.floor(top / TILE_PIXELS); ty <= Math.floor((top + height) / TILE_PIXELS); ty++) {
    for (let tx = Math.floor(left / TILE_PIXELS); tx <= Math.floor((left + width) / TILE_PIXELS); tx++) {
      if (ty < 0 || ty >= n || tiles.length >= MAX_FIGURE_TILES) continue;
      tiles.push({ z: zoom, x: ((tx % n) + n) % n, y: ty, left: tx * TILE_PIXELS - left, top: ty * TILE_PIXELS - top });
    }
  }

  const rays: WaveMapRay[] = ends.map((e, i) => {
    const bearing = i * af.stepDeg;
    const k = sectorOf(bearing);
    const best = longest[k]!;
    const main = best.fetch > 0 && Math.abs(best.bearing - bearing) < 1e-9 && Math.abs(best.fetch - af.distances[i]!) < 1e-9;
    return {
      to: toImage(worldPixel(e.lat, e.lon, zoom)),
      status: statusOf(k),
      main,
      open: af.distances[i]! >= af.radius - 1e-6,
      clipped: af.distances[i]! > clip + 1e-6,
      ...(main ? { sector: WAVE_SECTORS[k]!, fetch: best.fetch } : {}),
    };
  });

  // Scale bar: the round length closest to a fifth of the image width.
  const metresPerPixel = (Math.cos((origin.lat * Math.PI) / 180) * 2 * Math.PI * WGS84_A) / (TILE_PIXELS * n);
  const want = (width / 5) * metresPerPixel;
  const metres = ROUND.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
  return { width, height, zoom, tiles, centre: toImage(worldPixel(origin.lat, origin.lon, zoom)), rays, scale: { metres, pixels: metres / metresPerPixel } };
}

/**
 * U37: the radius of a close-up figure, m, or null when the overview already shows the short
 * fetches well: when the longest ray is over 2.5 times the longest sector fetch that met a shore,
 * the close-up reaches 1.3 times that fetch (at least 300 m).
 */
export function closeUpRadius(af: AutoFetch): number | null {
  const fetches = sectorFetches(af.distances, af.radius, af.stepDeg);
  const closed = fetches.filter((x) => !x.open && x.fetch > 0).map((x) => x.fetch);
  if (closed.length === 0) return null;
  const longestClosed = Math.max(...closed);
  const longest = Math.max(...af.distances);
  return longest > 2.5 * longestClosed ? Math.max(300, 1.3 * longestClosed) : null;
}

export const RAY_COLOURS: Record<RayStatus, string> = { exceeds: '#dc2626', ok: '#059669', unknown: '#475569' };

export interface WaveMapText {
  /** Label of a main ray, e.g. "NE · 1,902.4 m". */
  rayLabel: (sector: string, fetch: number, open: boolean) => string;
  scaleLabel: (metres: number) => string;
  legend: { exceeds: string; ok: string; unknown: string; site: string };
  attribution: string;
}

export const loadTile = (url: string, timeoutMs: number): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), timeoutMs);
    image.onload = () => {
      clearTimeout(timer);
      resolve(image);
    };
    image.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    image.src = url;
  });

/**
 * Draws the plan on a canvas: tiles (each waits at most `timeoutMs`; missing tiles leave the water
 * colour), a light veil so that the rays stand out, the rays, labels, north arrow, scale bar,
 * legend and attribution. PNG data URL; null where no canvas is available.
 */
export async function renderWaveMap(plan: WaveMapPlan, text: WaveMapText, tileUrl: (tile: { z: number; x: number; y: number }) => string, timeoutMs = 8000): Promise<string | null> {
  const canvas = document.createElement('canvas');
  canvas.width = plan.width;
  canvas.height = plan.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const images = await Promise.all(plan.tiles.map((t) => loadTile(tileUrl(t), timeoutMs)));
  const draw = (withTiles: boolean) => {
    ctx.fillStyle = '#dbeafe';
    ctx.fillRect(0, 0, plan.width, plan.height);
    if (withTiles) plan.tiles.forEach((t, i) => images[i] && ctx.drawImage(images[i]!, t.left, t.top, TILE_PIXELS, TILE_PIXELS));
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, 0, plan.width, plan.height);
    drawOverlay(ctx, plan, text);
  };
  draw(true);
  try {
    return canvas.toDataURL('image/png');
  } catch {
    // A tile without CORS headers taints the canvas: the figure without the map.
    draw(false);
    return canvas.toDataURL('image/png');
  }
}

function drawOverlay(ctx: CanvasRenderingContext2D, plan: WaveMapPlan, text: WaveMapText): void {
  const { centre } = plan;
  ctx.lineCap = 'round';
  // Thin rays first, then the sectors' longest rays with a white halo.
  for (const r of plan.rays.filter((x) => !x.main)) {
    ctx.strokeStyle = RAY_COLOURS[r.status];
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.6;
    ctx.setLineDash(r.open || r.clipped ? [6, 5] : []);
    ctx.beginPath();
    ctx.moveTo(centre.x, centre.y);
    ctx.lineTo(r.to.x, r.to.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const r of plan.rays.filter((x) => x.main)) {
    for (const [colour, w] of [
      ['#ffffff', 7],
      [RAY_COLOURS[r.status], 3.5],
    ] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = w;
      ctx.setLineDash(r.open || r.clipped ? [10, 6] : []);
      ctx.beginPath();
      ctx.moveTo(centre.x, centre.y);
      ctx.lineTo(r.to.x, r.to.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.fillStyle = RAY_COLOURS[r.status];
    ctx.beginPath();
    ctx.arc(r.to.x, r.to.y, 5, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.setLineDash([]);
  // Labels of the main rays: along the ray's bearing beyond its end, moved further out until they
  // overlap neither another label nor the site, kept inside the image; a leader line when moved.
  ctx.font = '600 17px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  const placed = placeLabels(
    plan,
    plan.rays.filter((x) => x.main && x.sector !== undefined).map((r) => ({ ray: r, text: text.rayLabel(r.sector!, r.fetch!, r.open), width: ctx.measureText(text.rayLabel(r.sector!, r.fetch!, r.open)).width + 14 })),
  );
  for (const { ray: r, text: label, box } of placed) {
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    if (Math.hypot(cx - r.to.x, cy - r.to.y) > 30) {
      ctx.strokeStyle = RAY_COLOURS[r.status];
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(r.to.x, r.to.y);
      ctx.lineTo(cx, cy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.strokeStyle = RAY_COLOURS[r.status];
    ctx.lineWidth = 2;
    roundRect(ctx, box.x, box.y, box.w, box.h, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.fillText(label, box.x + 7, box.y + box.h / 2 + 1);
  }
  // The site.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, 9, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, 6, 0, 2 * Math.PI);
  ctx.fill();
  // North arrow, top right.
  const nx = plan.width - 40;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  roundRect(ctx, nx - 22, 12, 44, 62, 6);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(nx, 20);
  ctx.lineTo(nx + 10, 48);
  ctx.lineTo(nx, 42);
  ctx.lineTo(nx - 10, 48);
  ctx.closePath();
  ctx.fill();
  ctx.font = '700 16px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', nx, 62);
  ctx.textAlign = 'left';
  // Scale bar, bottom left.
  const sx = 18;
  const sy = plan.height - 30;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  roundRect(ctx, sx - 8, sy - 28, plan.scale.pixels + 16, 44, 6);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(sx, sy, plan.scale.pixels / 2, 6);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(sx, sy, plan.scale.pixels, 6);
  ctx.font = '500 14px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  ctx.fillText(text.scaleLabel(plan.scale.metres), sx, sy - 12);
  // Legend, bottom right, above the attribution.
  const items: [string, string][] = [
    [RAY_COLOURS.exceeds, text.legend.exceeds],
    [RAY_COLOURS.ok, text.legend.ok],
    [RAY_COLOURS.unknown, text.legend.unknown],
  ];
  ctx.font = '500 14px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  const lw = Math.max(...items.map(([, l]) => ctx.measureText(l).width)) + 46;
  const lx = plan.width - lw - 12;
  const ly = plan.height - 32 - items.length * 22;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  roundRect(ctx, lx, ly - 8, lw, items.length * 22 + 10, 6);
  ctx.fill();
  items.forEach(([colour, label], i) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(lx + 8, ly + 6 + i * 22);
    ctx.lineTo(lx + 32, ly + 6 + i * 22);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.fillText(label, lx + 38, ly + 7 + i * 22);
  });
  // Attribution, bottom right.
  ctx.font = '400 12px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  const aw = ctx.measureText(text.attribution).width + 10;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(plan.width - aw, plan.height - 18, aw, 18);
  ctx.fillStyle = '#334155';
  ctx.fillText(text.attribution, plan.width - aw + 5, plan.height - 8);
}

type Box = { x: number; y: number; w: number; h: number };
const overlaps = (a: Box, b: Box, pad = 4) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

/**
 * U37: label boxes of the main rays, each on its ray's bearing at least 70 px from the site and
 * beyond the ray's end, pushed outwards in 10 px steps (and then sideways) until it overlaps no other
 * label and not the site; kept inside the image above the scale bar and legend.
 */
export function placeLabels<T extends { ray: WaveMapRay; width: number }>(plan: WaveMapPlan, labels: T[]): (T & { box: Box })[] {
  const h = 26;
  const site: Box = { x: plan.centre.x - 14, y: plan.centre.y - 14, w: 28, h: 28 };
  const out: (T & { box: Box })[] = [];
  const inside = (b: Box): Box => ({ ...b, x: Math.min(Math.max(6, b.x), plan.width - b.w - 6), y: Math.min(Math.max(6, b.y), plan.height - b.h - 60) });
  // Longest rays first: they have the most room.
  const order = [...labels].sort((a, b) => Math.hypot(b.ray.to.x - plan.centre.x, b.ray.to.y - plan.centre.y) - Math.hypot(a.ray.to.x - plan.centre.x, a.ray.to.y - plan.centre.y));
  for (const l of order) {
    const dx = l.ray.to.x - plan.centre.x;
    const dy = l.ray.to.y - plan.centre.y;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    let box: Box | null = null;
    for (let step = 0; step < 60 && !box; step++) {
      const r = Math.max(70, d + 24) + step * 10;
      for (const side of [0, 1, -1]) {
        const cx = plan.centre.x + ux * r - uy * side * (h + 6) * Math.ceil(step / 6);
        const cy = plan.centre.y + uy * r + ux * side * (h + 6) * Math.ceil(step / 6);
        const b = inside({ x: cx - l.width / 2, y: cy - h / 2, w: l.width, h });
        if (!overlaps(b, site) && out.every((o) => !overlaps(b, o.box))) {
          box = b;
          break;
        }
      }
    }
    out.push({ ...l, box: box ?? inside({ x: l.ray.to.x - l.width / 2, y: l.ray.to.y - h / 2, w: l.width, h }) });
  }
  return out;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
