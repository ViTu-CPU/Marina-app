/**
 * U39: the drawings of the layout report as vector SVG, drawn from the layout's geometry rather
 * than captured from the screen: the layout plan (piers with their ids and lengths, the spacing of
 * neighbouring piers, boats in their class colours, fingers by kind, fairways, site, legend, scale bar,
 * north arrow) and the anchoring plan (chains and anchors by kind). Local metres, north up.
 */
import type { AnchorLine, FingerPile } from '../../engine/anchoring';
import type { EquipmentItem, EquipmentKind } from '../../engine/equipment';
import { breakwaterProductOf, breakwatersOf } from '../../engine/breakwater';
import { distance } from '../../engine/geometry';
import type { BoatClass, Layout, MainPier, Site, Vec2 } from '../../engine/model';
import { accessPontoonsOf, pierPolygon, shorelinesOf } from '../../engine/site';
import { translate, type Language, type StringKey } from '../../i18n';
import { formatCount, formatLength } from '../format';
import { esc } from './htmlDoc';

const COLOUR = {
  water: '#e0f2fe',
  waterEdge: '#0284c7',
  shore: '#15803d',
  entrance: '#ea580c',
  obstacle: '#334155',
  zone: '#fecaca',
  pier: '#374151',
  finger: '#9ca3af',
  boom: '#0f766e',
  fairway: '#bae6fd',
  dim: '#0f172a',
  chainBlock: '#1d4ed8',
  chainPile: '#dc2626',
  chainWall: '#ea580c',
};

interface Frame {
  /** Drawing units per metre. */
  k: number;
  x: (p: Vec2) => number;
  y: (p: Vec2) => number;
  width: number;
  height: number;
}

/** Fits the points into `width` (plus margins), north up. */
function frameFor(points: Vec2[], width: number, margin: { left: number; right: number; top: number; bottom: number }, maxHeight: number): Frame {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  const k = Math.min((width - margin.left - margin.right) / w, (maxHeight - margin.top - margin.bottom) / h);
  return {
    k,
    x: (p) => margin.left + (p.x - minX) * k,
    y: (p) => margin.top + (maxY - p.y) * k,
    width,
    height: margin.top + margin.bottom + h * k,
  };
}

const n1 = (v: number) => v.toFixed(1);
const pts = (f: Frame, poly: readonly Vec2[]) => poly.map((p) => `${n1(f.x(p))},${n1(f.y(p))}`).join(' ');
const polygon = (f: Frame, poly: readonly Vec2[], attrs: string) => (poly.length >= 3 ? `<polygon points="${pts(f, poly)}" ${attrs}/>` : '');
const polyline = (f: Frame, line: readonly Vec2[], attrs: string) => (line.length >= 2 ? `<polyline points="${pts(f, line)}" fill="none" ${attrs}/>` : '');

/** All points of the site and the layout, for the extent of a drawing. */
function extent(site: Site, layout: Pick<Layout, 'piers' | 'fingers' | 'berths'>, extra: Vec2[] = []): Vec2[] {
  const out: Vec2[] = [...site.water, ...extra];
  for (const p of layout.piers) out.push(p.start, p.end);
  for (const b of layout.berths) if (!b.removed) out.push(...b.slot);
  for (const a of accessPontoonsOf(site)) out.push(a.start, a.end);
  if (out.length === 0) out.push({ x: 0, y: 0 }, { x: 10, y: 10 });
  return out;
}

