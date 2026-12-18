import { describe, expect, it } from 'vitest';
import { DEFAULT_ANCHORING } from '../anchoring';
import { dbw2005Checks, dbwBerthDepth, dbwFingerWidth, dbwMainWalkwayWidth, dbwMarginalWalkwayWidth, type Dbw2005Input } from '../dbw2005';
import { DEFAULT_BOAT_CLASSES, DEFAULT_PARAMS } from '../defaults';
import type { Berth, Finger, MainPier, Site } from '../model';

const site: Site = {
  water: [{ x: -200, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 300 }, { x: -200, y: 300 }],
  shoreline: [{ x: -200, y: 0 }, { x: 200, y: 0 }],
  entrance: { a: { x: 200, y: 260 }, b: { x: 200, y: 300 } },
  obstacles: [],
  zones: [],
};
const pier = (length: number, width = 2.7, startY = 4): MainPier => ({ id: 'P1', start: { x: 0, y: startY }, end: { x: 0, y: startY + length }, width, locked: false, origin: 'generated' });
const berths = (n: number, classId = 'c9'): Berth[] =>
  Array.from({ length: n }, (_, i) => ({ id: `B${i}`, pierId: 'P1', side: 'left', boatClassId: classId, slot: [], boat: [], removed: false, issues: [] }));
/** A finger on the left (west) side of the 2.7 m pier P1: `length` out from the pier edge, `width` along it. */
const finger = (id: string, y: number, length: number, width: number, kind?: Finger['kind']): Finger => ({
  id,
  pierId: 'P1',
  shape: [{ x: -1.35, y }, { x: -1.35, y: y + width }, { x: -1.35 - length, y: y + width }, { x: -1.35 - length, y }],
  ...(kind ? { kind } : {}),
});
const input = (patch: Partial<Dbw2005Input> = {}): Dbw2005Input => ({
  layout: { piers: [pier(80)], berths: berths(20), fingers: [] },
  site,
  params: DEFAULT_PARAMS,
  classes: DEFAULT_BOAT_CLASSES,
  anchoring: DEFAULT_ANCHORING,
  ...patch,
});
const notes = (x: Dbw2005Input) => dbw2005Checks(x);
const codes = (x: Dbw2005Input) => notes(x).map((n) => `${n.severity}:${n.code}`);
const note = (x: Dbw2005Input, code: string) => notes(x).find((n) => n.code === code);

