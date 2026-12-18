/**
 * D62 regression: the owner's test project ("Untitled project", alternative C – Best orientation
 * 30°, 267 berths, 3 main piers + P4 + access-1 + breakwater-1) exported 1 828 concrete weights of
 * 3 000 kg, 11–12 per line on P1–P3: the required mass (about 33 922 kg for H = 36.22 kN,
 * V = 8.69 kN on clay) was split into ⌈m / 3 000⌉ pieces.
 *
 * The owner's project file was not available, so `fixtures/anchoring-regression.project.json` is a
 * stand-in that reproduces the case: the rectangular-basin demo with an access pontoon (access-1)
 * and a Marinetek 4300K breakwater (breakwater-1), open water to the N, NE and NW (fetch 3 km, no
 * wind data: the full 2 kN/m wave load), alternative "C – Best orientation (10°)". Its main-pier
 * lines carry H 29.5–36.1 kN and V up to 8.7 kN on clay, as in the owner's case. The layout is
 * stored in the file; the anchoring and the estimate are computed from it.
 *
 * D75: the file has no anchor system, so it reads as chains only; the D72 cases run with guide piles
 * allowed (chainOrPiles), and the last block checks the default.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePriceListFile } from '../../catalog/priceList';
import { readXlsx } from '../../catalog/xlsx';
import { PILE_BY_DESIGN_NAME } from '../../engine/bom';
import type { PriceList, Product } from '../../engine/catalog';
import { parseProject } from '../../state/projectFile';
import { computeCostModel } from '../costModel';
import { bomWorkbook } from '../export/bomXlsx';

const parsedList = parsePriceListFile(readFileSync('data/hinnasto.xlsx'), 'hinnasto.xlsx');
if (!parsedList.ok) throw new Error(parsedList.errors.join('\n'));
const builtIn = parsedList.priceList;
const parsed = parseProject(readFileSync('src/ui/__tests__/fixtures/anchoring-regression.project.json', 'utf8'));
if (!parsed.ok) throw new Error(parsed.error);
/** The file predates D75 (no anchor system: chains only). The D72 cases below allow guide piles. */
const stored = parsed.project;
const project = { ...stored, anchoring: { ...stored.anchoring, anchorSystem: 'chainOrPiles' as const } };
const layout = project.layouts[0]!;

/** The built-in list with only its 3 000 kg concrete weight left as an anchor (as in the owner's export). */
const only3000: PriceList = { ...builtIn, products: builtIn.products.filter((p) => p.category !== 'anchor' || p.id === 'anchor-laatulaituri-3000') };
const mainPiers = ['P1', 'P2', 'P3'];