/** Site under a drawing: water, zones, obstacles, shorelines, entrance, breakwaters, access pontoons. */
function siteParts(f: Frame, site: Site): string[] {
  const out: string[] = [];
  out.push(polygon(f, site.water, `fill="${COLOUR.water}" stroke="${COLOUR.waterEdge}" stroke-width="1.2"`));
  for (const z of site.zones) out.push(polygon(f, z.shape, `fill="${COLOUR.zone}" fill-opacity="0.6" stroke="#dc2626" stroke-width="0.8" stroke-dasharray="4 3"`));
  for (const o of site.obstacles) out.push(polygon(f, o.shape, `fill="${COLOUR.obstacle}"`));
  for (const line of shorelinesOf(site)) out.push(polyline(f, line, `stroke="${COLOUR.shore}" stroke-width="3.5" stroke-linecap="round"`));
  if (distance(site.entrance.a, site.entrance.b) > 0) out.push(polyline(f, [site.entrance.a, site.entrance.b], `stroke="${COLOUR.entrance}" stroke-width="4"`));
  for (const b of breakwatersOf(site)) out.push(polygon(f, pierPolygon(b.start, b.end, breakwaterProductOf(b).width), `fill="#1e293b"`));
  for (const a of accessPontoonsOf(site)) out.push(polygon(f, pierPolygon(a.start, a.end, a.width), `fill="${COLOUR.pier}"`));
  return out;
}

/** Scale bar (a round length near a sixth of the drawing) and north arrow. */
function furniture(f: Frame, language: Language): string[] {
  const want = f.width / 6 / f.k;
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
  const metres = steps.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
  const len = metres * f.k;
  const y = f.height - 14;
  return [
    `<rect x="12" y="${n1(y)}" width="${n1(len / 2)}" height="5" fill="#0f172a"/><rect x="12" y="${n1(y)}" width="${n1(len)}" height="5" fill="none" stroke="#0f172a"/>`,
    `<text x="12" y="${n1(y - 4)}" font-size="10" fill="#0f172a">${esc(`${formatLength(metres, language)} m`)}</text>`,
    `<g transform="translate(${n1(f.width - 22)},10)"><path d="M0,0 L7,20 L0,15 L-7,20 Z" fill="#0f172a"/><text x="0" y="32" font-size="11" font-weight="700" text-anchor="middle" fill="#0f172a">N</text></g>`,
  ];
}

/** Along-pier unit vector and its left normal. */
const axes = (p: MainPier) => {
  const l = distance(p.start, p.end) || 1;
  const u = { x: (p.end.x - p.start.x) / l, y: (p.end.y - p.start.y) / l };
  return { u, n: { x: -u.y, y: u.x }, l };
};

/**
 * Spacings of neighbouring parallel piers (centreline to centreline) where their lengths overlap,
 * measured near the shorter head: [from, to, metres].
 */
export function pierSpacings(piers: readonly MainPier[]): [Vec2, Vec2, number][] {
  const out: [Vec2, Vec2, number][] = [];
  const groups = new Map<number, MainPier[]>();
  for (const p of piers) {
    const { u } = axes(p);
    const key = Math.round(((Math.atan2(u.y, u.x) * 180) / Math.PI + 360) % 180);
    const g = [...groups.keys()].find((k) => Math.abs(k - key) <= 1 || Math.abs(k - key) >= 179);
    groups.set(g ?? key, [...(groups.get(g ?? key) ?? []), p]);
  }
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const { u, n } = axes(g[0]!);
    const off = (p: Vec2) => p.x * n.x + p.y * n.y;
    const along = (p: Vec2) => p.x * u.x + p.y * u.y;
    const sorted = [...g].sort((a, b) => off(a.start) - off(b.start));
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1]!;
      const b = sorted[i]!;
      const [a0, a1] = [along(a.start), along(a.end)].sort((x, y) => x - y) as [number, number];
      const [b0, b1] = [along(b.start), along(b.end)].sort((x, y) => x - y) as [number, number];
      const lo = Math.max(a0, b0);
      const hi = Math.min(a1, b1);
      if (hi - lo < 1) continue;
      const s = hi - Math.min(8, (hi - lo) / 4);
      const at = (p: MainPier) => {
        const o = off(p.start);
        return { x: u.x * s + n.x * o, y: u.y * s + n.y * o };
      };
      out.push([at(a), at(b), Math.abs(off(b.start) - off(a.start))]);
    }
  }
  return out;
}

