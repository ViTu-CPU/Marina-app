import type { BoatClass, CostSettings, MapBackground, ObjectiveSettings, Params, SiteDepthSettings } from './model';

/**
 * Default dock and fairway parameters (SPEC §4).
 *
 * These are ASSUMPTIONS for a feasibility-level study, not values taken from any
 * standard. They must be reviewed by a qualified marina engineer. Only `fairwayFactor`
 * follows a published guideline: 1.75 L_b, the minimum fairway width without side-ties in
 * California DBW, Layout and Design Guidelines for Marina Berthing Facilities (2005),
 * Table B-2 (DECISIONS D27). SPEC §4 had 1.5.
 */
export const DEFAULT_PARAMS: Params = {
  // D44: Marinetek Premier 2700 (M2712PE / M2716PE / M2720PE): width with fenders 2,7 m, modules
  // 12,20 / 16,05 / 19,90 m (brochure, modification date 14.11.2014, marinetek.hr, read 2026-11-15).
  mainPierWidth: 2.7,
  pierSeries: 'premier2700',
  pierModuleLengths: [19.9, 16.05, 12.2],
  // D70: width of fingers of a special length only (SPEC §4 default); standard fingers take the
  // product width below.
  fingerWidth: 0.8,
  fingerLengthRatio: 0.8,
  // D29, I70, D70, D71: Marinetek's standard models with their published widths (brochures,
  // modification date 14.11.2014, marinetek.hr, read 2026-11-15): Steel Boat Boom FN500 5 m × 0,35 m,
  // as a finger only for boats up to 5 m (owner: "aisa ok alle 5m paikoilla"); Steel Mooring Fingers
  // FN6000/FN8000/FN10000/FN12000 6/8/10/12 m × 0,7 m. Longer boats get a pontoon finger of the pier
  // series (Premier 2700: 16,05 / 19,90 × 2,7 m; owner D71).
  fingerProducts: [
    { length: 5, width: 0.35, maxBoat: 5 },
    { length: 6, width: 0.7 },
    { length: 8, width: 0.7 },
    { length: 10, width: 0.7 },
    { length: 12, width: 0.7 },
  ],
  // D51: 'mixed' (Y-booms for small boats, fingers for the longer ones) is offered; finger piers stay
  // the default because mixed rows were not more efficient on the demos (I98).
  berthType: 'finger',
  // D34, D70: Marinetek's Steel Boat Booms FN500 5 m × 0,35 m and the decked FN600K/FN700K
  // 6/7 m × 0,4 m (brochure, marinetek.hr, read 2026-11-15).
  boomProducts: [
    { length: 5, width: 0.35 },
    { length: 6, width: 0.4 },
    { length: 7, width: 0.4 },
  ],
  // D35, I78: stern buoy at boat length + 1 × water depth (Suomen Laiturikauppa); Top Marine
  // gives 3 × depth.
  buoyDepthFactor: 1,
  boatsPerBay: 2,
  // D39: owner's choice; Svenska Båtunionen's Hamnhandboken 2016 Tabell 2 gives 0.7–0.8 m, less
  // 0.2 m in a sheltered, cramped harbour.
  beamClearance: 0.5,
  lengthClearance: 0.5,
  fairwayFactor: 1.75,
  fairwayMin: 8.0,
  // D38: between rows of stern buoys "Minimibredden kan sättas till ca 2,5 gånger båtlängden men
  // bör vara minst 20 meter" (Svenska Båtunionen, Hamnhandboken 2016, §2.32).
  buoyFairwayFactor: 2.5,
  buoyFairwayMin: 20,
  obstacleClearance: 2.0,
  maxMainPierLength: 150,
  orientation: 'auto',
  shoreOffset: 0,
  // D49: owner: "if not told differently, use default: gangway 6m, pier 4m off from the shore wall".
  shoreGap: 4,
  gangwayLength: 6,
  berthTarget: 'share',
};

/**
 * Default boat mix (SPEC §9). Beams from the monohulls of AS 3962:2020 Table 3.2 (owner, K6, D78;
 * `monohullBeam`): 5 m is below the table and takes its 6 m beam (as I100). Before D78: 2.0, 2.5, 3.0, 3.5 m.
 */
export const DEFAULT_BOAT_CLASSES: BoatClass[] = [
  { id: 'c5', name: '5 m', length: 5.0, beam: 3.0, color: '#38bdf8', share: 0.3, count: 30 },
  { id: 'c7', name: '7 m', length: 7.0, beam: 3.2, color: '#34d399', share: 0.35, count: 35 },
  { id: 'c9', name: '9 m', length: 9.0, beam: 3.7, color: '#fbbf24', share: 0.25, count: 25 },
  { id: 'c12', name: '12 m', length: 12.0, beam: 4.3, color: '#f87171', share: 0.1, count: 10 },
];

export const DEFAULT_OBJECTIVE: ObjectiveSettings = {
  id: 'maxCapacity',
  targetBerths: 0,
  weights: { capacity: 1, pontoon: 1, fairway: 1 },
};

/** Number of alternatives returned by the generator (SPEC §5.8). */
export const DEFAULT_TOP_N = 5;

/** Default product choices (D24): everything chosen automatically from the built-in price list. */
/**
 * I121: the anchoring design depth follows the depth lookup around the site position; the rays are
 * 200 m long (Assumption, about the extent of a small marina).
 */
/**
 * U36: a new project opens on OpenStreetMap at the centre of Helsinki, Senate Square
 * (60.16944 N, 24.95250 E: https://en.wikipedia.org/wiki/Senate_Square,_Helsinki, read 2026-11-24;
 * latlong.net gives 60.169716, 24.952087). The local origin (0, 0) lies there.
 */
export const DEFAULT_START_MAP: MapBackground = { provider: 'osm', lat: 60.16944, lon: 24.9525, opacity: 0.8, startMap: true };

export const DEFAULT_SITE_DEPTH: SiteDepthSettings = { auto: true, radius: 200, result: null };

export const DEFAULT_COST: CostSettings = { priceList: null, pontoonSeries: '', fingerSeries: '', boomSeries: '', gangwaySeries: '' };