describe('anchoring regression (D62): never several weights per line', () => {
  const model = computeCostModel(project, layout, only3000)!;
  const { anchoring, estimate } = model;
  const seabed = anchoring.lines.filter((l) => l.fixing === 'seabed');

  it('the stand-in: no 3 t weight holds P1–P3 even with lines every 2 m (D64 loads and friction, D72)', () => {
    expect(layout.name).toBe('C – Best orientation (10°)');
    expect(project.site.accessPontoons!.map((a) => a.id)).toEqual(['access-1']);
    expect(project.site.breakwaters!.map((b) => b.id)).toEqual(['breakwater-1']);
    expect(project.anchoring.autoLineCount).toBe(true);
    const guide = anchoring.issues.filter((i) => i.code === 'GUIDE_PILES' && mainPiers.includes(i.elementId ?? ''));
    expect(guide.map((i) => i.elementId).sort()).toEqual(mainPiers);
    for (const i of guide) expect(i.message).toMatch(/no concrete anchor of at most 3 000 kg holds its chains even with more stations \(at least 2\.0 m apart, 2\.0 m between concrete anchors\) \(worst P\d-A\d+: block: needs \d{1,3}( \d{3})* kg, max product 3 000 kg\)/);
  });

  it('no line has more anchors than maxAnchorsPerLine (1)', () => {
    expect(project.anchoring.maxAnchorsPerLine).toBe(1);
    expect(anchoring.lines.filter((l) => l.anchorCount > project.anchoring.maxAnchorsPerLine)).toEqual([]);
  });

  it('the bill of materials has at most one anchor per seabed line', () => {
    const anchorIds = new Set(only3000.products.filter((p) => p.category === 'anchor').map((p) => p.id));
    const pieces = estimate.lines.filter((l) => anchorIds.has(l.productId)).reduce((n, l) => n + l.orderQuantity, 0);
    expect(pieces).toBeLessThanOrEqual(seabed.length);
  });

  it('P1–P3 are held by guide piles on their sides instead of chains (D72), not priced as weights or pile anchors', () => {
    expect(seabed.filter((x) => mainPiers.includes(x.holdsId))).toEqual([]);
    const piles = anchoring.piles.filter((x) => mainPiers.includes(x.holdsId));
    for (const id of mainPiers) expect(piles.filter((x) => x.holdsId === id).length, id).toBeGreaterThanOrEqual(2);
    expect(piles.every((x) => x.kind === 'guide' && x.placement === 'side' && x.guide !== null)).toBe(true);
    const guideLine = estimate.unpriced.find((l) => l.name.startsWith('Guide piles with pile guides'))!;
    expect(guideLine).toMatchObject({ unit: 'pcs', quantity: anchoring.piles.filter((x) => x.kind === 'guide').length });
    expect(estimate.lines.some((l) => l.name === PILE_BY_DESIGN_NAME)).toBe(false);
    expect(estimate.lines.find((l) => l.productId === 'anchor-laatulaituri-3000')?.orderQuantity ?? 0).toBe(seabed.filter((l) => l.anchorId !== null).length);
  });

  it('the summary counts every unpriced item, names breakwater-1, and the totals say so', () => {
    expect(estimate.missingPrices).toBe(estimate.unpriced.length);
    expect(estimate.unpriced.length).toBeGreaterThan(0);
    expect(estimate.unpriced.some((u) => u.name.includes('breakwater-1'))).toBe(true);
    expect(estimate.unpriced.some((u) => u.name.startsWith('Guide piles with pile guides'))).toBe(true);
    const sheets = readXlsx(bomWorkbook(project, layout, model, '2026-11-18'));
    const summary = sheets.find((s) => s.name === 'Summary')!.rows;
    const row = (label: string | RegExp) => summary.find((r) => (typeof label === 'string' ? r[0] === label : label.test(String(r[0] ?? ''))));
    const n = estimate.unpriced.length;
    expect(row(`Total VAT 0 % (excludes ${n} unpriced items, see list)`)).toBeTruthy();
    expect(row(`Total incl. VAT (excludes ${n} unpriced items, see list)`)).toBeTruthy();
    expect(row('Total VAT 0 %')).toBeUndefined();
    expect(row('Lines without a price (not in the totals)')![1]).toBe(n);
    expect(row('Anchoring status')![1]).toMatch(/^\d+ lines with concrete anchors, \d+ lines with pile anchors; \d+ guide piles hold P1, P2, P3/);
    expect(row(/^Breakwater breakwater-1: /)).toBeTruthy();
    expect(row(/^Guide piles with pile guides/)).toBeTruthy();
    // D72: no seabed lines on P1–P5 and the breakwater, so no sensitivity table here (see below).
    expect(summary.some((r) => String(r[0] ?? '').startsWith('Friction sensitivity'))).toBe(false);
  });

  it('with a wave analysis of 0.5 kN/m the chains hold: the friction sensitivity table and the anchor lines sheet', () => {
    // Packed as in D72 (no clearance between the anchors): the 3 t weights of this case then fit.
    const analysed = { ...project, anchoring: { ...project.anchoring, waveMin: 0.5, minAnchorClearance: 0 } };
    const m = computeCostModel(analysed, layout, only3000)!;
    expect(m.anchoring.piles.filter((x) => x.kind === 'guide')).toEqual([]);
    expect(m.anchoring.issues.map((i) => i.code)).toEqual(expect.arrayContaining(['LINES_ADDED', 'WAVE_MIN_BELOW_AS3962']));
    const sheets = readXlsx(bomWorkbook(analysed, layout, m, '2026-11-18'));
    const summary = sheets.find((s) => s.name === 'Summary')!.rows;
    // The friction sensitivity table and its note.
    const head = summary.findIndex((r) => String(r[0] ?? '').startsWith('Friction sensitivity: plain concrete blocks'));
    expect(head).toBeGreaterThan(0);
    expect(summary.slice(head + 2, head + 5).map((r) => r[0])).toEqual([0.2, '0.3 (in use)', 0.5]);
    expect(summary[head + 5]![0]).toBe('Gravity block capacity in soft clay is highly uncertain; requires geotechnical data.');
    // The anchor lines sheet: one anchor at most, the status and the reason.
    const lines = sheets.find((s) => s.name === 'Anchor lines')!.rows;
    const col = (key: string) => lines[0]!.indexOf(key);
    expect(lines.slice(1).every((r) => Number(r[col('anchor_count')]) <= 1)).toBe(true);
    expect(lines.slice(1).filter((r) => r[col('status')] === 'PILE')).toEqual([]);
    expect(m.anchoring.lines.filter((l) => l.fixing === 'seabed').every((l) => l.requiredAnchorKg <= 3000)).toBe(true);
    // D64: the governing case of the spec per line, with its colour.
    expect(lines[0]).toEqual(expect.arrayContaining(['governing_case', 'water_level', 'th_kn', 't_fair_kn', 'fv_kn', 'uplift_deg', 'chain_fos', 'anchor_capacity_kn', 'anchor_fos', 'anchor_colour', 'anchor_fos_ge_1_8', 'required_dry_mass_kg']));
    const loadSheet = sheets.find((s) => s.name === 'Loads')!.rows;
    expect(loadSheet[0]).toEqual(['pontoon', 'kind', 'case', 'q_kpa', 'wind_kn', 'current_kn', 'wave_kn', 'uls_kn', 'ice_kn (reported only)', 'passed_to_attached_piers', 'carried_for_access_pontoon_kn']);
    // I122: access-1 passes its load across to P2, the pier starting from its edge, which carries it.
    expect(String(loadSheet.find((r) => r[0] === 'access-1' && r[2] === 'perp-')![9])).toMatch(/^P2 par- [\d.]+; P2 perp- [\d.]+$/);
    expect(Number(loadSheet.find((r) => r[0] === 'P2' && r[2] === 'par-')![10])).toBeGreaterThan(0);
  });
});