export interface PlanInput {
  site: Site;
  layout: Pick<Layout, 'piers' | 'fingers' | 'berths' | 'fairways'>;
  classes: readonly BoatClass[];
  /** Required fairway width of the layout's rows, m, for the legend; null = not shown. */
  fairwayWidth: number | null;
  language: Language;
  width?: number;
}

/** U39: the layout plan. */
export function layoutPlanSvg(input: PlanInput): string {
  const { site, layout, classes, language } = input;
  const t = (key: StringKey) => translate(language, key);
  const width = input.width ?? 1000;
  const f = frameFor(extent(site, layout), width, { left: 14, right: 40, top: 46, bottom: 32 }, 900);
  const out: string[] = siteParts(f, site);
  for (const fw of layout.fairways) out.push(polygon(f, fw.shape, `fill="${COLOUR.fairway}" fill-opacity="0.45"`));
  const colour = new Map(classes.map((c) => [c.id, c.color]));
  for (const b of layout.berths) {
    if (b.removed) continue;
    out.push(polygon(f, b.slot, `fill="none" stroke="#94a3b8" stroke-width="0.4"`));
    out.push(polygon(f, b.boat, `fill="${colour.get(b.boatClassId) ?? '#64748b'}" stroke="#0f172a" stroke-width="0.3"`));
  }
  for (const fi of layout.fingers) out.push(polygon(f, fi.shape, `fill="${fi.kind === 'boom' ? COLOUR.boom : fi.kind === 'pontoon' ? COLOUR.pier : COLOUR.finger}"`));
  for (const p of layout.piers) out.push(polygon(f, pierPolygon(p.start, p.end, p.width), `fill="${COLOUR.pier}"`));
  // Pier spacings as dimension lines.
  for (const [a, b, m] of pierSpacings(layout.piers)) {
    const [x1, y1, x2, y2] = [f.x(a), f.y(a), f.x(b), f.y(b)];
    out.push(`<line x1="${n1(x1)}" y1="${n1(y1)}" x2="${n1(x2)}" y2="${n1(y2)}" stroke="${COLOUR.dim}" stroke-width="0.8" marker-start="url(#tick)" marker-end="url(#tick)"/>`);
    out.push(`<text x="${n1((x1 + x2) / 2)}" y="${n1((y1 + y2) / 2 - 3)}" font-size="9" text-anchor="middle" fill="${COLOUR.dim}" stroke="#fff" stroke-width="2.5" paint-order="stroke">${esc(`${formatLength(m, language)} m`)}</text>`);
  }
  // Pier ids and lengths beyond the heads.
  for (const p of layout.piers) {
    const { u, l } = axes(p);
    const at = { x: p.end.x + u.x * 4, y: p.end.y + u.y * 4 };
    const label = `${p.id} · ${formatLength(l, language)} m`;
    // Kept inside the drawing: about 5.6 units per character at font size 10.
    const half = (label.length * 5.6) / 2;
    const lx = Math.min(Math.max(f.x(at), half + 4), width - half - 4);
    out.push(
      `<text x="${n1(lx)}" y="${n1(f.y(at))}" font-size="10" font-weight="700" text-anchor="middle" dominant-baseline="middle" fill="#0f172a" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(label)}</text>`,
    );
  }
  out.push(...furniture(f, language));
  // Legend above the drawing: boat classes with counts, then structures.
  const counts = new Map<string, number>();
  for (const b of layout.berths) if (!b.removed) counts.set(b.boatClassId, (counts.get(b.boatClassId) ?? 0) + 1);
  const items: [string, string][] = [
    ...classes.filter((c) => (counts.get(c.id) ?? 0) > 0).map((c): [string, string] => [c.color, `${c.name} (${formatCount(counts.get(c.id) ?? 0, language)})`]),
    [COLOUR.pier, t('plan.pier')],
    [COLOUR.finger, t('plan.finger')],
    ...(layout.fingers.some((x) => x.kind === 'boom') ? [[COLOUR.boom, t('plan.boom')] as [string, string]] : []),
    [COLOUR.fairway, input.fairwayWidth === null ? t('plan.fairway') : `${t('plan.fairway')} ≥ ${formatLength(input.fairwayWidth, language)} m`],
    [COLOUR.shore, t('plan.shore')],
    [COLOUR.entrance, t('plan.entrance')],
  ];
  let lx = 12;
  let ly = 12;
  for (const [c, label] of items) {
    const w = 22 + label.length * 5.6;
    if (lx + w > width - 40) {
      lx = 12;
      ly += 15;
    }
    out.push(`<rect x="${lx}" y="${ly}" width="11" height="9" fill="${c}" stroke="#334155" stroke-width="0.3"/><text x="${lx + 15}" y="${ly + 8}" font-size="9.5" fill="#0f172a">${esc(label)}</text>`);
    lx += w;
  }
  const defs = `<defs><marker id="tick" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="6" markerHeight="6" orient="auto"><path d="M3,0 L3,6" stroke="${COLOUR.dim}" stroke-width="1"/></marker></defs>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${n1(f.height)}" width="100%" role="img" aria-label="Layout plan" data-testid="layout-plan">${defs}${out.join('')}</svg>`;
}

