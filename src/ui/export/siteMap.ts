import type { Layout, Site } from '../../engine/model';
import { localToLatLon, TILE_PIXELS, WGS84_A, type GeoOrigin } from '../../state/geo';
import { loadTile, MAX_FIGURE_TILES, worldPixel } from './waveMap';

/**
 * U46: the site on a map for the layout report: the location on an area map (OpenStreetMap) and the
 * site over the City of Helsinki detailed plan. Web Mercator tiles as in the wave map (U17: only the
 * tiles under the image, at most MAX_FIGURE_TILES).
 */
type Pixel = { x: number; y: number };
type Tile = { z: number; x: number; y: number };

export interface SiteMapPlan {
  width: number;
  height: number;
  zoom: number;
  tiles: (Tile & { left: number; top: number })[];
  /** The site drawn on the map (needs the map origin): water area, pier and access pontoon centrelines. */
  outlines: { kind: 'water' | 'pier' | 'access'; points: Pixel[] }[];
  marker: Pixel;
  scale: { metres: number; pixels: number };
}

export interface SiteMapInput {
  position: { lat: number; lon: number };
  /** The map origin of the local metres; null = only the marker. */
  origin: GeoOrigin | null;
  site: Site;
  layout: Pick<Layout, 'piers'>;
  /** Ground width the image must show, m. */
  spanM: number;
  width?: number;
  height?: number;
  maxZoom?: number;
}

const ROUND = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];

const metresPerPixel = (lat: number, zoom: number) => (Math.cos((lat * Math.PI) / 180) * 2 * Math.PI * WGS84_A) / (TILE_PIXELS * 2 ** zoom);

export function siteMapPlan(input: SiteMapInput): SiteMapPlan {
  let width = input.width ?? 1000;
  let height = input.height ?? 700;
  // The tile limit bounds the image size: at most (⌈w/256⌉ + 1)(⌈h/256⌉ + 1) tiles lie under it.
  const tilesUnder = (w: number, h: number) => (Math.ceil(w / TILE_PIXELS) + 1) * (Math.ceil(h / TILE_PIXELS) + 1);
  while (tilesUnder(width, height) > MAX_FIGURE_TILES) {
    width = Math.floor(width * 0.9);
    height = Math.floor(height * 0.9);
  }
  const { position } = input;
  const maxZoom = input.maxZoom ?? 17;
  // The largest zoom at which the image is at least the span wide.
  let zoom = 1;
  for (let z = maxZoom; z >= 1; z--) {
    if (width * metresPerPixel(position.lat, z) >= input.spanM) {
      zoom = z;
      break;
    }
  }
  const centre = worldPixel(position.lat, position.lon, zoom);
  const left = centre.x - width / 2;
  const top = centre.y - height / 2;
  const toImage = (lat: number, lon: number): Pixel => {
    const p = worldPixel(lat, lon, zoom);
    return { x: p.x - left, y: p.y - top };
  };
  const n = 2 ** zoom;
  const tiles: SiteMapPlan['tiles'] = [];
  for (let ty = Math.floor(top / TILE_PIXELS); ty <= Math.floor((top + height) / TILE_PIXELS); ty++) {
    for (let tx = Math.floor(left / TILE_PIXELS); tx <= Math.floor((left + width) / TILE_PIXELS); tx++) {
      if (ty < 0 || ty >= n) continue;
      tiles.push({ z: zoom, x: ((tx % n) + n) % n, y: ty, left: tx * TILE_PIXELS - left, top: ty * TILE_PIXELS - top });
    }
  }
  const outlines: SiteMapPlan['outlines'] = [];
  const { origin } = input;
  if (origin) {
    const px = (p: { x: number; y: number }) => {
      const g = localToLatLon(origin, p);
      return toImage(g.lat, g.lon);
    };
    if (input.site.water.length >= 3) outlines.push({ kind: 'water', points: input.site.water.map(px) });
    for (const p of input.layout.piers) outlines.push({ kind: 'pier', points: [px(p.start), px(p.end)] });
    for (const a of input.site.accessPontoons ?? []) outlines.push({ kind: 'access', points: [px(a.start), px(a.end)] });
  }
  const mpp = metresPerPixel(position.lat, zoom);
  const want = (width / 5) * mpp;
  const metres = ROUND.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
  return { width, height, zoom, tiles, outlines, marker: toImage(position.lat, position.lon), scale: { metres, pixels: metres / mpp } };
}

/**
 * Draws the plan: the tiles of each layer in order (e.g. a base map, then the detailed plan), the site
 * outline, the marker, scale bar, north arrow and attribution. PNG data URL; null without a canvas or
 * when no tile of some layer loaded (its service did not answer).
 */
export async function renderSiteMap(plan: SiteMapPlan, layers: ((t: Tile) => string)[], attribution: string[], timeoutMs = 8000): Promise<string | null> {
  const canvas = document.createElement('canvas');
  canvas.width = plan.width;
  canvas.height = plan.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const images = await Promise.all(layers.map((url) => Promise.all(plan.tiles.map((t) => loadTile(url(t), timeoutMs)))));
  // A layer with no tile at all (the service did not answer): no figure, rather than one without it.
  if (images.length === 0 || images.some((layer) => layer.every((x) => x === null))) return null;
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, plan.width, plan.height);
  for (const layer of images) plan.tiles.forEach((t, i) => layer[i] && ctx.drawImage(layer[i]!, t.left, t.top, TILE_PIXELS, TILE_PIXELS));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const o of plan.outlines) {
    for (const [colour, w] of o.kind === 'water' ? ([['#ffffff', 5], ['#1d4ed8', 2.5]] as const) : ([['#ffffff', 6], ['#0f172a', 3]] as const)) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = w;
      ctx.beginPath();
      o.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      if (o.kind === 'water') ctx.closePath();
      ctx.stroke();
    }
  }
  if (plan.outlines.length === 0) {
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(plan.marker.x, plan.marker.y, 9, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  }
  // North arrow, top right.
  ctx.strokeStyle = '#0f172a';
  ctx.fillStyle = '#0f172a';
  ctx.lineWidth = 2;
  const nx = plan.width - 36;
  ctx.beginPath();
  ctx.moveTo(nx, 56);
  ctx.lineTo(nx, 22);
  ctx.moveTo(nx - 7, 32);
  ctx.lineTo(nx, 22);
  ctx.lineTo(nx + 7, 32);
  ctx.stroke();
  ctx.font = '700 15px system-ui, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', nx, 74);
  // Scale bar, bottom left.
  const y = plan.height - 26;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(10, y - 24, plan.scale.pixels + 20, 36);
  ctx.strokeStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(20, y - 4);
  ctx.lineTo(20, y + 2);
  ctx.lineTo(20 + plan.scale.pixels, y + 2);
  ctx.lineTo(20 + plan.scale.pixels, y - 4);
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.font = '600 13px system-ui, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${plan.scale.metres} m`, 20, y - 9);
  // Attribution, bottom right.
  ctx.font = '12px system-ui, Arial, sans-serif';
  ctx.textAlign = 'right';
  attribution.forEach((line, i) => {
    const ly = plan.height - 8 - (attribution.length - 1 - i) * 17;
    const w = ctx.measureText(line).width + 10;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(plan.width - w - 4, ly - 13, w, 17);
    ctx.fillStyle = '#0f172a';
    ctx.fillText(line, plan.width - 9, ly);
  });
  try {
    return canvas.toDataURL('image/png');
  } catch {
    // A tile without CORS headers taints the canvas.
    return null;
  }
}
