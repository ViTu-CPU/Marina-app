/**
 * U41: the berth list of an alternative: every berth with its pier, side, boat class, the size of
 * its slot and the finger (or boom, or pontoon finger) beside it; a summary per pier for the report
 * and the whole list as an Excel workbook for the harbour operator. Lengths in m.
 */
import { writeXlsx, type CellValue } from '../../catalog/xlsx';
import { distance } from '../../engine/geometry';
import type { BoatClass, Layout, Project } from '../../engine/model';
import { rowFrame, toLocalRect } from '../../engine/rows';
import { DISCLAIMER } from '../../state/projectFile';

export interface BerthRow {
  id: string;
  pierId: string;
  side: 'left' | 'right';
  classId: string;
  className: string;
  boatLength: number;
  boatBeam: number;
  /** Slot (water reserved for the boat): width along the pier, length out from it, m. */
  slotWidth: number;
  slotLength: number;
  /** The longer divider beside the slot, or null (e.g. stern-buoy berths). */
  divider: { kind: 'finger' | 'boom' | 'pontoon'; length: number; width: number } | null;
}

/** Every berth that is not removed, in pier order and along each pier. */
export function berthRows(layout: Pick<Layout, 'piers' | 'berths' | 'fingers'>, classes: readonly BoatClass[]): BerthRow[] {
  const cls = new Map(classes.map((c) => [c.id, c]));
  const out: (BerthRow & { s: number; pierIndex: number })[] = [];
  layout.piers.forEach((pier, pierIndex) => {
    const frame = rowFrame(pier, 'left');
    const fingers = layout.fingers
      .filter((f) => f.pierId === pier.id)
      .map((f) => ({ f, r: toLocalRect(f.shape, frame) }));
    for (const b of layout.berths) {
      if (b.pierId !== pier.id || b.removed) continue;
      const r = toLocalRect(b.slot, frame);
      const sideSign = r.d0 + r.d1 >= 0 ? 1 : -1;
      const near = fingers.filter(({ r: fr }) => (fr.d0 + fr.d1 >= 0 ? 1 : -1) === sideSign && (Math.abs(fr.s1 - r.s0) < 0.05 || Math.abs(fr.s0 - r.s1) < 0.05));
      const best = near.reduce<(typeof near)[number] | null>((a, x) => (!a || x.r.d1 - x.r.d0 > a.r.d1 - a.r.d0 ? x : a), null);
      const c = cls.get(b.boatClassId);
      out.push({
        id: b.id,
        pierId: pier.id,
        side: b.side,
        classId: b.boatClassId,
        className: c?.name ?? b.boatClassId,
        boatLength: c?.length ?? 0,
        boatBeam: c?.beam ?? 0,
        slotWidth: r.s1 - r.s0,
        slotLength: r.d1 - r.d0,
        divider: best ? { kind: best.f.kind ?? 'finger', length: best.r.d1 - best.r.d0, width: best.r.s1 - best.r.s0 } : null,
        s: r.s0,
        pierIndex,
      });
    }
  });
  out.sort((a, b) => a.pierIndex - b.pierIndex || (a.side === b.side ? 0 : a.side === 'left' ? -1 : 1) || a.s - b.s);
  return out.map(({ s: _s, pierIndex: _p, ...row }) => row);
}

export interface PierSummary {
  pierId: string;
  length: number;
  /** Berths per boat class id. */
  byClass: Record<string, number>;
  total: number;
}

/** Berths per pier and boat class, with the pier length. */
export function pierSummaries(layout: Pick<Layout, 'piers' | 'berths'>): PierSummary[] {
  return layout.piers.map((p) => {
    const byClass: Record<string, number> = {};
    let total = 0;
    for (const b of layout.berths) {
      if (b.pierId !== p.id || b.removed) continue;
      byClass[b.boatClassId] = (byClass[b.boatClassId] ?? 0) + 1;
      total++;
    }
    return { pierId: p.id, length: distance(p.start, p.end), byClass, total };
  });
}

const r2 = (x: number) => Math.round(x * 100) / 100;
const r1 = (x: number) => Math.round(x * 10) / 10;

/** The berth list as an Excel workbook: per pier, and every berth. */
export function berthListWorkbook(project: Project, layout: Layout, date: string): Uint8Array {
  const rows = berthRows(layout, project.boatClasses);
  const active = project.boatClasses.filter((c) => rows.some((r) => r.classId === c.id));
  const piers = pierSummaries(layout);
  const summary: CellValue[][] = [
    ['Marina Layout Planner – berth list'],
    [DISCLAIMER],
    [],
    ['Project', project.name],
    ['Alternative', layout.name],
    ['Date', date],
    ['Berths', rows.length],
    [],
    ['Pier', 'Length (m)', ...active.map((c) => c.name), 'Berths'],
    ...piers.map((p) => [p.pierId, r1(p.length), ...active.map((c) => p.byClass[c.id] ?? 0), p.total]),
    ['Total', r1(piers.reduce((t, p) => t + p.length, 0)), ...active.map((c) => piers.reduce((t, p) => t + (p.byClass[c.id] ?? 0), 0)), rows.length],
  ];
  const list: CellValue[][] = [
    ['Berth', 'Pier', 'Side', 'Boat class', 'Boat length (m)', 'Boat beam (m)', 'Slot width (m)', 'Slot length (m)', 'Divider', 'Divider length (m)', 'Divider width (m)'],
    ...rows.map((r) => [
      r.id,
      r.pierId,
      r.side,
      r.className,
      r1(r.boatLength),
      r1(r.boatBeam),
      r2(r.slotWidth),
      r2(r.slotLength),
      r.divider?.kind ?? '–',
      r.divider ? r2(r.divider.length) : '',
      r.divider ? r2(r.divider.width) : '',
    ]),
  ];
  return writeXlsx([
    { name: 'Piers', rows: summary, columnWidths: [16, 12, ...active.map(() => 10), 10] },
    { name: 'Berths', rows: list, header: true, columnWidths: [14, 8, 8, 12, 14, 13, 13, 14, 10, 16, 16] },
  ]);
}