export interface AnchoringPlanInput {
  site: Site;
  layout: Pick<Layout, 'piers' | 'fingers' | 'berths'>;
  lines: readonly AnchorLine[];
  /** D72: guide piles and finger end piles. */
  piles?: readonly FingerPile[];
  language: Language;
  width?: number;
}

/** U39: the anchoring plan: piers and fingers, the chains and anchors by kind, with counts in the legend. */
export function anchoringPlanSvg(input: AnchoringPlanInput): string {
  const { site, layout, lines, language } = input;
  const t = (key: StringKey) => translate(language, key);
  const width = input.width ?? 1000;
  const f = frameFor(extent(site, layout, lines.flatMap((l) => (l.tandem ? [l.fix, l.anchor, l.tandem] : [l.fix, l.anchor]))), width, { left: 14, right: 40, top: 34, bottom: 32 }, 900);
  const out: string[] = siteParts(f, site);
  for (const fi of layout.fingers) out.push(polygon(f, fi.shape, `fill="${COLOUR.finger}"`));
  for (const p of layout.piers) out.push(polygon(f, pierPolygon(p.start, p.end, p.width), `fill="${COLOUR.pier}"`));
  const kind = (l: AnchorLine) => (l.fixing === 'wall' ? 'wall' : l.status === 'PILE' ? 'pile' : l.status === 'INSUFFICIENT' ? 'short' : 'block');
  const col = { block: COLOUR.chainBlock, pile: COLOUR.chainPile, short: COLOUR.chainPile, wall: COLOUR.chainWall } as const;
  for (const l of lines) {
    const k = kind(l);
    const end = l.tandem ?? l.anchor;
    out.push(`<line x1="${n1(f.x(l.fix))}" y1="${n1(f.y(l.fix))}" x2="${n1(f.x(end))}" y2="${n1(f.y(end))}" stroke="${col[k]}" stroke-width="0.9" stroke-opacity="0.8"/>`);
    // D76: a tandem's second anchor further out along the chain.
    for (const at of l.tandem ? [l.anchor, l.tandem] : [l.anchor]) {
      const [x, y] = [f.x(at), f.y(at)];
      out.push(k === 'pile' ? `<circle cx="${n1(x)}" cy="${n1(y)}" r="2.6" fill="${col[k]}"/>` : `<rect x="${n1(x - 2.3)}" y="${n1(y - 2.3)}" width="4.6" height="4.6" fill="${col[k]}"/>`);
    }
  }
  // D72: guide piles holding pontoons instead of chains, and finger end piles.
  for (const pile of input.piles ?? []) out.push(`<circle cx="${n1(f.x(pile.at))}" cy="${n1(f.y(pile.at))}" r="3.2" fill="${pile.kind === 'guide' ? COLOUR.chainPile : COLOUR.pier}" stroke="#fff" stroke-width="0.8"/>`);
  out.push(...furniture(f, language));
  const count = (k: 'block' | 'pile' | 'short' | 'wall') => lines.filter((l) => kind(l) === k).length;
  const items: [string, string][] = [
    [col.block, `${t('plan.block')} (${formatCount(count('block'), language)})`],
    ...(count('short') > 0 ? [[col.short, `${t('plan.insufficient')} (${formatCount(count('short'), language)})`] as [string, string]] : []),
    [col.pile, `${t('plan.guidePile')} (${formatCount((input.piles ?? []).filter((x) => x.kind === 'guide').length + count('pile'), language)})`],
    [col.wall, `${t('plan.wall')} (${formatCount(count('wall'), language)})`],
  ];
  let lx = 12;
  for (const [c, label] of items) {
    out.push(`<rect x="${lx}" y="12" width="11" height="9" fill="${c}"/><text x="${lx + 15}" y="20" font-size="9.5" fill="#0f172a">${esc(label)}</text>`);
    lx += 26 + label.length * 5.6;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${n1(f.height)}" width="100%" role="img" aria-label="Anchoring plan" data-testid="anchoring-plan">${out.join('')}</svg>`;
}


export interface EquipmentPlanInput {
  site: Site;
  layout: Pick<Layout, 'piers' | 'fingers' | 'berths'>;
  items: readonly EquipmentItem[];
  language: Language;
  width?: number;
}

const EQUIPMENT = {
  ladder: { colour: '#dc2626', cls: 'eq-ladder', key: 'legend.ladder' },
  safetyPost: { colour: '#ea580c', cls: 'eq-post', key: 'legend.safetyPost' },
  pedestal: { colour: '#1d4ed8', cls: 'eq-pedestal', key: 'legend.pedestal' },
} as const satisfies Record<EquipmentKind, { colour: string; cls: string; key: StringKey }>;

/** U46: the equipment plan (D65): ladders as triangles, safety posts as squares, pedestals as circles, counts in the legend. */
export function equipmentPlanSvg(input: EquipmentPlanInput): string {
  const { site, layout, items, language } = input;
  const t = (key: StringKey) => translate(language, key);
  const width = input.width ?? 1000;
  const f = frameFor(extent(site, layout, items.map((x) => x.at)), width, { left: 14, right: 40, top: 34, bottom: 32 }, 900);
  const out: string[] = siteParts(f, site);
  for (const fi of layout.fingers) out.push(polygon(f, fi.shape, `fill="${COLOUR.finger}"`));
  for (const p of layout.piers) out.push(polygon(f, pierPolygon(p.start, p.end, p.width), `fill="${COLOUR.pier}"`));
  for (const item of items) {
    const { colour, cls } = EQUIPMENT[item.kind];
    const [x, y] = [f.x(item.at), f.y(item.at)];
    const attrs = `class="${cls}" fill="${colour}" stroke="#fff" stroke-width="0.8"`;
    if (item.kind === 'ladder') out.push(`<polygon ${attrs} points="${n1(x)},${n1(y - 4)} ${n1(x - 3.6)},${n1(y + 3)} ${n1(x + 3.6)},${n1(y + 3)}"/>`);
    else if (item.kind === 'safetyPost') out.push(`<rect ${attrs} x="${n1(x - 3)}" y="${n1(y - 3)}" width="6" height="6"/>`);
    else out.push(`<circle ${attrs} cx="${n1(x)}" cy="${n1(y)}" r="3.2"/>`);
  }
  out.push(...furniture(f, language));
  let lx = 12;
  for (const kind of Object.keys(EQUIPMENT) as EquipmentKind[]) {
    const label = `${t(EQUIPMENT[kind].key)} (${formatCount(items.filter((x) => x.kind === kind).length, language)})`;
    out.push(`<rect x="${lx}" y="12" width="11" height="9" fill="${EQUIPMENT[kind].colour}"/><text x="${lx + 15}" y="20" font-size="9.5" fill="#0f172a">${esc(label)}</text>`);
    lx += 26 + label.length * 5.6;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${n1(f.height)}" width="100%" role="img" aria-label="Equipment plan" data-testid="equipment-plan">${out.join('')}</svg>`;
}
