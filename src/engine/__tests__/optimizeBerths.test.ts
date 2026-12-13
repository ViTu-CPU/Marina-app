/**
 * D74: berth arrangements for piers the user has drawn (manual design, phase 3).
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_BOAT_CLASSES, DEFAULT_OBJECTIVE, DEFAULT_PARAMS } from '../defaults';
import { emptyManualLayout } from '../manual';
import type { Layout, MainPier, Site } from '../model';
import { fillByRule, optimizeBerths, type BerthPlan } from '../optimizeBerths';
import { prepareSite } from '../site';

const site: Site = {
  water: [{ x: -100, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 200 }, { x: -100, y: 200 }],
  shoreline: [{ x: -100, y: 0 }, { x: 200, y: 0 }],
  entrance: { a: { x: -100, y: 200 }, b: { x: 200, y: 200 } },
  obstacles: [],
  zones: [],
};
const prepared = prepareSite(site, DEFAULT_PARAMS);
const ctx = { prepared, classes: DEFAULT_BOAT_CLASSES, params: DEFAULT_PARAMS };
const pier = (id: string, x: number): MainPier => ({ id, start: { x, y: 0 }, end: { x, y: 59.7 }, width: 2.7, locked: false, origin: 'manual' });
/** Two drawn piers 59.7 m long (3 × 19.9 m), `gap` m apart centre to centre. */
const drawn = (gap: number): Layout => ({ ...emptyManualLayout('M1', 'Manual 1', prepared, DEFAULT_BOAT_CLASSES, DEFAULT_PARAMS), piers: [pier('P1', 0), pier('P2', gap)] });
const plans = (gap: number) => optimizeBerths(drawn(gap), ctx, DEFAULT_OBJECTIVE, (i) => `M${i + 2}`, (rule) => `Manual 1 · ${rule}`);
const lengthOf = new Map(DEFAULT_BOAT_CLASSES.map((c) => [c.id, c.length]));
const metres = (l: Pick<Layout, 'berths'>) => l.berths.reduce((m, b) => m + lengthOf.get(b.boatClassId)!, 0);
const onSide = (l: Pick<Layout, 'berths'>, pierId: string, side: 'left' | 'right') => l.berths.filter((b) => b.pierId === pierId && b.side === side);
const rule = (ps: BerthPlan[], r: BerthPlan['rule']) => ps.find((p) => p.rule === r);

describe('optimizing the berths of drawn piers (D74)', () => {
  it('keeps the piers, fills only them, and every alternative meets the constraints', () => {
    for (const gap of [30, 45, 70]) {
      for (const p of plans(gap)) {
        expect(p.layout.piers).toEqual(drawn(gap).piers);
        expect(p.layout.berths.every((b) => ['P1', 'P2'].includes(b.pierId))).toBe(true);
        expect(p.layout.feasibility, `${gap} ${p.rule}`).toBe('operationalOK');
        expect(p.layout.strategy).toBe('Manual');
      }
    }
  });

  it('ids and names from the caller, ranked by the objective (max capacity: more berths first)', () => {
    const ps = plans(45);
    expect(ps.map((p) => p.layout.name).sort()).toEqual(['Manual 1 · largestFitting', 'Manual 1 · mostBoatMetres']);
    expect(ps[0]!.layout.stats.totalBerths).toBeGreaterThanOrEqual(ps[1]!.layout.stats.totalBerths);
  });

  it('open water on both sides: every side takes the whole mix up to 12 m; the two rules agree (one alternative)', () => {
    const ps = plans(70);
    expect(ps).toHaveLength(1);
    for (const id of ['P1', 'P2']) for (const side of ['left', 'right'] as const) expect(onSide(ps[0]!.layout, id, side).some((b) => b.boatClassId === 'c12')).toBe(true);
  });

  it('a narrow gap: the largest class that fits leaves the facing side empty; most boat metres shares the gap with smaller boats', () => {
    const ps = plans(30);
    const largest = rule(ps, 'largestFitting')!.layout;
    const most = rule(ps, 'mostBoatMetres')!.layout;
    expect(onSide(largest, 'P2', 'left')).toEqual([]);
    expect(onSide(most, 'P1', 'right').length).toBeGreaterThan(0);
    expect(onSide(most, 'P2', 'left').length).toBeGreaterThan(0);
    // 7 m boats at most in the gap: 2 × slot + fairway 1.75 × 7 m fits in 27.3 m of water.
    expect([...onSide(most, 'P1', 'right'), ...onSide(most, 'P2', 'left')].every((b) => lengthOf.get(b.boatClassId)! <= 7)).toBe(true);
    expect(metres(most)).toBeGreaterThan(metres(largest));
  });

  it('most boat metres is at least as many metres as the largest class that fits', () => {
    for (const gap of [30, 45, 70]) expect(metres(fillByRule(drawn(gap), 'mostBoatMetres', ctx))).toBeGreaterThanOrEqual(metres(fillByRule(drawn(gap), 'largestFitting', ctx)));
  });
});
