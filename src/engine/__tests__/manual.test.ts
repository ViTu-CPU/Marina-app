/**
 * D73: manual design, phase 1: the empty alternative and the snapping of a pier drawn by hand.
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_BOAT_CLASSES, DEFAULT_PARAMS } from '../defaults';
import { emptyManualLayout, isManual, MANUAL_STRATEGY, moduleLengthOptions, nextManualId, snapPierEnd, snapPierStart } from '../manual';
import type { Site } from '../model';
import { prepareSite } from '../site';

// Shore along y = 0, water to the north (y > 0); an access pontoon 3 m wide along y = 40.
const site: Site = {
  water: [{ x: -100, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 200 }, { x: -100, y: 200 }],
  shoreline: [{ x: -100, y: 0 }, { x: 100, y: 0 }],
  entrance: { a: { x: -100, y: 200 }, b: { x: 100, y: 200 } },
  obstacles: [],
  zones: [],
  accessPontoons: [{ id: 'access-1', start: { x: -50, y: 40 }, end: { x: 50, y: 40 }, width: 3 }],
};
const PREMIER = [19.9, 16.05, 12.2];

describe('empty manual alternative (D73)', () => {
  it('has no piers or berths, is marked manual and evaluated against the site', () => {
    const l = emptyManualLayout('M1', 'Manual 1', prepareSite(site, DEFAULT_PARAMS), DEFAULT_BOAT_CLASSES, DEFAULT_PARAMS);
    expect(l).toMatchObject({ id: 'M1', name: 'Manual 1', strategy: MANUAL_STRATEGY, piers: [], berths: [], fingers: [], modified: true });
    expect(l.stats.totalBerths).toBe(0);
    expect(isManual(l)).toBe(true);
  });

  it('takes the next free id', () => {
    expect(nextManualId([{ id: 'L1' }, { id: 'M1' }, { id: 'M3' }])).toEqual({ id: 'M2', name: 'Manual 2' });
  });
});

describe('snapping the shore end of a pier (D73)', () => {
  it('onto the shoreline, square into the water', () => {
    const s = snapPierStart({ x: 10.3, y: 0.8 }, site, 2);
    expect(s.kind).toBe('shore');
    expect(s.point).toEqual({ x: 10.3, y: 0 });
    expect(s.normal!.x).toBeCloseTo(0, 9);
    expect(s.normal!.y).toBeCloseTo(1, 9);
  });

  it('onto the outer edge of an access pontoon, away from its centreline', () => {
    const s = snapPierStart({ x: 5, y: 42 }, site, 2);
    expect(s).toMatchObject({ kind: 'access', accessId: 'access-1' });
    expect(s.point.y).toBeCloseTo(41.5, 9);
    expect(s.normal!.y).toBeCloseTo(1, 9);
    // The edge towards the shore faces the shore.
    const inner = snapPierStart({ x: 5, y: 38 }, site, 2);
    expect(inner.point.y).toBeCloseTo(38.5, 9);
    expect(inner.normal!.y).toBeCloseTo(-1, 9);
  });

  it('nowhere near an edge: the cursor itself', () => {
    expect(snapPierStart({ x: 0, y: 100 }, site, 2)).toEqual({ point: { x: 0, y: 100 }, normal: null, kind: 'none' });
  });
});

describe('snapping the length and direction (D73)', () => {
  const up = { x: 0, y: 1 };

  it('lengths are module combinations: 12.2, 16.05, 19.9, 24.4, … (Premier 2700)', () => {
    const opts = moduleLengthOptions(PREMIER, 60);
    expect(opts.slice(0, 6)).toEqual([12.2, 16.05, 19.9, 24.4, 28.25, 32.1]);
    expect(opts).toContain(59.7);
    expect(opts.every((x) => x <= 60)).toBe(true);
  });

  it('the cursor at 37 m square to the shore gives 36.1 m = 19.9 + 16.05 + … nearest combination', () => {
    const r = snapPierEnd({ x: 0, y: 0 }, { x: 0.4, y: 37 }, { moduleLengths: PREMIER, normal: up })!;
    const opts = moduleLengthOptions(PREMIER, 100);
    const nearest = opts.reduce((b, x) => (Math.abs(x - 37) < Math.abs(b - 37) ? x : b));
    expect(r.length).toBe(nearest);
    expect(r.end.x).toBeCloseTo(0, 9);
    expect(r.end.y).toBeCloseTo(nearest, 3);
    expect(r.angleDeg).toBe(0);
    expect(r.modules.reduce((a, b) => a + b, 0)).toBeCloseTo(nearest, 6);
  });

  it('directions in 5° steps from the square', () => {
    // 12° off the square → 10°.
    const a = (12 * Math.PI) / 180;
    const r = snapPierEnd({ x: 0, y: 0 }, { x: -40 * Math.sin(a), y: 40 * Math.cos(a) }, { moduleLengths: PREMIER, normal: up })!;
    expect(r.angleDeg).toBe(10);
    expect(Math.atan2(-r.end.x, r.end.y) * (180 / Math.PI)).toBeCloseTo(10, 3);
  });

  it('parallel to an existing pier within 2.5°', () => {
    const b = (31 * Math.PI) / 180;
    const other = { x: -Math.sin(b), y: Math.cos(b) };
    const a = (32 * Math.PI) / 180;
    const r = snapPierEnd({ x: 0, y: 0 }, { x: -40 * Math.sin(a), y: 40 * Math.cos(a) }, { moduleLengths: PREMIER, normal: up, directions: [other] })!;
    expect(r.parallel).toBe(true);
    expect(r.angleDeg).toBe(31);
  });

  it('free length (no modules): rounded to 0.1 m; without an edge the absolute direction is rounded to 5°', () => {
    const r = snapPierEnd({ x: 0, y: 100 }, { x: 33.33, y: 101 }, { moduleLengths: [], normal: null })!;
    expect(r.angleDeg).toBeNull();
    expect(r.end.y).toBeCloseTo(100, 9);
    expect(r.length).toBeCloseTo(33.3, 9);
    expect(r.modules).toEqual([]);
  });

  it('never shorter than the shortest module; null on the start', () => {
    expect(snapPierEnd({ x: 0, y: 0 }, { x: 0, y: 2 }, { moduleLengths: PREMIER, normal: up })!.length).toBe(12.2);
    expect(snapPierEnd({ x: 0, y: 0 }, { x: 0, y: 0 }, { moduleLengths: PREMIER, normal: up })).toBeNull();
  });
});
