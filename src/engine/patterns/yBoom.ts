import type { BoatClass, Params } from '../model';
import { MAX_BOAT_PIER_GAP, standardFinger, type DividerChoice } from './fingerPier';
import type { BayGeometry, BerthPattern, LocalRect } from './types';

/**
 * Divider beside a boat in a Y-boom row (D34, D70): the shortest boom product at least ratio ×
 * boat length long that fits the slot, with its width; else (the boat is too long for any boom)
 * a mooring finger as in a finger pier row (`standardFinger`).
 */
export function yBoomDivider(boat: BoatClass, params: Params): DividerChoice {
  const target = params.fingerLengthRatio * boat.length;
  const slotLength = boat.length + params.lengthClearance;
  let boom: { length: number; width: number } | null = null;
  for (const p of params.boomProducts ?? []) {
    if (p.length < target - 1e-9 || p.length > slotLength + 1e-9) continue;
    if (p.maxBoat !== undefined && boat.length > p.maxBoat + 1e-9) continue;
    if (!boom || p.length < boom.length - 1e-9 || (Math.abs(p.length - boom.length) <= 1e-9 && p.width < boom.width)) boom = p;
  }
  if (boom) return { kind: 'boom', length: boom.length, width: boom.width };
  return standardFinger(target, slotLength, params, boat.length);
}

/**
 * Y-boom berths (aisapaikka, D34): one boat per bay between two dividers,
 *   divider | slot | divider | slot | …
 * Slot as in finger piers (beam + clearance, length + clearance). The dividers beside a boat
 * are booms or, for long boats, fingers (`yBoomDivider`). A shared divider takes the longer
 * length and the wider extent (fill.ts).
 */
export const yBoomPattern: BerthPattern = {
  id: 'yBoom',
  berthType: 'yBoom',

  boatsPerBay: () => 1,

  slotLength: (boat, params) => boat.length + params.lengthClearance,

  bay(boats: BoatClass[], s: number, params: Params): BayGeometry {
    if (boats.length !== 1) throw new Error(`A Y-boom bay holds one boat, got ${boats.length}`);
    const boat = boats[0]!;
    const divider = yBoomDivider(boat, params);
    const kind = divider.kind ? { kind: divider.kind } : {};
    const gap = Math.min(MAX_BOAT_PIER_GAP, params.lengthClearance / 2);
    const slotWidth = boat.beam + params.beamClearance;
    const s0 = s + divider.width;
    const slot: LocalRect = { s0, s1: s0 + slotWidth, d0: 0, d1: boat.length + params.lengthClearance };
    const side = params.beamClearance / 2;
    const opening: LocalRect = { s0: s, s1: s0, d0: 0, d1: divider.length, ...kind };
    const closing: LocalRect = { s0: slot.s1, s1: slot.s1 + divider.width, d0: 0, d1: divider.length, ...kind };
    return {
      advance: slot.s1 - s,
      footprint: closing.s1 - s,
      dividers: [opening, closing],
      berths: [{ boatClassId: boat.id, slot, boat: { s0: slot.s0 + side, s1: slot.s1 - side, d0: gap, d1: gap + boat.length } }],
    };
  },
};
