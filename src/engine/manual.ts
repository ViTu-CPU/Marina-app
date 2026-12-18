/**
 * Manual design, phase 1 (DECISIONS D73): an empty alternative the user draws piers into, and the
 * snapping of a pier while it is drawn: its shore end to a shoreline or the outer edge of an access
 * pontoon, its direction square to that edge or in 5° steps, its length to a combination of the
 * modules of the pier series. Pure functions.
 */
import { add, distance, dot, length as norm, pointInRing, roundVec, scale, sub } from './geometry';
import { evaluateLayout } from './layout';
import type { BoatClass, Layout, Params, Site, Vec2 } from './model';
import { combinationLength, combinations, pierModules } from './modules';
import { accessPontoonsOf, shorelinesOf, type PreparedSite } from './site';

/** The strategy name of an alternative the user draws by hand; kept when the layouts are generated again. */
export const MANUAL_STRATEGY = 'Manual';
/** Directions are rounded to this step from the edge's square, degrees (owner's proposal, 2026-12-03). */
export const ANGLE_STEP_DEG = 5;
/** A direction this close to a preferred one (square to the edge, along another pier) takes it, degrees. */
export const ANGLE_SNAP_DEG = 2.5;
/** Without module lengths a drawn pier is rounded to this, m. */
export const FREE_LENGTH_STEP = 0.1;

/** True for an alternative drawn by hand (D73). */
export const isManual = (layout: Pick<Layout, 'strategy'>): boolean => layout.strategy === MANUAL_STRATEGY;

/** An alternative without piers, evaluated against the site so that its issues and stats are those of the empty layout. */
export function emptyManualLayout(id: string, name: string, prepared: PreparedSite, classes: BoatClass[], params: Params): Layout {
  return evaluateLayout({ id, name, strategy: MANUAL_STRATEGY, piers: [], fingers: [], berths: [], modified: true }, prepared, classes, params);
}

/** The id and name of the next manual alternative: M1 "Manual 1", M2 … */
export function nextManualId(layouts: readonly Pick<Layout, 'id'>[]): { id: string; name: string } {
  let n = 1;
  while (layouts.some((l) => l.id === `M${n}`)) n++;
  return { id: `M${n}`, name: `${MANUAL_STRATEGY} ${n}` };
}

export interface PierStartSnap {
  point: Vec2;
  /** Unit vector square to the edge, into the water: the pier's natural direction; null when not on an edge. */
  normal: Vec2 | null;
  kind: 'shore' | 'access' | 'none';
  /** Id of the access pontoon whose edge it is on. */
  accessId?: string;
}

const unit = (v: Vec2): Vec2 => {
  const l = norm(v);
  return l > 0 ? scale(v, 1 / l) : { x: 0, y: 0 };
};
const leftOf = (v: Vec2): Vec2 => ({ x: -v.y, y: v.x });

function nearestOnSegment(p: Vec2, a: Vec2, b: Vec2): { point: Vec2; d: number } {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  const t = l2 > 0 ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2)) : 0;
  const point = add(a, scale(ab, t));
  return { point, d: distance(p, point) };
}

/**
 * The shore end of a pier being drawn: the nearest point within `tolerance` m on a shoreline or on
 * the long edge of an access pontoon facing away from its centreline, with the direction square to
 * it. On a shoreline that direction points into the water area (or away from land when there is no
 * water area yet). Otherwise the cursor itself.
 */
export function snapPierStart(cursor: Vec2, site: Site, tolerance: number): PierStartSnap {
  let best: PierStartSnap = { point: cursor, normal: null, kind: 'none' };
  let bestD = tolerance;
  for (const line of shorelinesOf(site)) {
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i]!;
      const b = line[i + 1]!;
      const near = nearestOnSegment(cursor, a, b);
      if (near.d > bestD) continue;
      let normal = unit(leftOf(sub(b, a)));
      if (site.water.length >= 3) {
        const probe = add(near.point, scale(normal, 1));
        if (!pointInRing(probe, site.water)) normal = scale(normal, -1);
      } else if (dot(normal, sub(cursor, near.point)) < 0) normal = scale(normal, -1);
      best = { point: roundVec(near.point), normal, kind: 'shore' };
      bestD = near.d;
    }
  }
  for (const p of accessPontoonsOf(site)) {
    const along = unit(sub(p.end, p.start));
    for (const side of [1, -1]) {
      const n = scale(leftOf(along), side);
      const a = add(p.start, scale(n, p.width / 2));
      const b = add(p.end, scale(n, p.width / 2));
      const near = nearestOnSegment(cursor, a, b);
      if (near.d > bestD) continue;
      best = { point: roundVec(near.point), normal: n, kind: 'access', accessId: p.id };
      bestD = near.d;
    }
  }
  return best;
}

