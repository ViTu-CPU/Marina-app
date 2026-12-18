/**
 * Advisory checks against the California Department of Boating and Waterways, *Layout & Design
 * Guidelines for Marina Berthing Facilities* (July 2005) (DECISIONS I132; docs/RESEARCH.md §9.3.1).
 * A US guideline for projects the Department funds, not a Finnish requirement: the notes never
 * change a layout's status and are not a compliance check. Feet are converted at 0.3048 m.
 */
import type { AnchoringParams } from './anchoring';
import type { As3962Note } from './as3962';
import { draughtColumnText, gangwayClearWidth, yachtDraught } from './as3962';
import { distance, distancePointToPolyline } from './geometry';
import type { BoatClass, Layout, Params, Site } from './model';
import { WIND_CD, windPressure } from './mooring';
import { fingerSize } from './rows';
import { accessPontoonsOf, gangwayPositions, pierPolygon, pierShoreLink, SHORE_TOLERANCE, shorelinesOf } from './site';

/** Same shape as the AS 3962 notes ('warning': the layout does not meet the guideline's value). */
export type Dbw2005Note = As3962Note;

const FT = 0.3048;
const ft = (x: number) => x * FT;
const m = (x: number) => x.toFixed(1);

/** Table C-1: minimum clear finger width by finger length (accessible fingers 5 ft are not modelled). */
export function dbwFingerWidth(length: number): number {
  if (length >= ft(120)) return ft(8);
  if (length >= ft(80)) return ft(6);
  if (length >= ft(60)) return ft(5);
  if (length >= ft(36)) return ft(4);
  if (length >= ft(20)) return ft(3);
  return ft(2.5);
}

/** Table C-2: minimum clear main walkway width by walkway length. */
export const dbwMainWalkwayWidth = (length: number): number => (length >= ft(300) ? ft(8) : ft(6));

/**
 * Table C-3: minimum marginal walkway width by length; 8 ft from the start when the main walkways
 * it serves have no gangways of their own.
 */
export function dbwMarginalWalkwayWidth(length: number, servesPiersWithoutGangways: boolean): number {
  if (length > ft(800)) return ft(12);
  if (length > ft(600)) return ft(10);
  if (length > ft(300) || servesPiersWithoutGangways) return ft(8);
  return ft(6);
}

/** Table B-3, sailboat column (the deeper): minimum berth depth by berth (finger) length; null over 65 ft. */
export function dbwBerthDepth(berthLength: number): number | null {
  if (berthLength <= ft(45)) return ft(6);
  if (berthLength <= ft(55)) return ft(8);
  if (berthLength <= ft(65)) return ft(10);
  return null;
}

export interface Dbw2005Input {
  layout: Pick<Layout, 'piers' | 'berths' | 'fingers'>;
  site: Site;
  params: Params;
  classes: BoatClass[];
  anchoring: Pick<AnchoringParams, 'depth' | 'lowWater' | 'windSpeed' | 'draughtColumn'>;
}