describe('anchoring regression (D64, D72): a pile anchor of the price list', () => {
  // TEST DATA, not a product: a pile anchor with an installed price.
  const pile: Product = {
    ...builtIn.products.find((p) => p.id === 'anchor-laatulaituri-3000')!,
    id: 'test-pile',
    supplier: '(test data)',
    name: 'Pile anchor (test data)',
    price: null,
    installedPrice: 4000,
    priceIncludesVat: false,
    anchorMassKg: null,
    anchorKind: 'pile',
    capacityBasis: null,
    sourceUrl: 'https://example.com/test-data',
    sourceDate: '2026-11-18',
    note: 'TEST DATA – not a real product.',
  };
  const model = computeCostModel(project, layout, { ...only3000, products: [...only3000.products, pile] })!;

  it('is not put at the end of P1–P3 chains: the owner allows piles only on a pontoon’s side or middle (D72)', () => {
    const p13 = model.anchoring.lines.filter((l) => l.fixing === 'seabed' && mainPiers.includes(l.holdsId));
    expect(p13).toEqual([]);
    expect(model.anchoring.lines.some((l) => l.anchorId === 'test-pile' && l.role !== 'buoy')).toBe(false);
    expect(model.anchoring.piles.filter((x) => mainPiers.includes(x.holdsId)).every((x) => x.kind === 'guide')).toBe(true);
  });
});

describe('anchoring regression (D75): the stored file, chains only', () => {
  it('reads as chains only, adds no guide piles and marks P1–P3 lines insufficient, priced by design', () => {
    expect(stored.anchoring.anchorSystem).toBe('chain');
    const model = computeCostModel(stored, layout, only3000)!;
    const { anchoring, estimate } = model;
    expect(anchoring.piles.filter((x) => x.kind === 'guide')).toEqual([]);
    const p13 = anchoring.lines.filter((l) => l.fixing === 'seabed' && mainPiers.includes(l.holdsId));
    expect(p13.length).toBeGreaterThan(0);
    expect(p13.some((l) => l.status === 'INSUFFICIENT')).toBe(true);
    expect(p13.filter((l) => l.status === 'INSUFFICIENT').every((l) => l.anchorId === null && l.anchorCount === 1)).toBe(true);
    const short = anchoring.issues.filter((i) => i.code === 'CHAIN_INSUFFICIENT');
    expect(short.map((i) => i.elementId)).toEqual(expect.arrayContaining(mainPiers));
    expect(anchoring.issues.map((i) => i.code)).not.toContain('GUIDE_PILES');
    // The insufficient lines get no 3 t weight in the estimate.
    const weights = estimate.lines.find((l) => l.productId === 'anchor-laatulaituri-3000')?.orderQuantity ?? 0;
    expect(weights).toBe(anchoring.lines.filter((l) => l.fixing === 'seabed' && l.anchorId === 'anchor-laatulaituri-3000').reduce((n, l) => n + l.anchorCount, 0));
  });
});
