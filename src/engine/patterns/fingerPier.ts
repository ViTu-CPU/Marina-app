import type { BoatClass, DividerProduct, Params } from '../model';
import type { BayBerth, BayGeometry, BerthPattern, LocalRect } from './types';

/**
 * Largest gap left between the pier edge and the boat (SPEC §4: "touching the pier side
 * minus a small gap"). Assumption for drawing only; it does not affect berth counts.
 */
export const MAX_BOAT_PIER_GAP = 0.2;

/**
 * Finger length for a wanted length `target` (m) and the longest that fits, `maxLength` (the
 * slot length): the shortest of the standard `lengths` that is at least `target` and at most
 * `maxLength`; `target` itself when there is none (a custom length) or no list (D29, I67).
 */
export function standardFingerLength(target: number, maxLength: number, lengths: readonly number[]): number {
  let best = Infinity;
  for (const l of lengths) if (l >= target - 1e-9 && l <= maxLength + 1e-9 && l < best) best = l;
  return Number.isFinite(best) ? best : target;
}

/** D70: a product list sorted by length then width, without repeated entries. */
export function normalizeProducts(list: readonly DividerProduct[]): DividerProduct[] {
  const seen = new Set<string>();
  const out: DividerProduct[] = [];
  for (const p of [...list].sort((a, b) => a.length - b.length || a.width - b.width || (a.maxBoat ?? Infinity) - (b.maxBoat ?? Infinity))) {
    const key = `${p.length}|${p.width}|${p.maxBoat ?? ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push({ length: p.length, width: p.width, ...(p.maxBoat === undefined ? {} : { maxBoat: p.maxBoat }) });
    }
  }
  return out;
}

/** A finger or boom chosen for a bay (D70). */
export interface DividerChoice {
  kind?: 'boom' | 'pontoon';
  length: number;
  width: number;
}

/**
 * The finger for a wanted length `target` and the longest that fits, `maxLength` (D29, D70), next
 * to boats of at most `boatLength` (D71: a product with `maxBoat` serves only boats up to it):
 * - the shortest of `params.fingerProducts` that is at least `target` and at most `maxLength`
 *   long (ties: the narrower), with that product's width;
 * - a boat too long for every product gets a pontoon of the pier series as its finger: the
 *   shortest pier module that fits as `standardFingerLength` picks it, `mainPierWidth` wide;
 * - otherwise (no product fits the slot, or an empty list) a finger of a special length,
 *   `target` long and `fingerWidth` wide.
 */
export function standardFinger(target: number, maxLength: number, params: Pick<Params, 'fingerProducts' | 'fingerWidth' | 'pierModuleLengths' | 'mainPierWidth'>, boatLength: number): DividerChoice {
  const products = params.fingerProducts ?? [];
  let best: { length: number; width: number } | null = null;
  for (const p of products) {
    if (p.length < target - 1e-9 || p.length > maxLength + 1e-9) continue;
    if (p.maxBoat !== undefined && boatLength > p.maxBoat + 1e-9) continue;
    if (!best || p.length < best.length - 1e-9 || (Math.abs(p.length - best.length) <= 1e-9 && p.width < best.width)) best = p;
  }
  if (best) return { length: best.length, width: best.width };
  const longest = products.reduce((x, p) => Math.max(x, p.length), 0);
  if (products.length > 0 && target > longest + 1e-9) {
    return { kind: 'pontoon', length: standardFingerLength(target, maxLength, params.pierModuleLengths ?? []), width: params.mainPierWidth };
  }
  return { length: target, width: params.fingerWidth };
}

/**
 * Finger pier berths (SPEC §4): along the pier, bays repeat as
 *   finger | slot | (slot) | finger | …
 * - slot width  = boat beam + beamClearance
 * - slot length = boat length + lengthClearance (perpendicular to the main pier)
 * - finger = fingerLengthRatio × length of the longer boat next to it, rounded up to a
 *   standard product with its width (D29, D70, `standardFinger`)
 */
export const fingerPierPattern: BerthPattern = {
  id: 'fingerPier',
  berthType: 'finger',

  boatsPerBay: (params) => params.boatsPerBay,

  slotLength: (boat, params) => boat.length + params.lengthClearance,

  bay(boats: BoatClass[], s: number, params: Params): BayGeometry {
    if (boats.length < 1 || boats.length > params.boatsPerBay) {
      throw new Error(`A finger pier bay holds 1..${params.boatsPerBay} boats, got ${boats.length}`);
    }
    const longest = Math.max(...boats.map((b) => b.length));
    const finger = standardFinger(params.fingerLengthRatio * longest, longest + params.lengthClearance, params, longest);
    const gap = Math.min(MAX_BOAT_PIER_GAP, params.lengthClearance / 2);
    const kind = finger.kind ? { kind: finger.kind } : {};

    const berths: BayBerth[] = [];
    let cursor = s + finger.width;
    for (const boat of boats) {
      const slotWidth = boat.beam + params.beamClearance;
      const slot: LocalRect = {
        s0: cursor,
        s1: cursor + slotWidth,
        d0: 0,
        d1: boat.length + params.lengthClearance,
      };
      const side = params.beamClearance / 2;
      berths.push({
        boatClassId: boat.id,
        slot,
        boat: { s0: slot.s0 + side, s1: slot.s1 - side, d0: gap, d1: gap + boat.length },
      });
      cursor += slotWidth;
    }

    const opening: LocalRect = { s0: s, s1: s + finger.width, d0: 0, d1: finger.length, ...kind };
    const closing: LocalRect = { s0: cursor, s1: cursor + finger.width, d0: 0, d1: finger.length, ...kind };
    return {
      advance: cursor - s,
      footprint: cursor + finger.width - s,
      dividers: [opening, closing],
      berths,
    };
  },
};