export function dbw2005Checks(input: Dbw2005Input): Dbw2005Note[] {
  const { layout, site, params, classes, anchoring: a } = input;
  const notes: Dbw2005Note[] = [];
  const active = classes.filter((c) => layout.berths.some((b) => !b.removed && b.boatClassId === c.id));
  const longest = active.reduce((x, c) => Math.max(x, c.length), 0);

  // B3, Table B-2: fairway 1.75 L_b (L_b = the boat length when boats are longer than the fingers, I130).
  if (params.fairwayFactor < 1.75 - 1e-9) {
    notes.push({ severity: 'warning', code: 'DBW_FAIRWAY', clause: 'B3', message: `Fairway ${params.fairwayFactor.toFixed(2)} × boat length; DBW Table B-2: at least 1.75 × the longest berth (the boat length where boats overhang the fingers), 1.50 × the longest side-tied boat beside side-ties.` });
  }

  // B2, Table B-1: entrance channel bottom width at least 75 ft.
  const entrance = distance(site.entrance.a, site.entrance.b);
  if (entrance > 0 && active.length > 0 && entrance < ft(75) - 1e-9) {
    notes.push({ severity: 'warning', code: 'DBW_ENTRANCE', clause: 'B2', message: `Entrance ${m(entrance)} m wide; DBW Table B-1: entrance and interior channels at least 75 ft (${m(ft(75))} m) bottom width.` });
  }

  // B2, B4.1, Tables B-1 and B-3: depths below design low water (one design depth for the site, D16).
  if (active.length > 0) {
    const available = a.depth - a.lowWater;
    const draught = yachtDraught(longest, a.draughtColumn);
    const fairwayNeed = Math.max(draught + ft(2), ft(4));
    const walkable = layout.fingers.filter((f) => f.kind !== 'boom').flatMap((f) => fingerSize(f, layout.piers) ?? []);
    const berthLength = walkable.reduce((x, f) => Math.max(x, f.length), 0);
    const berthNeed = berthLength > 0 ? dbwBerthDepth(berthLength) : null;
    const short: string[] = [];
    if (berthNeed !== null && available < berthNeed - 1e-9) short.push(`berths with ${m(berthLength)} m fingers ${m(berthNeed)} m (Table B-3)`);
    if (available < fairwayNeed - 1e-9) short.push(`fairways ${m(fairwayNeed)} m (Table B-1: 2 ft below the deepest draught, ${m(draught)} m for ${m(longest)} m yachts after AS 3962:2020 Table 3.1, ${draughtColumnText(a.draughtColumn)}, at least 4 ft)`);
    if (short.length > 0) {
      notes.push({ severity: 'warning', code: 'DBW_DEPTH', clause: 'B2, B4.1', message: `At design low water the site has ${m(available)} m (design depth ${m(a.depth)} − low water ${m(a.lowWater)} m); DBW asks for ${short.join('; ')}, plus any silt allowance (B1.1).` });
    }
    if (berthLength > ft(65)) {
      notes.push({ severity: 'info', code: 'DBW_DEPTH', clause: 'B4.1', message: `Fingers of ${m(berthLength)} m: DBW Table B-3 leaves berths over 65 ft (${m(ft(65))} m) to a site-specific determination.` });
    }
  }

  // B4.2–B4.3: berth width "generally based on average boat beams + 2 feet"; double berth = 2 single berths.
  if (active.length > 0 && params.beamClearance < ft(2) - 1e-9) {
    notes.push({ severity: 'info', code: 'DBW_BERTH_WIDTH', clause: 'B4.2', message: `Berths are beam + ${m(params.beamClearance)} m wide per boat; DBW: berth widths are "generally based on average boat beams + 2 feet" (+ ${m(ft(2))} m), a double berth twice a single one (2 × beam + ${m(2 * ft(2))} m). The project keeps its clearance (owner's choice D39, D43).` });
  }

  // C1.1, Table C-1: clear finger width by finger length (booms are not walkable fingers).
  const narrow = new Map<string, { length: number; width: number; need: number; n: number }>();
  for (const f of layout.fingers) {
    if (f.kind === 'boom') continue;
    const size = fingerSize(f, layout.piers);
    if (!size) continue;
    const need = dbwFingerWidth(size.length);
    if (size.width >= need - 1e-6) continue;
    const key = `${size.length.toFixed(2)}|${size.width.toFixed(2)}`;
    const entry = narrow.get(key) ?? { ...size, need, n: 0 };
    entry.n++;
    narrow.set(key, entry);
  }
  if (narrow.size > 0) {
    const list = [...narrow.values()].sort((x, y) => x.length - y.length);
    const total = list.reduce((t, x) => t + x.n, 0);
    notes.push({ severity: 'warning', code: 'DBW_FINGER_WIDTH', clause: 'C1.1', message: `${total} fingers are narrower than DBW Table C-1 gives for their length: ${list.map((x) => `${x.n} of ${m(x.length)} m length × ${x.width.toFixed(2)} m width (DBW ${m(x.need)} m)`).join('; ')}. Table C-1 (clear width, walers included): below 20 ft (${m(ft(20))} m) ${m(ft(2.5))} m, from 20 ft ${m(ft(3))} m, from 36 ft (${m(ft(36))} m) ${m(ft(4))} m, from 60 ft (${m(ft(60))} m) ${m(ft(5))} m; accessible fingers ${m(ft(5))} m. Wider products (or a pontoon) can be entered in the finger products.` });
  }

  // C1.2, Table C-2: main walkways.
  for (const pier of layout.piers) {
    const length = distance(pier.start, pier.end);
    const need = dbwMainWalkwayWidth(length);
    if (pier.width < need - 1e-6) {
      notes.push({ severity: 'warning', code: 'DBW_WALKWAY_WIDTH', clause: 'C1.2', elementId: pier.id, message: `${pier.id}: main walkway ${m(pier.width)} m wide on ${m(length)} m; DBW Table C-2: clear width at least ${m(need)} m (6 ft below 300 ft = ${m(ft(300))} m, 8 ft from it).` });
    }
    if (length > ft(700) + 1e-6) {
      notes.push({ severity: 'info', code: 'DBW_WALKWAY_LENGTH', clause: 'C1.2.2', elementId: pier.id, message: `${pier.id}: ${m(length)} m long; DBW: "700 feet is a practical maximum length of a main walkway" (${m(ft(700))} m).` });
    }
  }
  if (layout.piers.some((p) => distance(p.start, p.end) >= ft(300))) {
    notes.push({ severity: 'info', code: 'DBW_CLEAR_WIDTH', clause: 'C1.2.1.1', message: `DBW counts the clear walking width; the pier width of the layout is the product's overall width. Check the deck width against ${m(ft(8))} m for walkways from ${m(ft(300))} m (e.g. Marinetek Premier 2700: 2.7 m overall, 2.4 m structure width, catalogue 2012 p. 40).` });
  }

  // C1.3, Table C-3: marginal walkways = access pontoons; the piers on them have no gangways of their own.
  const pontoons = accessPontoonsOf(site);
  const attached = new Map<string, string[]>();
  for (const p of pontoons) {
    const ring = pierPolygon(p.start, p.end, p.width);
    const edge = [...ring, ring[0]!];
    attached.set(
      p.id,
      layout.piers.filter((pier) => distancePointToPolyline(pier.start, edge) <= SHORE_TOLERANCE + pier.width / 2).map((pier) => pier.id),
    );
  }
  for (const p of pontoons) {
    const length = distance(p.start, p.end);
    const piers = attached.get(p.id) ?? [];
    const need = dbwMarginalWalkwayWidth(length, piers.length > 0);
    if (p.width < need - 1e-6) {
      notes.push({ severity: 'warning', code: 'DBW_MARGINAL_WIDTH', clause: 'C1.3', elementId: p.id, message: `${p.id}: access pontoon (marginal walkway) ${m(p.width)} m wide on ${m(length)} m${piers.length > 0 ? `, serving ${piers.length} piers without gangways of their own` : ''}; DBW Table C-3: at least ${m(need)} m (6 ft up to 300 ft when the main walkways have their own gangways; 8 ft over 300 ft or when they have not; 10 ft over 600 ft; 12 ft over 800 ft).` });
    }
    if (length > ft(1000) + 1e-6) {
      notes.push({ severity: 'info', code: 'DBW_MARGINAL_LENGTH', clause: 'C1.3.2', elementId: p.id, message: `${p.id}: ${m(length)} m long; DBW: 1,000 ft (${m(ft(1000))} m) is a practical maximum length of a marginal walkway.` });
    }
  }

  // C2.4.1: wind on docks and boats not less than 15 psf. The loads follow the sizing spec (D64).
  const psf15 = 15 * 47.880259;
  const low = windPressure(a.windSpeed) * 1000 * WIND_CD.vesselBow;
  const high = windPressure(a.windSpeed) * 1000 * WIND_CD.vesselBeam;
  if (layout.piers.length > 0 && high < psf15 - 1e-6) {
    const speedFor = (cd: number) => Math.sqrt(psf15 / 1000 / (0.0006 * cd));
    notes.push({ severity: 'info', code: 'DBW_WIND', clause: 'C2.4.1', message: `At the design wind ${m(a.windSpeed)} m/s the wind pressure on the boats is ${Math.round(low)}–${Math.round(high)} Pa (AS 3962 q_z = 0.0006 V², C_D ${WIND_CD.vesselBow}–${WIND_CD.vesselBeam}); DBW: "not less than 15#/ft²" = ${Math.round(psf15)} Pa, reached at about ${m(speedFor(WIND_CD.vesselBeam))}–${m(speedFor(WIND_CD.vesselBow))} m/s. The loads follow the sizing specification (D64) and are not changed.` });
  }

  // D2.2: mooring piles in double berths over 36 ft (berth length = finger length, B4.1.2).
  if (params.boatsPerBay === 2 && (params.berthType === 'finger' || params.berthType === 'mixed')) {
    const long = layout.fingers.filter((f) => f.kind !== 'boom' && (fingerSize(f, layout.piers)?.length ?? 0) > ft(36) + 1e-6).length;
    if (long > 0) {
      notes.push({ severity: 'info', code: 'DBW_MOORING_PILE', clause: 'D2.2', message: `${long} fingers longer than 36 ft (${m(ft(36))} m) with two boats per bay; DBW: "Mooring piles are sometimes provided in double berths over 36 feet long" (they keep the boats off the docks and apart).` });
    }
  }

  // F2.1: two gangways per separately reached section are desirable.
  if (shorelinesOf(site).length > 0) {
    const single: string[] = [];
    let sections = 0;
    for (const p of pontoons) {
      sections++;
      if (gangwayPositions(p).length < 2) single.push(p.id);
    }
    const onPontoon = new Set([...attached.values()].flat());
    for (const pier of layout.piers) {
      if (onPontoon.has(pier.id)) continue;
      const link = pierShoreLink(pier, site, params.gangwayLength);
      if (link?.kind !== 'gangway') continue;
      sections++;
      single.push(pier.id);
    }
    if (single.length > 0) {
      notes.push({ severity: 'info', code: 'DBW_GANGWAYS', clause: 'F2.1', message: `${single.length} of ${sections} separately reached sections have one gangway (${single.join(', ')}); DBW: "it is desirable to have a minimum of two gangways serving a marina, or an individual section of a marina that is not accessible from other marina sections" (emergency exit), weighed against cost and permits (commentary).` });
    }
  }

  // F2.4: recommended minimum clear gangway width 36 in, wider than AS 3962 Table 3.3 for up to 2 berths.
  for (const pier of layout.piers) {
    const link = pierShoreLink(pier, site, params.gangwayLength);
    if (link?.kind !== 'gangway') continue;
    const served = layout.berths.filter((b) => b.pierId === pier.id && !b.removed).length;
    if (gangwayClearWidth(served) < 0.0254 * 36 - 1e-6) {
      notes.push({ severity: 'info', code: 'DBW_GANGWAY_WIDTH', clause: 'F2.4', elementId: pier.id, message: `${pier.id}: its gangway serves ${served} berths, for which AS 3962 Table 3.3 allows ${m(gangwayClearWidth(served))} m; DBW: "Recommended minimum clear gangway width is 36 inches" (${m(0.0254 * 36)} m).` });
    }
  }
  return notes;
}
