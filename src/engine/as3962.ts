/**
 * Advisory checks against AS 3962:2020 *Marina design* (DECISIONS D42, D52, D77–D80; before D80 the
 * 2001 edition, *Guidelines for design of marinas*). They do not change a layout's status and are not
 * a compliance check: they cover the geometry only, and the Australian Standard is not a Finnish
 * requirement.
 */
import type { AnchoringParams } from './anchoring';
import { distance, distancePointToPolyline } from './geometry';
import type { BoatClass, Layout, Params, Site } from './model';
import { fingerSize } from './rows';
import { accessPontoonsOf, pierShoreLink } from './site';

export interface As3962Note {
  /** 'warning': the layout does not meet the guideline's value; 'info': something to check. */
  severity: 'warning' | 'info';
  code: string;
  clause: string;
  message: string;
  elementId?: string;
}

/**
 * AS 3962:2020 Table 3.4 "Clear gangway widths", general marina berths: clear width by the number of
 * berths accessed from the gangway (D80; the 2001 table gave 0.7 m up to 2 and 0.9 m up to 10 berths).
 */
export function gangwayClearWidth(berths: number): number {
  if (berths <= 10) return 1.0;
  if (berths <= 60) return 1.2;
  if (berths <= 120) return 1.5;
  return 1.8;
}

/**
 * D79: primary walkways carry the path of travel from the land (access pontoons, piers with their own
 * gangway); secondary walkways are the berth piers reached from an access pontoon (owner, K7).
 */
export type WalkwayKind = 'primary' | 'secondary';

/**
 * AS 3962:2020 Table 3.3 "Minimum clear walkway widths", general marina berths: 1.5 m under 200 m;
 * over 200 m 2.4 m for primary and 1.8 m for secondary walkways (D79).
 */
export const walkwayMinWidth = (length: number, kind: WalkwayKind = 'primary'): number => (length > 200 ? (kind === 'primary' ? 2.4 : 1.8) : 1.5);

/** D77: the yacht column of AS 3962:2020 Table 3.1 that gives the draught (owner, K1: 95th percentile). */
export type DraughtColumn = 'p95' | 'average';
export const DRAUGHT_COLUMNS: readonly DraughtColumn[] = ['p95', 'average'];

/**
 * AS 3962:2020 Table 3.1 "Typical vessel drafts", yachts: boat length, average draught, 95th
 * percentile draught, m. 3.2.3 recommends basing the depth on yachts where no bridge limits the boats,
 * and asks that the deepest-draught vessel likely to use a berth does not touch bottom at low tide,
 * so the 95th percentile is the default (owner, K1, D77). Shorter than 8 m takes the 8 m value
 * (assumption, I100); longer than 50 m the 50 m value.
 */
const YACHT_DRAUGHT: readonly (readonly [number, number, number])[] = [
  [8, 1.3, 1.5],
  [10, 1.6, 1.8],
  [12, 1.8, 2.4],
  [15, 2.2, 2.8],
  [20, 2.6, 3.5],
  [25, 2.8, 3.9],
  [30, 3.4, 4.3],
  [35, 3.8, 5.0],
  [40, 4.2, 5.8],
  [45, 4.2, 5.8],
  [50, 4.2, 5.8],
];

export function yachtDraught(length: number, column: DraughtColumn = 'p95'): number {
  const k = column === 'average' ? 1 : 2;
  const first = YACHT_DRAUGHT[0]!;
  if (length <= first[0]) return first[k];
  for (let i = 1; i < YACHT_DRAUGHT.length; i++) {
    const r1 = YACHT_DRAUGHT[i]!;
    const r0 = YACHT_DRAUGHT[i - 1]!;
    if (length <= r1[0]) return r0[k] + ((r1[k] - r0[k]) * (length - r0[0])) / (r1[0] - r0[0]);
  }
  return YACHT_DRAUGHT[YACHT_DRAUGHT.length - 1]![k];
}