describe('California DBW 2005 advisory checks (I132)', () => {
  it('tables in metres (1 ft = 0.3048 m)', () => {
    // Table C-1: below 20 ft (6.096 m) 2.5 ft; from 20 ft 3 ft; from 36 ft (10.973 m) 4 ft; 60 ft 5 ft; 80 ft 6 ft.
    expect([5, 6.1, 10, 11, 16.05, 19, 25].map(dbwFingerWidth).map((x) => +x.toFixed(4))).toEqual([0.762, 0.9144, 0.9144, 1.2192, 1.2192, 1.524, 1.8288]);
    // Table C-2: 6 ft below 300 ft (91.44 m), 8 ft from it.
    expect([91, 92].map(dbwMainWalkwayWidth).map((x) => +x.toFixed(4))).toEqual([1.8288, 2.4384]);
    // Table C-3.
    expect([dbwMarginalWalkwayWidth(50, false), dbwMarginalWalkwayWidth(50, true), dbwMarginalWalkwayWidth(100, false), dbwMarginalWalkwayWidth(190, false), dbwMarginalWalkwayWidth(250, false)].map((x) => +x.toFixed(4))).toEqual([1.8288, 2.4384, 2.4384, 3.048, 3.6576]);
    // Table B-3, sailboats: up to 45 ft (13.716 m) 6 ft, 55 ft 8 ft, 65 ft 10 ft, over: site-specific.
    expect([10, 14, 18, 20].map(dbwBerthDepth).map((x) => (x === null ? null : +x.toFixed(4)))).toEqual([1.8288, 2.4384, 3.048, null]);
  });

  it('fingers narrower than Table C-1 for their length; booms are not counted', () => {
    const fingers = [
      finger('F1', 0, 10, 0.7), // needs 0.9 m
      finger('F2', 10, 10, 0.7),
      finger('F3', 20, 12, 0.7), // 12 m ≥ 36 ft: needs 1.2 m
      finger('F4', 30, 5, 0.8), // 5 m: 0.762 m, met
      finger('F5', 40, 5, 0.35, 'boom'), // a boom: not a walkable finger
      finger('F6', 50, 16.05, 2.7, 'pontoon'), // pontoon finger: 2.7 ≥ 1.2
    ];
    const n = note(input({ layout: { piers: [pier(80)], berths: berths(20), fingers } }), 'DBW_FINGER_WIDTH')!;
    expect(n.severity).toBe('warning');
    expect(n.message).toContain('3 fingers are narrower');
    expect(n.message).toContain('2 of 10.0 m length × 0.70 m width (DBW 0.9 m)');
    expect(n.message).toContain('1 of 12.0 m length × 0.70 m width (DBW 1.2 m)');
    expect(codes(input({ layout: { piers: [pier(80)], berths: berths(20), fingers: [finger('F4', 30, 5, 0.8)] } }))).not.toContain('warning:DBW_FINGER_WIDTH');
  });

  it('main walkways: 6 ft below 300 ft, 8 ft from it; clear width reminder for long piers', () => {
    expect(note(input({ layout: { piers: [pier(80, 1.6)], berths: berths(20), fingers: [] } }), 'DBW_WALKWAY_WIDTH')!.message).toContain('at least 1.8 m');
    expect(note(input({ layout: { piers: [pier(100, 2.3)], berths: berths(20), fingers: [] } }), 'DBW_WALKWAY_WIDTH')!.message).toContain('at least 2.4 m');
    expect(codes(input({ layout: { piers: [pier(100, 2.7)], berths: berths(20), fingers: [] } }))).not.toContain('warning:DBW_WALKWAY_WIDTH');
    expect(codes(input({ layout: { piers: [pier(100, 2.7)], berths: berths(20), fingers: [] } }))).toContain('info:DBW_CLEAR_WIDTH');
    expect(codes(input())).not.toContain('info:DBW_CLEAR_WIDTH');
    expect(codes(input({ layout: { piers: [pier(220)], berths: berths(20), fingers: [] } }))).toContain('info:DBW_WALKWAY_LENGTH');
  });

  it('access pontoons are marginal walkways: 8 ft when the piers on them have no gangways', () => {
    // Pontoon 80 m × 2.0 m along y = 2 (edge at y = 3); the pier starts on that edge.
    const withPontoon: Site = { ...site, accessPontoons: [{ id: 'A1', start: { x: -40, y: 2 }, end: { x: 40, y: 2 }, width: 2 }] };
    const on = note(input({ site: withPontoon, layout: { piers: [pier(80, 2.7, 3)], berths: berths(20), fingers: [] } }), 'DBW_MARGINAL_WIDTH')!;
    expect(on.severity).toBe('warning');
    expect(on.message).toContain('serving 1 piers without gangways of their own');
    expect(on.message).toContain('at least 2.4 m');
    // No pier on it: 2.0 m ≥ 6 ft (1.8 m) up to 300 ft (91.4 m).
    expect(codes(input({ site: withPontoon, layout: { piers: [], berths: [], fingers: [] } }))).not.toContain('warning:DBW_MARGINAL_WIDTH');
    // One gangway at the middle (D32): a single-gangway section.
    expect(note(input({ site: withPontoon, layout: { piers: [pier(80, 2.7, 3)], berths: berths(20), fingers: [] } }), 'DBW_GANGWAYS')!.message).toContain('1 of 1 separately reached sections have one gangway (A1)');
    const two: Site = { ...site, accessPontoons: [{ id: 'A1', start: { x: -40, y: 2 }, end: { x: 40, y: 2 }, width: 2, gangways: [10, 70] }] };
    expect(codes(input({ site: two, layout: { piers: [pier(80, 2.7, 3)], berths: berths(20), fingers: [] } }))).not.toContain('info:DBW_GANGWAYS');
  });

  it('a pier reached by its own gangway is a section with one gangway (F2.1); gangway width (F2.4)', () => {
    expect(note(input(), 'DBW_GANGWAYS')!.message).toContain('1 of 1 separately reached sections have one gangway (P1)');
    // AS 3962 Table 3.3 allows 0.7 m for up to 2 berths; DBW recommends 36 in (0.9 m).
    expect(note(input({ layout: { piers: [pier(80)], berths: berths(2), fingers: [] } }), 'DBW_GANGWAY_WIDTH')!.message).toContain('allows 0.7 m');
    expect(codes(input())).not.toContain('info:DBW_GANGWAY_WIDTH');
  });

  it('wind: the pressure at the design wind against 15 psf (718 Pa); no note from about 33 m/s', () => {
    // 22 m/s: 0.0006 · 22² = 0.2904 kPa; × 0.9 = 261 Pa, × 1.1 = 319 Pa. 718 Pa at √(0.718 / 0.00066) = 33.0 m/s (C_D 1.1), 36.5 m/s (0.9).
    const n = note(input(), 'DBW_WIND')!;
    expect(n.severity).toBe('info');
    expect(n.message).toContain('261–319 Pa');
    expect(n.message).toContain('718 Pa');
    expect(n.message).toContain('33.0–36.5 m/s');
    expect(codes(input({ anchoring: { ...DEFAULT_ANCHORING, windSpeed: 34 } }))).not.toContain('info:DBW_WIND');
  });

  it('depths below design low water: berths by finger length (Table B-3), fairways 2 ft below the deepest draught (Table B-1)', () => {
    const fingers = [finger('F1', 0, 10, 0.9)];
    // Depth 4 − 0.9 = 3.1 m; 10 m fingers need 1.8 m; 12 m yachts draw 2.4 m (AS 3962:2020 Table 3.1,
    // 95th percentile, D77) → fairways 2.4 + 0.61 = 3.0 m. Met.
    expect(codes(input({ layout: { piers: [pier(80)], berths: berths(10, 'c12'), fingers } }))).not.toContain('warning:DBW_DEPTH');
    // Depth 3.0 − 0.9 = 2.1 m < 3.0 m.
    const shallow = note(input({ layout: { piers: [pier(80)], berths: berths(10, 'c12'), fingers }, anchoring: { ...DEFAULT_ANCHORING, depth: 3 } }), 'DBW_DEPTH')!;
    expect(shallow.severity).toBe('warning');
    expect(shallow.message).toContain('the site has 2.1 m');
    expect(shallow.message).toContain('fairways 3.0 m');
    expect(shallow.message).toContain('2.4 m for 12.0 m yachts after AS 3962:2020 Table 3.1, 95th percentile');
    expect(shallow.message).not.toContain('berths with');
    // Average column: 1.8 + 0.61 = 2.4 m, still more than 2.1 m.
    const avg = note(input({ layout: { piers: [pier(80)], berths: berths(10, 'c12'), fingers }, anchoring: { ...DEFAULT_ANCHORING, depth: 3, draughtColumn: 'average' } }), 'DBW_DEPTH')!;
    expect(avg.message).toContain('fairways 2.4 m');
    expect(avg.message).toContain('1.8 m for 12.0 m yachts after AS 3962:2020 Table 3.1, average');
  });

  it('entrance width, fairway factor, berth width and mooring piles', () => {
    const narrowEntrance: Site = { ...site, entrance: { a: { x: 200, y: 280 }, b: { x: 200, y: 300 } } };
    expect(note(input({ site: narrowEntrance }), 'DBW_ENTRANCE')!.message).toContain('Entrance 20.0 m wide');
    expect(codes(input())).not.toContain('warning:DBW_ENTRANCE');
    expect(codes(input({ params: { ...DEFAULT_PARAMS, fairwayFactor: 1.5 } }))).toContain('warning:DBW_FAIRWAY');
    expect(codes(input())).not.toContain('warning:DBW_FAIRWAY');
    // Beam + 0.5 m < beam + 2 ft.
    expect(codes(input())).toContain('info:DBW_BERTH_WIDTH');
    expect(codes(input({ params: { ...DEFAULT_PARAMS, beamClearance: 0.7 } }))).not.toContain('info:DBW_BERTH_WIDTH');
    // A 12 m finger (> 36 ft) with two boats per bay.
    expect(note(input({ layout: { piers: [pier(80)], berths: berths(20), fingers: [finger('F1', 0, 12, 0.7), finger('F2', 10, 10, 0.7)] } }), 'DBW_MOORING_PILE')!.message).toContain('1 fingers longer than 36 ft (11.0 m)');
    expect(codes(input({ params: { ...DEFAULT_PARAMS, boatsPerBay: 1 }, layout: { piers: [pier(80)], berths: berths(20), fingers: [finger('F1', 0, 12, 0.7)] } }))).not.toContain('info:DBW_MOORING_PILE');
  });
});
