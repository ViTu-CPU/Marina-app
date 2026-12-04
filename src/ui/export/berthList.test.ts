import { describe, expect, it } from 'vitest';
import { readXlsx } from '../../catalog/xlsx';
import { DEMO_PROJECTS } from '../../engine/demos';
import { generateLayouts } from '../../engine/generate';
import { berthListWorkbook, berthRows, pierSummaries } from './berthList';

const project = DEMO_PROJECTS[0]!.create();
project.layouts = generateLayouts({ site: project.site, boatClasses: project.boatClasses, params: project.params, objective: project.objective }).layouts;
const layout = project.layouts[0]!;

describe('berth list (U41)', () => {
  it('one row per berth that is not removed, with its class, slot and the finger beside it', () => {
    const rows = berthRows(layout, project.boatClasses);
    expect(rows.length).toBe(layout.berths.filter((b) => !b.removed).length);
    const c12 = project.boatClasses.find((c) => c.id === 'c12')!;
    const big = rows.find((r) => r.classId === 'c12')!;
    // Slot: beam + 0.5 m by length + 0.5 m (D39); finger FN10000 10 m × 0.7 m (0.8 × 12 = 9.6, D70).
    expect(big.slotWidth).toBeCloseTo(c12.beam + 0.5, 6);
    expect(big.slotLength).toBeCloseTo(c12.length + 0.5, 6);
    expect(big.divider).toEqual({ kind: 'finger', length: 10, width: expect.closeTo(0.7, 6) as unknown as number });
    // Every finger-pier berth has a divider beside it.
    expect(rows.every((r) => r.divider !== null)).toBe(true);
  });

  it('per pier: berths by class add up to the layout', () => {
    const piers = pierSummaries(layout);
    expect(piers.reduce((t, p) => t + p.total, 0)).toBe(layout.stats.totalBerths);
    for (const c of project.boatClasses) expect(piers.reduce((t, p) => t + (p.byClass[c.id] ?? 0), 0)).toBe(layout.stats.berthsByClass[c.id] ?? 0);
  });

  it('workbook: a sheet per pier and a sheet of all berths, with the disclaimer', () => {
    const sheets = readXlsx(berthListWorkbook(project, layout, '2026-12-02'));
    expect(sheets.map((s) => s.name)).toEqual(['Piers', 'Berths']);
    const all = sheets[1]!.rows;
    expect(all.length - 1).toBe(layout.stats.totalBerths);
    expect(JSON.stringify(sheets[0]!.rows)).toContain('Preliminary geometric study');
  });
});
