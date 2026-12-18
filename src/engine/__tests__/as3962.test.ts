import { describe, expect, it } from 'vitest';
import { DEFAULT_ANCHORING } from '../anchoring';
import { as3962Checks, gangwayClearWidth, monohullBeam, walkwayMinWidth, yachtDraught, type As3962Input } from '../as3962';
import { DEFAULT_BOAT_CLASSES, DEFAULT_PARAMS } from '../defaults';
import type { Berth, MainPier, Site } from '../model';

const site: Site = {
  water: [{ x: -200, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 300 }, { x: -200, y: 300 }],
  shoreline: [{ x: -200, y: 0 }, { x: 200, y: 0 }],
  entrance: { a: { x: 200, y: 260 }, b: { x: 200, y: 300 } },
  obstacles: [],
  zones: [],
};
const pier = (length: number, width = 2.7): MainPier => ({ id: 'P1', start: { x: 0, y: 4 }, end: { x: 0, y: 4 + length }, width, locked: false, origin: 'generated' });
const berths = (n: number, classId = 'c9'): Berth[] =>
  Array.from({ length: n }, (_, i) => ({ id: `B${i}`, pierId: 'P1', side: 'left', boatClassId: classId, slot: [], boat: [], removed: false, issues: [] }));
const input = (patch: Partial<As3962Input> = {}): As3962Input => ({
  layout: { piers: [pier(80)], berths: berths(20), fingers: [] },
  site,
  params: DEFAULT_PARAMS,
  classes: DEFAULT_BOAT_CLASSES,
  anchoring: DEFAULT_ANCHORING,
  freeboard: 0.56,
  waveHeight: 0,
  ...patch,
});
const codes = (x: As3962Input) => as3962Checks(x).map((n) => `${n.severity}:${n.code}`);