/**
 * AS 3962:2020 Table 3.2 "Minimum berth dimensions for vessels", vessel beam B of monohulls: boat length,
 * beam, m. 3.3.2: *"Based on the widest beams of monohull vessels currently being manufactured"*; the
 * table's note: *"prepared on the basis that 95 % of vessels do not exceed the above beams"*. The default
 * boat classes take these beams (owner, K6, D78). Shorter than 6 m takes the 6 m value (as I100);
 * longer than 50 m the 50 m value; linear between rows.
 */
const MONOHULL_BEAM: readonly (readonly [number, number])[] = [
  [6, 3.0], [7, 3.2], [8, 3.4], [9, 3.7], [10, 3.9], [11, 4.1], [12, 4.3], [13, 4.5], [14, 4.7], [15, 4.9],
  [16, 5.2], [17, 5.3], [18, 5.5], [19, 5.7], [20, 5.9], [21, 6.2], [22, 6.3], [23, 6.5], [24, 6.7], [25, 7.0],
  [27.5, 7.5], [30, 7.6], [35, 8.2], [40, 8.8], [45, 9.4], [50, 10.0],
];

export function monohullBeam(length: number): number {
  const first = MONOHULL_BEAM[0]!;
  if (length <= first[0]) return first[1];
  for (let i = 1; i < MONOHULL_BEAM.length; i++) {
    const [l1, b1] = MONOHULL_BEAM[i]!;
    const [l0, b0] = MONOHULL_BEAM[i - 1]!;
    if (length <= l1) return b0 + ((b1 - b0) * (length - l0)) / (l1 - l0);
  }
  return MONOHULL_BEAM[MONOHULL_BEAM.length - 1]![1];
}

/** D77: how a message names the draught column. */
export const draughtColumnText = (column: DraughtColumn): string => (column === 'average' ? 'average' : '95th percentile');

/**
 * AS 3962:2020 Table 3.5, general marina berths: gangway slope at most 1:4, *"the slope that would occur
 * at a water level of CD"* (D80; 2001: 1:3.5, private pontoons 1:3). Accessible berths (1:14 / 1:8) are
 * not modelled (K5).
 */
export const GANGWAY_MAX_SLOPE = 1 / 4;

export interface As3962Input {
  layout: Pick<Layout, 'piers' | 'berths' | 'fingers'>;
  site: Site;
  params: Params;
  classes: BoatClass[];
  anchoring: Pick<AnchoringParams, 'depth' | 'lowWater' | 'highWater' | 'seabed' | 'quayLevel' | 'draughtColumn'>;
  /** Freeboard of the pontoons, m (product, else the anchoring parameter). */
  freeboard: number;
  /** Largest once-a-year significant wave height of the wave screening, m (0 = none). */
  waveHeight: number;
}

const m = (x: number) => x.toFixed(1);