/** Signed angle from `a` to `b`, radians (counter-clockwise positive). */
const angleBetween = (a: Vec2, b: Vec2): number => Math.atan2(a.x * b.y - a.y * b.x, dot(a, b));
const rotate = (v: Vec2, rad: number): Vec2 => ({ x: v.x * Math.cos(rad) - v.y * Math.sin(rad), y: v.x * Math.sin(rad) + v.y * Math.cos(rad) });

/**
 * Pier lengths that are sums of the series' modules up to `max` m (at most two modules shorter than
 * the longest, as the generator builds them, D44), ascending and unique to 1 cm.
 */
export function moduleLengthOptions(moduleLengths: readonly number[], max: number): number[] {
  const sums = combinations(moduleLengths, max).map(combinationLength);
  return [...new Set(sums.map((s) => Math.round(s * 100) / 100))].sort((a, b) => a - b);
}

export interface PierEndSnap {
  end: Vec2;
  /** Pier length, m. */
  length: number;
  /** The modules it is built from, longest first (empty without module lengths). */
  modules: number[];
  /** Angle from the square of the start edge, degrees (positive counter-clockwise); null when the start is on no edge. */
  angleDeg: number | null;
  /** True when the direction is that of an existing pier. */
  parallel: boolean;
}

export interface PierEndOptions {
  /** Module lengths of the pier series; empty = free length. */
  moduleLengths: readonly number[];
  /** Square to the start edge (from snapPierStart); null = the absolute direction is rounded. */
  normal: Vec2 | null;
  /** Directions of the existing piers (start → end), to draw parallel to them. */
  directions?: readonly Vec2[];
  /** Upper bound of the lengths offered, m (default 300). */
  maxLength?: number;
}

/**
 * The outer end of a pier drawn from `start` towards `cursor`: the direction snaps to the edge's
 * square or an existing pier's direction within ANGLE_SNAP_DEG, else to ANGLE_STEP_DEG steps from
 * the square (from east without an edge); the length is the module combination nearest to the
 * cursor's distance along that direction (at least the shortest module), or rounded to 0.1 m
 * without modules. Null when the cursor is on the start.
 */
export function snapPierEnd(start: Vec2, cursor: Vec2, o: PierEndOptions): PierEndSnap | null {
  const raw = sub(cursor, start);
  if (norm(raw) < 1e-6) return null;
  const dir0 = unit(raw);
  const base = o.normal ?? { x: 1, y: 0 };
  const step = (ANGLE_STEP_DEG * Math.PI) / 180;
  const snapTol = (ANGLE_SNAP_DEG * Math.PI) / 180;
  let dir = rotate(base, Math.round(angleBetween(base, dir0) / step) * step);
  let parallel = false;
  const preferred = [...(o.normal ? [o.normal] : []), ...(o.directions ?? []).map(unit)];
  let bestTol = snapTol;
  for (const p of preferred) {
    const a = Math.abs(angleBetween(p, dir0));
    if (a <= bestTol) {
      dir = p;
      bestTol = a;
      parallel = p !== o.normal;
    }
  }
  const along = Math.max(0, dot(raw, dir));
  let len: number;
  if (o.moduleLengths.length === 0) len = Math.max(1, Math.round(along / FREE_LENGTH_STEP) * FREE_LENGTH_STEP);
  else {
    const options = moduleLengthOptions(o.moduleLengths, Math.max(o.maxLength ?? 300, along + Math.max(...o.moduleLengths)));
    len = options.reduce((b, x) => (Math.abs(x - along) < Math.abs(b - along) ? x : b), options[0]!);
  }
  return {
    end: roundVec(add(start, scale(dir, len))),
    length: len,
    modules: pierModules(len, o.moduleLengths),
    angleDeg: o.normal ? Math.round((angleBetween(o.normal, dir) * 180) / Math.PI * 10) / 10 : null,
    parallel,
  };
}