describe('AS 3962:2020 advisory checks (D52, D80)', () => {
  it('tables of AS 3962:2020: gangway clear width (Table 3.4, D80), walkway width (Table 3.3, D79), yacht draught (Table 3.1, D77)', () => {
    expect([2, 10, 11, 60, 61, 120, 121].map(gangwayClearWidth)).toEqual([1.0, 1.0, 1.2, 1.2, 1.5, 1.5, 1.8]);
    // AS 3962:2020 Table 3.3, general berths (D79): primary 1.5 / 2.4 m, secondary 1.5 / 1.8 m over 200 m.
    expect([100, 150, 200, 201].map((l) => walkwayMinWidth(l))).toEqual([1.5, 1.5, 1.5, 2.4]);
    expect([100, 200, 201].map((l) => walkwayMinWidth(l, 'secondary'))).toEqual([1.5, 1.5, 1.8]);
    // 95th percentile by default (owner, K1).
    expect(yachtDraught(5)).toBe(1.5); // below the table: the 8 m value (I100)
    expect(yachtDraught(11)).toBeCloseTo(2.1, 9); // between 10 m 1.8 and 12 m 2.4
    expect(yachtDraught(12)).toBe(2.4);
    expect(yachtDraught(20)).toBe(3.5);
    expect(yachtDraught(45)).toBe(5.8);
    expect(yachtDraught(60)).toBe(5.8); // above the table: the 50 m value
    // Average column.
    expect(yachtDraught(5, 'average')).toBe(1.3);
    expect(yachtDraught(11, 'average')).toBeCloseTo(1.7, 9);
    expect(yachtDraught(12, 'average')).toBe(1.8);
    expect(yachtDraught(30, 'average')).toBe(3.4);
    expect(yachtDraught(60, 'average')).toBe(4.2);
  });

  it('monohull beams of AS 3962:2020 Table 3.2 and the note on narrower boat classes (D78)', () => {
    expect(monohullBeam(5)).toBe(3.0); // below the table: the 6 m value
    expect(monohullBeam(6)).toBe(3.0);
    expect(monohullBeam(9)).toBe(3.7);
    expect(monohullBeam(12)).toBe(4.3);
    expect(monohullBeam(12.5)).toBeCloseTo(4.4, 9); // between 12 m 4.3 and 13 m 4.5
    expect(monohullBeam(27.5)).toBe(7.5);
    expect(monohullBeam(60)).toBe(10.0); // above the table: the 50 m value
    // The defaults have the table's beams: no note.
    expect(codes(input())).not.toContain('info:AS_BOAT_BEAM');
    // A 9 m class of 3.0 m is narrower than 3.7 m.
    const narrow = as3962Checks(input({ classes: DEFAULT_BOAT_CLASSES.map((c) => (c.id === 'c9' ? { ...c, beam: 3.0 } : c)) })).find((n) => n.code === 'AS_BOAT_BEAM')!;
    expect(narrow.severity).toBe('info');
    expect(narrow.message).toContain('9 m 3.0 m < 3.7 m');
  });

  it('depth at the berths names the draught column, and the average asks for less (D77)', () => {
    // 3.3 m − 0.9 m = 2.4 m available for 12 m yachts: 95th percentile 2.4 + 0.3 = 2.7 m (short);
    // average 1.8 + 0.3 = 2.1 m (enough).
    const at = (draughtColumn: 'p95' | 'average') =>
      as3962Checks(input({ layout: { piers: [pier(80)], berths: berths(10, 'c12'), fingers: [] }, anchoring: { ...DEFAULT_ANCHORING, depth: 3.3, draughtColumn } })).find((n) => n.code === 'AS_BERTH_DEPTH');
    expect(DEFAULT_ANCHORING.draughtColumn).toBe('p95');
    const p95 = at('p95')!;
    expect(p95.message).toContain('AS 3962:2020 Table 3.1 (95th percentile)');
    expect(p95.message).toContain('12 m 2.7 m');
    expect(at('average')).toBeUndefined();
  });

  it('walkway: a pier with its own gangway is a primary walkway (D79): 1.6 m is too narrow over 200 m or for a wide gangway', () => {
    // 120 m: 1.5 m (the 2001 edition asked 1.8 m over 100 m).
    expect(codes(input({ layout: { piers: [pier(120, 1.6)], berths: berths(20), fingers: [] } }))).not.toContain('warning:AS_WALKWAY_WIDTH');
    const long = as3962Checks(input({ layout: { piers: [pier(201, 1.6)], berths: berths(20), fingers: [] } })).find((n) => n.code === 'AS_WALKWAY_WIDTH')!;
    expect(long.message).toContain('P1: primary walkway (its own gangway to the shore) 1.6 m wide on 201.0 m');
    expect(long.message).toContain('at least 2.4 m');
    // 130 berths on the gangway: its clear width is 1.8 m (3.6.1), so the walkway is at least 1.8 m.
    const busy = as3962Checks(input({ layout: { piers: [pier(80, 1.6)], berths: berths(130), fingers: [] } })).find((n) => n.code === 'AS_WALKWAY_WIDTH')!;
    expect(busy.message).toContain('at least 1.8 m');
    expect(busy.message).toContain('at least as wide as its gangway, 1.8 m clear for 130 berths');
  });

  it('walkway: a berth pier reached from an access pontoon is a secondary walkway; the pontoon is primary (D79)', () => {
    // Pontoon edge at y = 3 + 1 = 4 m, where the pier starts.
    const via: Site = { ...site, accessPontoons: [{ id: 'A1', start: { x: -40, y: 3 }, end: { x: 40, y: 3 }, width: 2 }] };
    const secondary = as3962Checks(input({ site: via, layout: { piers: [pier(201, 1.6)], berths: berths(20), fingers: [] } })).find((n) => n.code === 'AS_WALKWAY_WIDTH' && n.elementId === 'P1')!;
    expect(secondary.message).toContain('secondary walkway (berths, reached from an access pontoon) 1.6 m wide on 201.0 m');
    expect(secondary.message).toContain('at least 1.8 m');
    expect(as3962Checks(input({ site: via, layout: { piers: [pier(201, 1.8)], berths: berths(20), fingers: [] } })).some((n) => n.code === 'AS_WALKWAY_WIDTH')).toBe(false);
    // The 2.0 m pontoon meets 1.8 m for a gangway of 130 berths; a 1.6 m one (edge again at y = 4 m) does not.
    expect(as3962Checks(input({ site: via, layout: { piers: [pier(80, 2.7)], berths: berths(130), fingers: [] } })).some((n) => n.elementId === 'A1')).toBe(false);
    const narrowVia: Site = { ...site, accessPontoons: [{ id: 'A1', start: { x: -40, y: 3.2 }, end: { x: 40, y: 3.2 }, width: 1.6 }] };
    const pontoon = as3962Checks(input({ site: narrowVia, layout: { piers: [pier(80, 2.7)], berths: berths(130), fingers: [] } })).find((n) => n.elementId === 'A1')!;
    expect(pontoon.message).toContain('A1: access pontoon, a primary walkway, 1.6 m wide on 80.0 m');
    expect(pontoon.message).toContain('at least 1.8 m');
    expect(pontoon.message).toContain('1.8 m clear for 130 berths');
    // Without the pier's berths on it, 1.6 m meets 1.5 m.
    expect(as3962Checks(input({ site: narrowVia, layout: { piers: [pier(80, 2.7)], berths: berths(20), fingers: [] } })).some((n) => n.elementId === 'A1')).toBe(false);
  });

  it('walkway: access pontoons too (I132): 1.4 m is below 1.5 m', () => {
    const withPontoon: Site = { ...site, accessPontoons: [{ id: 'A1', start: { x: -40, y: 2 }, end: { x: 40, y: 2 }, width: 1.4 }] };
    const n = as3962Checks(input({ site: withPontoon })).find((x) => x.code === 'AS_WALKWAY_WIDTH' && x.elementId === 'A1')!;
    expect(n.message).toContain('access pontoon, a primary walkway, 1.4 m wide on 80.0 m');
    expect(n.message).toContain('at least 1.5 m');
    const wide: Site = { ...site, accessPontoons: [{ id: 'A1', start: { x: -40, y: 2 }, end: { x: 40, y: 2 }, width: 2 }] };
    expect(as3962Checks(input({ site: wide })).some((x) => x.elementId === 'A1')).toBe(false);
  });

  it('gangway: width by the berths it serves; slope at the extreme water with the quay level', () => {
    const width = as3962Checks(input()).find((n) => n.code === 'AS_GANGWAY_WIDTH')!;
    expect(width.message).toContain('serves 20 berths → clear width at least 1.2 m');
    // Without a quay level: a note asking for it.
    expect(codes(input())).toContain('info:AS_GANGWAY_SLOPE');
    // Quay 1.0 m above the design level: at the low water (0.9 m) the deck is 0.9 − 0.56 = 0.34 m
    // below the quay level's water… rise 1.0 + 0.9 − 0.56 = 1.34 m on 6 m → 1:4.4, within 1:4 (AS 3962:2020 Table 3.5, D80).
    expect(codes(input({ anchoring: { ...DEFAULT_ANCHORING, quayLevel: 1.0 } }))).not.toContain('warning:AS_GANGWAY_SLOPE');
    // Quay 1.2 m: rise 1.54 m → 1:3.8: within the 2001 edition's 1:3.5, too steep for 1:4.
    expect(as3962Checks(input({ anchoring: { ...DEFAULT_ANCHORING, quayLevel: 1.2 } })).find((n) => n.code === 'AS_GANGWAY_SLOPE')!.message).toContain('slope 1:3.8');
    // Quay 2.0 m: rise 2.34 m → 1:2.4, too steep; a gangway of 2.34 · √(1 + 4²) = 9.6 m is needed.
    const steep = as3962Checks(input({ anchoring: { ...DEFAULT_ANCHORING, quayLevel: 2.0 } })).find((n) => n.code === 'AS_GANGWAY_SLOPE')!;
    expect(steep.severity).toBe('warning');
    expect(steep.message).toContain('slope 1:2.4');
    expect(steep.message).toContain('at most 1:4 for general berths');
    expect(steep.message).toContain('at least 9.6 m');
  });

  it('depth at the berths: yacht draught + under-keel clearance + ½ Hs at the lowest water', () => {
    // 4 m − 0.9 m = 3.1 m available; 12 m boats need 2.4 + 0.3 = 2.7 m (95th percentile, D77): fine.
    expect(codes(input({ layout: { piers: [pier(80)], berths: berths(10, 'c12'), fingers: [] } }))).not.toContain('warning:AS_BERTH_DEPTH');
    // 2.5 m − 0.9 m = 1.6 m < 9 m yacht: draught 1.65 m (between 1.5 and 1.8 m) + 0.3 m = 1.95 m.
    const shallow = as3962Checks(input({ anchoring: { ...DEFAULT_ANCHORING, depth: 2.5 } })).find((n) => n.code === 'AS_BERTH_DEPTH')!;
    expect(yachtDraught(9)).toBeCloseTo(1.65, 9);
    expect(shallow.message).toContain(`9 m ${(yachtDraught(9) + 0.3).toFixed(1)} m`);
    // Rock: 0.5 m clearance; waves add half their height: 1.65 + 0.5 + 0.2 = 2.35 m > 3.0 − 0.9 = 2.1 m.
    expect(as3962Checks(input({ anchoring: { ...DEFAULT_ANCHORING, depth: 3.0, seabed: 'rock' }, waveHeight: 0.4 })).find((n) => n.code === 'AS_BERTH_DEPTH')!.message).toContain(`9 m ${(yachtDraught(9) + 0.5 + 0.2).toFixed(1)} m`);
  });

  it('berth width, entrance, fairway, ladders', () => {
    // Two boats per bay at + 0.5 m each: the AS double berth; single berths get a note.
    expect(codes(input())).not.toContain('info:AS_BERTH_WIDTH');
    expect(codes(input({ params: { ...DEFAULT_PARAMS, boatsPerBay: 1 } }))).toContain('info:AS_BERTH_WIDTH');
    // Entrance 40 m ≥ max(20, 9 + 2, 5 · 3.7) = 20 m; 15 m is too narrow. Preferred the greater of 30 m and
    // 6 B = 22.2 m (AS 3962:2020 3.1.1.3, D80); a short narrowed section the greater of 15 m and 3 B = 11.1 m.
    expect(codes(input())).not.toContain('warning:AS_ENTRANCE');
    const entrance = as3962Checks(input({ site: { ...site, entrance: { a: { x: 200, y: 285 }, b: { x: 200, y: 300 } } } })).find((n) => n.code === 'AS_ENTRANCE')!;
    expect(entrance.severity).toBe('warning');
    expect(entrance.message).toContain('at least 20.0 m');
    expect(entrance.message).toContain('whichever is the greater (30.0 m)');
    expect(entrance.message).toContain('may be 15.0 m (the greater of 15 m and 3 B)');
    expect(codes(input({ params: { ...DEFAULT_PARAMS, fairwayFactor: 1.4 } }))).toContain('warning:AS_FAIRWAY');
    expect(codes(input())).toContain('info:AS_LADDERS');
    expect(codes(input({ freeboard: 0.46 }))).not.toContain('info:AS_LADDERS');
  });

  it('double berths: 2 × beam + 1.0 m up to 20 m, + 1.5 m to 30 m, + 2.0 m to 50 m (AS 3962:2020 3.3.2, D80)', () => {
    const big = (length: number) => {
      const c = { id: 'cx', name: `${length} m`, length, beam: monohullBeam(length), color: '#000', share: 1, count: 4 };
      return as3962Checks(input({ classes: [c], layout: { piers: [pier(80)], berths: berths(4, 'cx'), fingers: [] } })).find((n) => n.code === 'AS_BERTH_WIDTH');
    };
    expect(big(20)).toBeUndefined(); // two boats at + 0.5 m each = + 1.0 m
    expect(big(25)!.message).toBe('Double berths are 2 × beam + 1.0 m wide; AS 3962 gives 2 × beam + 1.5 m.');
    expect(big(35)!.message).toBe('Double berths are 2 × beam + 1.0 m wide; AS 3962 gives 2 × beam + 2.0 m.');
  });
});
