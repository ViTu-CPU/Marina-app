/**
 * D81 (backlog B2): ice data, reported only and never designed. The user gives the ice thickness;
 * the tool shows orders of magnitude from
 *
 *   Eranti, E. (2023). Sisävesi- ja rannikkorakenteiden jääkuormat. Väyläviraston julkaisuja 86/2023.
 *   Väylävirasto, Helsinki. ISBN 978-952-405-132-3.
 *
 * Section and page numbers below are those printed in the report. None of these values is a design
 * load of a floating pier: ice loads need their own study (RIL 201-3-2013, not used here).
 */
import type { Issue } from './model';

/** The report the ice data comes from. */
export const ICE_SOURCE = 'Väylävirasto 86/2023';

/**
 * 3.1, p. 22: "Suuruusluokka-arvio erillisen paalun … pystysuuntaisesta jääkuormasta on Suomen
 * olosuhteissa P = h² (MN), missä h on jään paksuus metreissä." Returned in kN.
 */
export const pileVerticalIceKn = (h: number): number => 1000 * Math.max(0, h) ** 2;

/**
 * Thermal ice pressure on bridge foundations, kN/m: 100 kN/m at most (Tornionjoki, 4.2, p. 49; the
 * bridge load guidance applied to foundation T3 of Kirjalansalmi, 4.3, p. 54), half of it (50 kN/m)
 * for the other foundations (4.3, p. 54). A comparison, not a value for pontoons.
 */
export const THERMAL_ICE_REFERENCE_KN_PER_M = [50, 100] as const;

/** 4.5, p. 64: rule of thumb for ice held by shores and structures in severe winds, kN/m per km of open water. */
export const WIND_ICE_KN_PER_M_PER_KM = 1;

export interface IceInput {
  /** Ice thickness, m (0 = not given). */
  thickness: number;
  /** D17: the pontoons stay in the water over winter. */
  winterInWater: boolean;
  /** The longest pontoon of the plan (main pier, access pontoon or breakwater), when there is one. */
  longest: { id: string; length: number } | null;
  /** Piles of the plan (guide piles and finger end piles). */
  piles: number;
}

/**
 * D81: the ice warning of the anchoring plan. With a thickness: the orders of magnitude of the report.
 * Without one and with the pontoons in the water over winter (D17): a request for the thickness with
 * reference values.
 */
export function iceIssues(input: IceInput): Issue[] {
  const h = input.thickness;
  if (!(h > 0)) {
    if (!input.winterInWater) return [];
    return [
      {
        severity: 'warning',
        code: 'ICE_THICKNESS_NOT_GIVEN',
        message:
          'Pontoons stay in the water over winter (D17): give the ice thickness to see the ice data of Väylävirasto 86/2023. For scale: the largest fast ice of the Gulf of Finland was 0.1–0.4 m in the mild winter 2022/23 (FMI); 0.6 m once in 50 years in the Southwest archipelago (Väylävirasto 86/2023, 5.2).',
      },
    ];
  }
  const [lo, hi] = THERMAL_ICE_REFERENCE_KN_PER_M;
  const P = pileVerticalIceKn(h);
  const piles = input.piles > 0 ? `; the plan has ${input.piles} piles (guide piles and finger end piles)` : '';
  const along = input.longest
    ? `, ${(lo * input.longest.length).toFixed(0)}–${(hi * input.longest.length).toFixed(0)} kN along the longest pontoon (${input.longest.id}, ${input.longest.length.toFixed(1)} m)`
    : '';
  return [
    {
      severity: 'warning',
      code: 'ICE_DATA',
      message:
        `Ice ${h.toFixed(1)} m thick: orders of magnitude from Väylävirasto 86/2023, reported only, not designed. ` +
        `Ice frozen to a pile lifts or presses it by about h² MN = ${P.toFixed(0)} kN when the water level changes; the full load needs a change of about 0.2–0.3 m (3.1)${piles}. ` +
        `Thermal ice pressure on bridge foundations is ${lo}–${hi} kN/m (4.2, 4.3)${along}: a comparison, not a value for pontoons; it needs bare ice with room to expand and a shore holding it on the other side (2.6). ` +
        `Ice pushed by severe winds: about ${WIND_ICE_KN_PER_M_PER_KM} kN/m per km of open water (4.5). ` +
        'Floating pontoons take the energy of a drifting ice floe first by the stretch of their chains, then by their anchors sliding, when damage begins; pontoon piers are not usually built in very dynamic ice conditions (5.2).',
    },
  ];
}