export function as3962Checks(input: As3962Input): As3962Note[] {
  const { layout, site, params, classes, anchoring: a } = input;
  const notes: As3962Note[] = [];
  const active = classes.filter((c) => layout.berths.some((b) => !b.removed && b.boatClassId === c.id));

  // 3.5.2 Walkways (AS 3962:2020 Table 3.3, D79): the berth piers reached from an access pontoon are
  // secondary walkways; access pontoons and piers with their own gangway are primary, and a primary
  // walkway is not narrower than the clear width of its gangway (3.5.2; the gangway check, 3.6.1).
  const served = (pierIds: string[]) => layout.berths.filter((b) => !b.removed && pierIds.includes(b.pierId)).length;
  const walkwayNote = (id: string, what: string, width: number, length: number, kind: WalkwayKind, gangwayBerths: number | null) => {
    const table = walkwayMinWidth(length, kind);
    const gangway = gangwayBerths === null ? 0 : gangwayClearWidth(gangwayBerths);
    const min = Math.max(table, gangway);
    if (width >= min - 1e-9) return;
    const byGangway = gangway > table + 1e-9 ? `; a primary walkway is at least as wide as its gangway, ${m(gangway)} m clear for ${gangwayBerths} berths (3.5.2, 3.6.1)` : '';
    notes.push({ severity: 'warning', code: 'AS_WALKWAY_WIDTH', clause: '3.5.2', elementId: id, message: `${id}: ${what} ${m(width)} m wide on ${m(length)} m; AS 3962:2020 asks for at least ${m(min)} m (Table 3.3: 1.5 m; over 200 m 2.4 m for primary and 1.8 m for secondary walkways${byGangway}), as clear width between cleats and other fittings.` });
  };
  const pontoons = accessPontoonsOf(site);
  const viaPontoon = new Map<string, string[]>(pontoons.map((p) => [p.id, []]));
  for (const pier of layout.piers) {
    const length = distance(pier.start, pier.end);
    const link = pierShoreLink(pier, site, params.gangwayLength);
    if (link?.kind === 'gangway') {
      walkwayNote(pier.id, 'primary walkway (its own gangway to the shore)', pier.width, length, 'primary', served([pier.id]));
      continue;
    }
    walkwayNote(pier.id, link?.kind === 'access' ? 'secondary walkway (berths, reached from an access pontoon)' : 'secondary walkway (berths)', pier.width, length, 'secondary', null);
    if (link?.kind === 'access' && pontoons.length > 0) {
      const nearest = pontoons.reduce((x, p) => (distancePointToPolyline(pier.start, [p.start, p.end]) < distancePointToPolyline(pier.start, [x.start, x.end]) ? p : x));
      viaPontoon.get(nearest.id)!.push(pier.id);
    }
  }
  for (const p of pontoons) {
    walkwayNote(p.id, 'access pontoon, a primary walkway,', p.width, distance(p.start, p.end), 'primary', served(viaPontoon.get(p.id)!));
  }

  // 3.5 Fingers: length at least 0.8 L unless piled; width 900 mm uniform or tapered to 600 mm.
  if (params.fingerLengthRatio < 0.8 - 1e-9) {
    notes.push({ severity: 'warning', code: 'AS_FINGER_LENGTH', clause: '3.5.4', message: `Finger length ${params.fingerLengthRatio.toFixed(2)} × boat length; AS 3962 asks for at least 0.8 × the longest boat unless a mooring pile stands at the end of the finger.` });
  }
  // D70: the widths of the fingers in the layout (products differ in width); booms are not walkable.
  const walkable = layout.fingers.filter((f) => f.kind !== 'boom').flatMap((f) => fingerSize(f, layout.piers) ?? []);
  const narrowest = walkable.reduce((x, f) => Math.min(x, f.width), Infinity);
  const under = (w: number) => walkable.filter((f) => f.width < w - 1e-6).length;
  if (under(0.6) > 0) {
    notes.push({ severity: 'warning', code: 'AS_FINGER_WIDTH', clause: '3.5.4', message: `${under(0.6)} fingers are narrower than 0.6 m (narrowest ${narrowest.toFixed(2)} m); AS 3962: fingers 900 mm wide, or tapered to at least 600 mm.` });
  } else if (under(0.9) > 0) {
    notes.push({ severity: 'info', code: 'AS_FINGER_WIDTH', clause: '3.5.4', message: `${under(0.9)} fingers are narrower than 0.9 m (narrowest ${narrowest.toFixed(2)} m): AS 3962 gives 900 mm for uniform fingers (tapered ones at least 600 mm). Booms are not walkable fingers; boats at booms are boarded from the walkway.` });
  }

  // 3.3.2 Berth width: single berth beam + 1.0 m (up to 20 m), + 1.5 m above; double berth
  // 2 × beam + 1.0 m (up to 20 m), + 1.5 m (20.1–30 m), + 2.0 m (30.1–50 m) (AS 3962:2020, D80).
  const single = layout.berths.some((b) => !b.removed && (b.type === 'yBoom' || b.type === 'sternBuoy' || b.type === 'mixed' || params.boatsPerBay === 1));
  const longest = active.reduce((x, c) => Math.max(x, c.length), 0);
  const singleNeed = longest > 20 ? 1.5 : 1.0;
  const doubleNeed = longest > 30 ? 2.0 : longest > 20 ? 1.5 : 1.0;
  if (single && params.beamClearance < singleNeed - 1e-9) {
    notes.push({ severity: 'info', code: 'AS_BERTH_WIDTH', clause: '3.3.2', message: `Single berths (booms, stern buoys or one boat per bay) are beam + ${m(params.beamClearance)} m wide; AS 3962 gives beam + ${m(singleNeed)} m for a single berth (2 × beam + ${m(doubleNeed)} m for a double one${doubleNeed <= 1 + 1e-9 ? ', which two boats per bay at + 0.5 m each meet' : ''}). The project keeps 0.5 m (owner's choice D43).` });
  }
  if (!single && params.boatsPerBay === 2 && 2 * params.beamClearance < doubleNeed - 1e-9) {
    notes.push({ severity: 'warning', code: 'AS_BERTH_WIDTH', clause: '3.3.2', message: `Double berths are 2 × beam + ${m(2 * params.beamClearance)} m wide; AS 3962 gives 2 × beam + ${m(doubleNeed)} m.` });
  }

  // D78: boat classes narrower than the monohull beams of AS 3962:2020 Table 3.2.
  const narrowClasses = active.filter((c) => c.beam < Math.round(monohullBeam(c.length) * 10) / 10 - 1e-9);
  if (narrowClasses.length > 0) {
    notes.push({ severity: 'info', code: 'AS_BOAT_BEAM', clause: '3.3.2', message: `Boat classes narrower than the monohull beams of AS 3962:2020 Table 3.2 (95 % of boats are not wider): ${narrowClasses.map((c) => `${c.name} ${m(c.beam)} m < ${m(monohullBeam(c.length))} m`).join(', ')}. Narrower berths suit the boats of the class only.` });
  }

  // 3.1.2 Fairways: minimum 1.5 L, preferred 1.75 L.
  if (params.fairwayFactor < 1.5 - 1e-9) {
    notes.push({ severity: 'warning', code: 'AS_FAIRWAY', clause: '3.1.2', message: `Fairway ${params.fairwayFactor.toFixed(2)} × boat length; AS 3962: at least 1.5 × the longest boat using it (1.75 preferred).` });
  }

  // 3.1.1.2 Entrance channel: the greatest of 20 m, L + 2 m and 5 B; a short narrowed section at the
  // breakwaters at least the greater of 15 m and 3 B; 3.1.1.3 preferably the greater of 30 m and 6 B (D80).
  const entrance = distance(site.entrance.a, site.entrance.b);
  const widestBeam = active.reduce((x, c) => Math.max(x, c.beam), 0);
  const entranceMin = Math.max(20, longest + 2, 5 * widestBeam);
  if (entrance > 0 && active.length > 0 && entrance < entranceMin - 1e-9) {
    notes.push({ severity: 'warning', code: 'AS_ENTRANCE', clause: '3.1.1.2', message: `Entrance ${m(entrance)} m wide; AS 3962: at least ${m(entranceMin)} m (the greatest of 20 m, L + 2 m and 5 × the widest beam), preferably 30 m or 6 B, whichever is the greater (${m(Math.max(30, 6 * widestBeam))} m). Only a short section narrowed at the breakwaters may be ${m(Math.max(15, 3 * widestBeam))} m (the greater of 15 m and 3 B); a narrower channel needs "Narrow Channel" signs at its entrances.` });
  }

  // 3.6 Gangways: clear width by berths served (Table 3.4); slope at most 1:4 at the lowest water (Table 3.5).
  for (const pier of layout.piers) {
    const link = pierShoreLink(pier, site, params.gangwayLength);
    if (!link || link.kind !== 'gangway') continue;
    const served = layout.berths.filter((b) => b.pierId === pier.id && !b.removed).length;
    notes.push({ severity: 'info', code: 'AS_GANGWAY_WIDTH', clause: '3.6.1', elementId: pier.id, message: `${pier.id}: its gangway serves ${served} berths → clear width at least ${m(gangwayClearWidth(served))} m (AS 3962:2020 Table 3.4; the bill of materials takes a gangway at least this wide when the price list has one); handrails on both sides for unrestricted access.` });
    if (link.gap > params.gangwayLength - 0.5 + 1e-9) {
      notes.push({ severity: 'warning', code: 'AS_GANGWAY_REACH', clause: '3.6', elementId: pier.id, message: `${pier.id}: ${m(link.gap)} m from the shore with a ${m(params.gangwayLength)} m gangway: too little left to land on the pontoon.` });
    }
    if (a.quayLevel !== null) {
      // Rise from the deck to the quay at the lowest and the highest water.
      const rises = [a.quayLevel + a.lowWater - input.freeboard, a.quayLevel - a.highWater - input.freeboard];
      const worst = Math.max(...rises.map(Math.abs));
      const slope = worst < params.gangwayLength ? worst / Math.sqrt(params.gangwayLength ** 2 - worst ** 2) : Infinity;
      if (slope > GANGWAY_MAX_SLOPE + 1e-9) {
        notes.push({ severity: 'warning', code: 'AS_GANGWAY_SLOPE', clause: '3.6.2.2', elementId: pier.id, message: `${pier.id}: the ${m(params.gangwayLength)} m gangway rises ${m(worst)} m at the extreme water level, slope 1:${slope === Infinity ? '0' : (1 / slope).toFixed(1)}; AS 3962:2020 Table 3.5: at most 1:4 for general berths, taken at the lowest water (accessible berths 1:14 / 1:8, not checked). A longer gangway is needed (at least ${m(worst * Math.sqrt(1 + 4 ** 2))} m).` });
      }
    }
  }
  if (a.quayLevel === null && layout.piers.some((p) => pierShoreLink(p, site, params.gangwayLength)?.kind === 'gangway')) {
    notes.push({ severity: 'info', code: 'AS_GANGWAY_SLOPE', clause: '3.6.2.2', message: 'Enter the quay level above the design water level (anchoring parameters) to check the gangway slope: AS 3962:2020 allows at most 1:4 at the lowest water for general berths.' });
  }

  // 3.2.3 Depth at the berths: draught + ½ Hs + under-keel clearance at the lowest water.
  const available = a.depth - a.lowWater;
  const ukc = (draught: number) => (a.seabed === 'rock' ? 0.5 : Math.max(0.3, 0.1 * draught));
  const shallow = active
    .map((c) => ({ c, d: yachtDraught(c.length, a.draughtColumn) }))
    .map(({ c, d }) => ({ c, need: d + ukc(d) + input.waveHeight / 2 }))
    .filter((x) => x.need > available + 1e-9);
  if (shallow.length > 0) {
    notes.push({ severity: 'warning', code: 'AS_BERTH_DEPTH', clause: '3.2', message: `At the lowest water the berths have ${m(available)} m (design depth ${m(a.depth)} − low water ${m(a.lowWater)} m); AS 3962 needs the yacht draught of AS 3962:2020 Table 3.1 (${draughtColumnText(a.draughtColumn)}) + under-keel clearance (${a.seabed === 'rock' ? '0.5 m on hard bed' : 'max(0.3 m, 10 % of the draught) on soft bed'}) + ½ Hs: ${shallow.map((x) => `${x.c.name} ${m(x.need)} m`).join(', ')}. Shallower berths can be signed for shallow-draught boats (3.2.3).` });
  }

  // 5.1.2 Access from the water when the freeboard is over 500 mm.
  if (input.freeboard > 0.5 + 1e-9) {
    notes.push({ severity: 'info', code: 'AS_LADDERS', clause: '5.1.2', message: `Freeboard ${input.freeboard.toFixed(2)} m > 0.5 m: AS 3962 asks for access from the water without assistance (ladders); the bill of materials counts ladders per pier.` });
  }
  return notes;
}
