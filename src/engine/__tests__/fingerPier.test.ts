import { describe, expect, it } from 'vitest';
import { DEFAULT_PARAMS } from '../defaults';
import { SPEC_BOAT_CLASSES } from './specBoatClasses';
import { polygonArea } from '../geometry';
import type { BoatClass, Params } from '../model';
import { fingerPierPattern, localRectToPolygon, type LocalRect } from '../patterns';
import { standardFinger, standardFingerLength } from '../patterns/fingerPier';

const boat = (id: string): BoatClass => SPEC_BOAT_CLASSES.find((c) => c.id === id)!;
const width = (r: LocalRect) => r.s1 - r.s0;
const depth = (r: LocalRect) => r.d1 - r.d0;

/**
 * Default parameters: fingerLengthRatio 0.8, beamClearance 0.5, lengthClearance 0.5,
 * boatsPerBay 2; finger products (D70, D71) 5 × 0.35 (boats ≤ 5 m), 6 × 0.7, 8 × 0.7, 10 × 0.7, 12 × 0.7 m;
 * special-length fingers 0.8 m wide; pier series Premier 2700 (2.7 m; 12.2 / 16.05 / 19.9 m).
 */
describe('finger pier pattern (SPEC §4), hand-calculated', () => {
  it('slot length = boat length + lengthClearance', () => {
    expect(fingerPierPattern.slotLength(boat('c5'), DEFAULT_PARAMS)).toBe(5.5);
    expect(fingerPierPattern.slotLength(boat('c12'), DEFAULT_PARAMS)).toBe(12.5);
  });

  it('bay with two 5.0 × 2.0 m boats', () => {
    const bay = fingerPierPattern.bay([boat('c5'), boat('c5')], 0, DEFAULT_PARAMS);
    // 0.8 × 5.0 = 4.0 m → the shortest product, the 5 m FN500 boom, 0.35 m wide (D29, I70, D70);
    // 5.0 ≤ slot length 5.5. Slot width 2.0 + 0.5 = 2.5; bay = 0.35 + 2 × 2.5 = 5.35; with the
    // closing finger 5.7.
    expect(bay.advance).toBeCloseTo(5.35, 12);
    expect(bay.footprint).toBeCloseTo(5.7, 12);
    expect(bay.berths).toHaveLength(2);
    for (const b of bay.berths) {
      expect(width(b.slot)).toBeCloseTo(2.5, 12);
      expect(depth(b.slot)).toBeCloseTo(5.5, 12);
      expect(width(b.boat)).toBeCloseTo(2.0, 12);
      expect(depth(b.boat)).toBeCloseTo(5.0, 12);
    }
    // finger | slot | slot | finger along the pier.
    expect(bay.dividers[0]).toEqual({ s0: 0, s1: 0.35, d0: 0, d1: 5 });
    expect(bay.berths[0]!.slot.s0).toBeCloseTo(0.35, 12);
    expect(bay.berths[1]!.slot.s0).toBeCloseTo(2.85, 12);
    expect(bay.dividers[1]!.s0).toBeCloseTo(5.35, 12);
    expect(bay.dividers[1]!.s1).toBeCloseTo(5.7, 12);
    expect(depth(bay.dividers[1]!)).toBeCloseTo(5.0, 12);
    // Without products: 0.8 × 5.0 = 4.0 m, special-length width 0.8 m (SPEC §4).
    const exact = fingerPierPattern.bay([boat('c5'), boat('c5')], 0, { ...DEFAULT_PARAMS, fingerProducts: [] });
    expect(depth(exact.dividers[1]!)).toBeCloseTo(4.0, 12);
    expect(width(exact.dividers[1]!)).toBeCloseTo(0.8, 12);
    expect(exact.advance).toBeCloseTo(5.8, 12);
  });

  it('the boat is centred across the slot and sits 0.2 m off the pier', () => {
    const [b] = fingerPierPattern.bay([boat('c7')], 10, DEFAULT_PARAMS).berths;
    // Finger 0.8 × 7 = 5.6 → FN6000 6 m × 0.7; slot 10.7 … 13.7 (beam 2.5 + 0.5); boat 10.95 … 13.45.
    expect(b!.slot.s0).toBeCloseTo(10.7, 12);
    expect(b!.slot.s1).toBeCloseTo(13.7, 12);
    expect(b!.boat.s0).toBeCloseTo(10.95, 12);
    expect(b!.boat.s1).toBeCloseTo(13.45, 12);
    expect(b!.boat.d0).toBeCloseTo(0.2, 12);
    expect(b!.boat.d1).toBeCloseTo(7.2, 12);
    expect(b!.boat.d1).toBeLessThanOrEqual(b!.slot.d1);
  });

  it('mixed bay: fingers follow the longer boat', () => {
    const bay = fingerPierPattern.bay([boat('c5'), boat('c12')], 0, DEFAULT_PARAMS);
    // 0.8 × 12.0 = 9.6 → the 10 m FN10000, 0.7 m wide (D29, D70): 0.7 + (2.0 + 0.5) + (3.5 + 0.5) = 7.2
    expect(bay.advance).toBeCloseTo(7.2, 12);
    expect(depth(bay.dividers[0]!)).toBeCloseTo(10, 12);
    expect(depth(bay.dividers[1]!)).toBeCloseTo(10, 12);
    expect(depth(bay.berths[0]!.slot)).toBeCloseTo(5.5, 12);
    expect(depth(bay.berths[1]!.slot)).toBeCloseTo(12.5, 12);
    // Without a list of standard lengths the finger is exactly 0.8 × 12.0 = 9.6 m.
    const exact = fingerPierPattern.bay([boat('c5'), boat('c12')], 0, { ...DEFAULT_PARAMS, fingerProducts: [] });
    expect(depth(exact.dividers[0]!)).toBeCloseTo(9.6, 12);
  });

  it('standard finger lengths (D29, I67): the shortest at least the wanted length that fits the slot', () => {
    // Top Marine's lengths (4–10 m, 10.5, 12 m) as a list other than the default.
    const list = [4, 5, 6, 7, 8, 9, 10, 10.5, 12];
    expect(standardFingerLength(4.0, 5.5, list)).toBe(4); // 5 m boat: 0.8 × 5
    expect(standardFingerLength(5.6, 7.5, list)).toBe(6); // 7 m boat
    expect(standardFingerLength(7.2, 9.5, list)).toBe(8); // 9 m boat
    expect(standardFingerLength(9.6, 12.5, list)).toBe(10); // 12 m boat
    expect(standardFingerLength(12, 15.5, list)).toBe(12); // 15 m boat
    // Nothing long enough (18 m boat): the wanted length itself, a custom finger.
    expect(standardFingerLength(14.4, 18.5, list)).toBe(14.4);
    // A standard length longer than the slot is not used: 3 m boat, slot 3.5 m, wanted 2.4 m.
    expect(standardFingerLength(2.4, 3.5, list)).toBe(2.4);
    expect(standardFingerLength(9.6, 12.5, [])).toBe(9.6);
  });

  it('finger products with their widths; a pontoon of the pier series for boats too long for every product (D70)', () => {
    const P = DEFAULT_PARAMS;
    // 9 m boat: 7.2 m → 8 m × 0.7; 15 m boat: 12.0 m → 12 m × 0.7.
    expect(standardFinger(7.2, 9.5, P, 9)).toEqual({ length: 8, width: 0.7 });
    expect(standardFinger(12, 15.5, P, 15)).toEqual({ length: 12, width: 0.7 });
    // 8 m boat: 6.4 m → FN8000 8 m × 0.7 (D71: no 7 m boom among the default fingers).
    expect(standardFinger(6.4, 8.5, P, 8)).toEqual({ length: 8, width: 0.7 });
    // 20 m boat: 16.0 m > 12 m, the longest product → Premier 2700 pontoon 16.05 m × 2.7 m (≤ slot 20.5).
    expect(standardFinger(16, 20.5, P, 20)).toEqual({ kind: 'pontoon', length: 16.05, width: 2.7 });
    // 16 m boat: 12.8 m → 16.05 m fits the 16.5 m slot.
    expect(standardFinger(12.8, 16.5, P, 16)).toEqual({ kind: 'pontoon', length: 16.05, width: 2.7 });
    // 30 m boat: 24.0 m, longer than every module → a pontoon of exactly 24.0 m, 2.7 m wide.
    expect(standardFinger(24, 30.5, P, 30)).toEqual({ kind: 'pontoon', length: 24, width: 2.7 });
    // 4 m boat: 3.2 m wanted, no product fits the 4.5 m slot → special length, 0.8 m wide.
    expect(standardFinger(3.2, 4.5, P, 4)).toEqual({ length: 3.2, width: 0.8 });
    // D71: the FN500 boom serves boats up to 5 m only. 5 m boat: 4.0 m → boom 5 m × 0.35.
    expect(standardFinger(4, 5.5, P, 5)).toEqual({ length: 5, width: 0.35 });
    // 5.5 m boat: 4.4 m; not the boom → FN6000 6 m fits the 6.0 m slot.
    expect(standardFinger(4.4, 6, P, 5.5)).toEqual({ length: 6, width: 0.7 });
    // 5.2 m boat: 4.16 m; not the boom, 6 m is longer than the 5.7 m slot → special length, 0.8 m wide.
    expect(standardFinger(4.16, 5.7, P, 5.2)).toEqual({ length: 4.16, width: 0.8 });
    // Ties in length: the narrower product.
    expect(standardFinger(5.5, 7, { ...P, fingerProducts: [{ length: 6, width: 0.9 }, { length: 6, width: 0.7 }] }, 7)).toEqual({ length: 6, width: 0.7 });
    // A free pier series (no modules): the pontoon finger has the wanted length.
    expect(standardFinger(16, 20.5, { ...P, pierModuleLengths: [], mainPierWidth: 3 }, 20)).toEqual({ kind: 'pontoon', length: 16, width: 3 });
    // A 20 m bay: two boats between pontoon fingers 2.7 m wide.
    const big: BoatClass = { id: 'c20', name: '20 m', length: 20, beam: 5.5, color: '#000', share: 1, count: 0 };
    const bay = fingerPierPattern.bay([big, big], 0, P);
    expect(bay.dividers.every((d) => d.kind === 'pontoon' && Math.abs(width(d) - 2.7) < 1e-9 && Math.abs(depth(d) - 16.05) < 1e-9)).toBe(true);
    expect(bay.advance).toBeCloseTo(2.7 + 2 * 6.0, 12);
  });

  it('boatsPerBay = 1: a finger between every boat', () => {
    const params: Params = { ...DEFAULT_PARAMS, boatsPerBay: 1 };
    const bay = fingerPierPattern.bay([boat('c9')], 0, params);
    // 0.8 × 9 = 7.2 → FN8000 8 m × 0.7: 0.7 + (3.0 + 0.5) = 4.2
    expect(bay.advance).toBeCloseTo(4.2, 12);
    expect(() => fingerPierPattern.bay([boat('c9'), boat('c9')], 0, params)).toThrow();
  });

  it('with zero length clearance the boat touches the pier and fills the slot', () => {
    const params: Params = { ...DEFAULT_PARAMS, lengthClearance: 0 };
    const [b] = fingerPierPattern.bay([boat('c5')], 0, params).berths;
    expect(b!.boat.d0).toBe(0);
    expect(b!.boat.d1).toBe(b!.slot.d1);
  });
});

describe('row frame', () => {
  it('maps local rectangles to world polygons', () => {
    // Pier runs north along x = 10; this row is on its east side.
    const frame = { origin: { x: 11.5, y: 0 }, along: { x: 0, y: 1 }, outward: { x: 1, y: 0 } };
    const poly = localRectToPolygon({ s0: 2, s1: 4.5, d0: 0, d1: 5.5 }, frame);
    expect(polygonArea(poly)).toBeCloseTo(2.5 * 5.5, 9);
    expect(Math.min(...poly.map((p) => p.x))).toBeCloseTo(11.5, 12);
    expect(Math.max(...poly.map((p) => p.x))).toBeCloseTo(17, 12);
    expect(Math.min(...poly.map((p) => p.y))).toBeCloseTo(2, 12);
    expect(Math.max(...poly.map((p) => p.y))).toBeCloseTo(4.5, 12);
  });
});
