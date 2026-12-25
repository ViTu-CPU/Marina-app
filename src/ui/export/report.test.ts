import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePriceListFile } from '../../catalog/priceList';
import { DEMO_PROJECTS } from '../../engine/demos';
import { generateLayouts } from '../../engine/generate';
import { translate } from '../../i18n';
import { computeCostModel, waveInput } from '../costModel';
import { formatEuro } from '../format';
import { bomWorkbook } from './bomXlsx';
import { mooringPackage } from './mooringPackage';
import { buildReportHtml } from './report';
import { groupNotes, notesList } from './reportSummary';
import { esc } from './htmlDoc';
import { screeningWaveLoad } from '../../engine/anchoring';
import { parseProject, serializeProject } from '../../state/projectFile';
import { createAppStore } from '../../state/store';
import { anchoringPlanSvg, equipmentPlanSvg, layoutPlanSvg, pierSpacings } from './planSvg';

const parsed = parsePriceListFile(readFileSync('data/hinnasto.xlsx'), 'hinnasto.xlsx');
if (!parsed.ok) throw new Error(parsed.errors.join());
const project = DEMO_PROJECTS[0]!.create();
project.name = 'Demo <script>alert(1)</script>';
project.layouts = generateLayouts({ site: project.site, boatClasses: project.boatClasses, params: project.params, objective: project.objective }).layouts;
const layout = project.layouts[1]!;
const model = computeCostModel(project, layout, parsed.priceList)!;
/** D75: the D72 case, guide piles allowed and one anchor per line. */
const piled = computeCostModel({ ...project, anchoring: { ...project.anchoring, anchorSystem: 'chainOrPiles', maxAnchorsPerLine: 1 } }, layout, parsed.priceList)!;
/** D75: chains only, one anchor per line: the failing lines are insufficient. */
const short = computeCostModel({ ...project, anchoring: { ...project.anchoring, maxAnchorsPerLine: 1 } }, layout, parsed.priceList)!;

describe('printable report (U24)', () => {
  const html = buildReportHtml({ project, layout, model, image: 'data:image/png;base64,AAAA', language: 'en', date: '2026-11-15' });

  it('carries the disclaimer on the first page and as a footer on every printed page', () => {
    const disclaimer = translate('en', 'app.disclaimer');
    expect(html.split(disclaimer).length - 1).toBe(2);
    expect(html).toContain('<div class="foot">');
    expect(html).toContain('position: fixed');
  });

  it('escapes text from the project', () => {
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('Demo &lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('has the map, the comparison with the reported alternative marked, inputs, anchoring and costs', () => {
    // U39: the plan is a drawing; the screen capture only with a map or a background.
    expect(html).toContain('data-testid="layout-plan"');
    expect(html).toContain('data-testid="anchoring-plan"');
    expect(html).not.toContain('<img class="map"');
    const onMap = buildReportHtml({ project: { ...project, map: { provider: 'osm', lat: 60.15, lon: 24.95, opacity: 0.8 } }, layout, model, image: 'data:image/png;base64,AAAA', language: 'en', date: '2026-11-15' });
    expect(onMap).toContain('<img class="map" src="data:image/png;base64,AAAA"');
    for (const l of project.layouts) expect(html).toContain(l.name);
    // The reported alternative is the second column.
    expect(html).toMatch(/<th class="n sel">[^<]*<br>/);
    for (const heading of ['Comparison', 'Inputs', 'Boat classes', 'Anchoring plan (preliminary)', 'Bill of materials and cost estimate', 'Sources and assumptions']) {
      expect(html).toContain(heading);
    }
    expect(html).toContain(`${formatEuro(model.estimate.totalVat0, 'en')} €`);
    expect(html).toContain('2026-11-15');
  });

  it('anchoring status, unpriced items, the excludes note on the totals and the friction sensitivity (D62)', () => {
    expect(html).toContain(translate('en', 'anchoring.status'));
    expect(html).toMatch(/\d+ lines with concrete anchors, \d+ with pile anchors/);
    // D75, D76: 5 t anchors 2 m apart (also 2 in tandem) do not hold the demo's piers on clay at 22 m/s with 2 kN/m: insufficient.
    expect(html).toMatch(/; [\d,]+ lines insufficient \(P\d/);
    expect(html).not.toMatch(/; \d+ guide piles hold P\d/);
    // Guide piles only when the user allows them (Anchoring system) and tandem is off.
    expect(buildReportHtml({ project, layout, model: piled, image: null, language: 'en', date: '2026-11-15' })).toMatch(/; \d+ guide piles hold P\d/);
    expect(model.estimate.unpriced.length).toBeGreaterThan(0);
    expect(html).toContain(`${translate('en', 'cost.unpriced')}: ${model.estimate.unpriced.length}`);
    expect(html).toMatch(/Total VAT 0 % \(excludes \d+ unpriced items?, see list\)/);
    expect(html).toContain(translate('en', 'anchoring.maxAnchorsPerLine'));
    expect(html).toContain(translate('en', 'anchoring.capacityFactor'));
    // D64: the spec's required text, the load table, the governing cases and the notes.
    expect(html).toContain(translate('en', 'mooring.disclaimer').replace(/'/g, '&#39;'));
    expect(html).toContain(translate('en', 'mooring.loads'));
    expect(html).toContain(translate('en', 'mooring.governing'));
    expect(html).toContain('OTC 6033');
    // The friction sensitivity needs chains: with a wave analysis of 0.5 kN/m the demo is held by them.
    const analysed = { ...project, anchoring: { ...project.anchoring, waveMin: 0.5 } };
    const am = computeCostModel(analysed, layout, parsed.priceList)!;
    expect(am.anchoring.piles.filter((x) => x.kind === 'guide')).toEqual([]);
    const ah = buildReportHtml({ project: analysed, layout, model: am, image: null, language: 'en', date: '2026-11-15' });
    expect(ah).toContain(translate('en', 'sensitivity.title'));
    expect(ah).toContain('Gravity block capacity in soft clay is highly uncertain; requires geotechnical data.');
    expect(ah).toContain(esc(translate('en', 'sensitivity.note')));
  });

  it('has the AS 3962:2020 advisory checks (D52, D80)', () => {
    expect(html).toContain(translate('en', 'as3962.title'));
    expect(html).toContain('3.6.1');
  });

  it('lists the cost parameters with their sources and the product sources', () => {
    for (const p of model.priceList.parameters) expect(html).toContain(p.source.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;'));
    const urls = new Set(model.estimate.lines.map((l) => l.sourceUrl).filter((u) => u));
    for (const u of urls) expect(html).toContain(`href="${u.replace(/&/g, '&amp;')}"`);
  });

  it('wave screening only when entered; then waves, criteria, advice and the wind source (D40, D41)', () => {
    expect(html).not.toContain(translate('en', 'waves.title'));
    const sector = { rose: [0.02, 0.02, 0.01, 0, 0], annualMax: [15, 18], oneYear: 14.2, fiftyYear: 21.7 };
    const withWaves = {
      ...project,
      waves: {
        ...project.waves,
        sectors: project.waves.sectors.map((x, k) => ({ ...x, fetch: k === 2 ? 2000 : k === 4 ? 800 : 0 })),
        wind1: 15,
        wind50: 22,
        climate: {
          source: 'Open-Meteo Historical Weather API, ERA5',
          requested: { lat: 60.15, lon: 24.95 },
          cell: { lat: 60.25, lon: 25 },
          startYear: 1996,
          endYear: 2025,
          hours: 262968,
          fetchedOn: '2026-11-15',
          averagingS: 3600,
          sectors: Array.from({ length: 16 }, () => sector),
        },
      },
    };
    const w = buildReportHtml({ project: withWaves, layout, model, image: null, language: 'en', date: '2026-11-15' });
    expect(w).toContain(translate('en', 'waves.title'));
    expect(w).toContain(translate('en', 'waves.criteria'));
    expect(w).toContain('Open-Meteo Historical Weather API, ERA5');
    expect(w).toContain('1996–2025');
    expect(w).toMatch(/waveAdvice|attenuator|no wave protection|breakwater/);
    // D47: one row per sector with a fetch, the criteria set and the directions that exceed them.
    expect(w).toContain('E 90°');
    expect(w).toContain('S 180°');
    expect(w).not.toContain('N 0°');
    expect(w).toContain(translate('en', 'waveCriteria.as3962'));
    // D48: the breakwater types are compared when a direction exceeds the criteria.
    expect(w).toContain(translate('en', 'breakwater.title'));
    expect(w).toContain('3300BR');
  });

  it('without a price list or an image', () => {
    const plain = buildReportHtml({ project, layout, model: null, image: null, language: 'en', date: '2026-11-15' });
    expect(plain).toContain(translate('en', 'report.title'));
    expect(plain).toContain(translate('en', 'report.noPriceList'));
    expect(plain).not.toContain('<img');
    expect(plain).toContain('lang="en"');
  });
});

describe('bill of materials workbook (D24)', () => {
  it('writes the parameters, also unknown (null) normal water levels (D50)', () => {
    expect(project.anchoring.normalHighWater).toBeNull();
    const bytes = bomWorkbook(project, layout, model, '2026-11-15');
    expect(bytes.length).toBeGreaterThan(2000);
    expect(String.fromCharCode(bytes[0]!, bytes[1]!)).toBe('PK');
  });
});

describe('breakwaters in the cost model (D58, I106)', () => {
  it('anchored in the plan and listed (not priced) in the estimate', () => {
    const withBw = { ...project, site: { ...project.site, breakwaters: [{ id: 'breakwater-1', start: { x: 0, y: 135 }, end: { x: 60, y: 135 }, product: '3800BR' }] } };
    const m = computeCostModel(withBw, layout, parsed.priceList)!;
    expect(m.anchoring.lines.some((l) => l.holdsId === 'breakwater-1')).toBe(true);
    // 60 m of 3800: 3 × M3820BR (19.90 m) = 59.7 m.
    expect(m.estimate.notes.find((n) => n.startsWith('Breakwater breakwater-1'))).toMatch(/Marinetek Breakwater 3800, drawn 60 m: 3 × M3820BR = 59\.7 m \(.* t\), not priced/);
  });
});

describe('wave screening and the anchoring plan (D45, D64)', () => {
  it('the minimum wave line load acts on every pontoon; the screening warns where its waves exceed the criteria', () => {
    expect(waveInput(project, layout)).toEqual({ exceeding: [], hs50: null, complete: false });
    const withFetch = { ...project, waves: { ...project.waves, wind1: 15, wind50: 22, sectors: project.waves.sectors.map((x, k) => ({ ...x, fetch: k === 2 ? 3000 : k === 4 ? 200 : 0 })) } };
    expect(waveInput(withFetch, layout).exceeding).toContain('E');
    const m = computeCostModel(withFetch, layout, parsed.priceList)!;
    expect(m.anchoring.issues.some((i) => i.code === 'WAVE_LOAD_ABOVE_CRITERIA')).toBe(true);
    // D84: every direction with a fetch has its 50-year wave: the screening sets the anchoring's wave load.
    const wi = waveInput(withFetch, layout);
    expect(wi.complete).toBe(true);
    for (const l of m.anchoring.loads) {
      const pier = layout.piers.find((p) => p.id === l.id)!;
      expect(l.cases.find((c) => c.id === 'perp+')!.wave).toBeCloseTo(screeningWaveLoad(wi.hs50!, 2, 0.3, 0.6) * Math.hypot(pier.end.x - pier.start.x, pier.end.y - pier.start.y), 6);
    }
    // 2 kN/m across every pier without a screening (spec §3.4).
    const plain = computeCostModel(project, layout, parsed.priceList)!;
    for (const l of plain.anchoring.loads) {
      const pier = layout.piers.find((p) => p.id === l.id)!;
      expect(l.cases.find((c) => c.id === 'perp+')!.wave).toBeCloseTo(2 * Math.hypot(pier.end.x - pier.start.x, pier.end.y - pier.start.y), 6);
    }
  });
});

describe('data package for the manufacturer (D64, spec §7)', () => {
  it('holds the water levels, wind, waves, current, seabed, pontoons with their berths and the loads', () => {
    const json = JSON.parse(mooringPackage(project, layout, model.anchoring, '2026-11-18', 0.56));
    expect(json.waterLevels).toMatchObject({ designDepth_m: project.anchoring.depth, range_m: project.anchoring.highWater + project.anchoring.lowWater });
    expect(json.wind.designWind30s_ms).toBe(project.anchoring.windSpeed);
    expect(json.seabed.type).toBe(project.anchoring.seabed);
    expect(json.pontoons).toHaveLength(layout.piers.length);
    expect(json.pontoons[0].berths.reduce((n: number, b: { count: number }) => n + b.count, 0)).toBe(layout.berths.filter((b) => b.pierId === layout.piers[0]!.id && !b.removed).length);
    expect(json.loads_kN).toHaveLength(layout.piers.length);
    expect(json.sizingNote).toContain('Seaflex/JFlex');
  });
});

describe('report summary, grouped notes, basis and appendix (U38)', () => {
  const html = buildReportHtml({ project, layout, model, image: null, language: 'en', date: '2026-12-02' });

  it('opens with key figures and the open items, anchoring piles among the first', () => {
    const summary = html.indexOf(translate('en', 'summary.title'));
    expect(summary).toBeGreaterThan(-1);
    expect(summary).toBeLessThan(html.indexOf(translate('en', 'results.comparison')));
    expect(html).toContain('<div class="kpis">');
    expect(html).toContain(`<div class="v">${layout.stats.totalBerths}</div>`);
    const piles = model.anchoring.lines.filter((l) => l.fixing === 'seabed' && l.role !== 'buoy' && l.status === 'PILE').length;
    if (piles > 0) expect(html).toMatch(/\d+ of \d+ anchor lines need a pile anchor/);
  });

  it('groups advisory notes of one kind: one line with the other elements', () => {
    const notes = [
      { severity: 'info' as const, code: 'X', clause: '3.6.1', message: 'P1: first', elementId: 'P1' },
      { severity: 'info' as const, code: 'X', clause: '3.6.1', message: 'P2: second', elementId: 'P2' },
      { severity: 'warning' as const, code: 'Y', clause: '3.5', message: 'narrow' },
    ];
    const groups = groupNotes(notes);
    expect(groups.map((g) => [g.note.code, g.count, g.others])).toEqual([
      ['Y', 1, []],
      ['X', 2, ['P2']],
    ]);
    expect(notesList(notes, 'en')).toContain('P1: first <i>(+1 similar: P2)</i>');
  });

  it('basis of the study and the appendix after the bill of materials', () => {
    expect(html).toContain(translate('en', 'basis.title'));
    expect(html).toContain(translate('en', 'basis.inputs'));
    const appendix = html.indexOf('<h2 class="appendix">');
    expect(appendix).toBeGreaterThan(html.indexOf(translate('en', 'cost.bom')));
    expect(html.indexOf(translate('en', 'mooring.loads'))).toBeGreaterThan(appendix);
    expect(html.indexOf(translate('en', 'report.priceParams'))).toBeGreaterThan(appendix);
  });
});

describe('plan drawings (U39)', () => {
  it('pier spacings: centre to centre of neighbouring parallel piers where they overlap', () => {
    const pier = (id: string, x: number, length: number) => ({ id, start: { x, y: 0 }, end: { x, y: length }, width: 2.7, locked: false, origin: 'manual' as const });
    const spacings = pierSpacings([pier('P1', 0, 100), pier('P3', 98, 60), pier('P2', 49, 80)]);
    expect(spacings.map((x) => x[2])).toEqual([49, 49]);
    // Measured near the shorter head, inside both piers.
    expect(spacings[0]![0].y).toBeLessThanOrEqual(80);
    // A pier in another direction is not paired.
    expect(pierSpacings([pier('P1', 0, 100), { ...pier('P2', 49, 80), end: { x: 129, y: 0 } }])).toEqual([]);
  });

  it('layout plan: one boat shape per berth in its class colour, pier labels with lengths, legend with counts', () => {
    const svg = layoutPlanSvg({ site: project.site, layout, classes: project.boatClasses, fairwayWidth: 21, language: 'en' });
    const berths = layout.berths.filter((b) => !b.removed);
    for (const c of project.boatClasses) {
      const n = berths.filter((b) => b.boatClassId === c.id).length;
      if (n > 0) expect(svg).toContain(`${c.name} (${n})`);
    }
    expect(svg).toContain(`${layout.piers[0]!.id} · `);
    expect(svg).toContain('Fairway ≥ 21.0 m');
    expect(svg).toMatch(/<text[^>]*>[\d,.]+ m<\/text>/);
  });

  it('anchoring plan: chains and anchors by kind with counts', () => {
    const svg = anchoringPlanSvg({ site: project.site, layout, lines: piled.anchoring.lines, piles: piled.anchoring.piles, language: 'en' });
    const piles = piled.anchoring.lines.filter((l) => l.fixing === 'seabed' && l.status === 'PILE').length + piled.anchoring.piles.filter((x) => x.kind === 'guide').length;
    expect(piles).toBeGreaterThan(0);
    expect(svg).toContain(`${translate('en', 'plan.guidePile')} (${piles})`);
    expect((svg.match(/<line /g) ?? []).length).toBe(piled.anchoring.lines.length);
    expect((svg.match(/<circle /g) ?? []).length).toBeGreaterThanOrEqual(piled.anchoring.piles.length);
  });

  it('anchoring plan (D75): insufficient lines in their own legend item, no guide piles', () => {
    const n = short.anchoring.lines.filter((l) => l.status === 'INSUFFICIENT').length;
    expect(n).toBeGreaterThan(0);
    expect(short.anchoring.piles.filter((x) => x.kind === 'guide')).toEqual([]);
    const svg = anchoringPlanSvg({ site: project.site, layout, lines: short.anchoring.lines, piles: short.anchoring.piles, language: 'en' });
    expect(svg).toContain(`${translate('en', 'plan.insufficient')} (${n})`);
    expect(svg).toContain(`${translate('en', 'plan.guidePile')} (0)`);
  });
});

describe('cost of every alternative in the comparison (U40)', () => {
  it('total, range, per berth and pile-anchor lines for each alternative, the reported one from its own model', () => {
    const html = buildReportHtml({ project, layout, model, image: null, language: 'en', date: '2026-12-02' });
    const comparison = html.slice(html.indexOf(translate('en', 'results.comparison')), html.indexOf(translate('en', 'results.issues')));
    expect(comparison).toContain(translate('en', 'compare.pileLines'));
    expect(comparison).toContain(`${formatEuro(model.estimate.totalVat0, 'en')} €`);
    for (const l of project.layouts) {
      const m = computeCostModel(project, l, parsed.priceList)!;
      expect(comparison).toContain(`${formatEuro(m.estimate.perBerth, 'en')} €`);
    }
  });
});

describe('author of the study (U43)', () => {
  it('in the meta line and the basis of both reports; kept in the project file; empty = left out', () => {
    const withAuthor = { ...project, author: 'A. Engineer, Marina Oy' };
    const html = buildReportHtml({ project: withAuthor, layout, model, image: null, language: 'en', date: '2026-12-02' });
    expect(html).toContain('Prepared by: A. Engineer, Marina Oy');
    expect(buildReportHtml({ project, layout, model, image: null, language: 'en', date: '2026-12-02' })).toContain(translate('en', 'basis.noAuthor'));
    const back = parseProject(serializeProject(withAuthor));
    expect(back.ok && back.project.author).toBe('A. Engineer, Marina Oy');
    const store = createAppStore();
    store.getState().replaceProject(withAuthor);
    store.getState().setProjectAuthor('  ');
    expect('author' in store.getState().project).toBe(false);
  });
});

describe('equipment plan (U46)', () => {
  it('draws every equipment item with its kind and counts in the legend', () => {
    const items = model.estimate.equipment.items;
    expect(items.length).toBeGreaterThan(0);
    const svg = equipmentPlanSvg({ site: project.site, layout, items, language: 'en' });
    expect(svg).toContain('data-testid="equipment-plan"');
    const n = (cls: string) => svg.split(`class="${cls}"`).length - 1;
    const of = (k: string) => items.filter((x) => x.kind === k).length;
    expect(n('eq-ladder')).toBe(of('ladder'));
    expect(n('eq-post')).toBe(of('safetyPost'));
    expect(n('eq-pedestal')).toBe(of('pedestal'));
    for (const [key, k] of [['legend.ladder', 'ladder'], ['legend.safetyPost', 'safetyPost'], ['legend.pedestal', 'pedestal']] as const) {
      expect(svg).toContain(`${esc(translate('en', key))} (${of(k)})`);
    }
  });
});

describe('report in the new order (U46)', () => {
  const figures = { location: { image: 'data:image/png;base64,L' }, plan: { missing: 'noPlanArea' as const }, waves: { missing: 'noFetches' as const } };
  const html = buildReportHtml({ project, layout, model, image: null, language: 'en', date: '2026-12-23', figures });
  const h2 = (doc: string) => [...doc.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) => m[1]);

  it('sections in the new order: summary, reasons, figures, design basis, then the details and the appendix', () => {
    const heads = h2(html);
    expect(heads.slice(0, 4)).toEqual(['Summary', 'Solution and reasons', 'Figures', 'Design basis']);
    expect(heads.indexOf(translate('en', 'results.comparison'))).toBeGreaterThan(3);
    expect(heads.indexOf(translate('en', 'section.cost'))).toBeGreaterThan(heads.indexOf(translate('en', 'section.anchoringPlan')));
    expect(heads[heads.length - 1]).toBe(translate('en', 'report.appendix'));
  });

  it('figures with images and one line for each figure that is missing', () => {
    expect(html).toMatch(/data-testid="fig-location"[\s\S]*?<img[^>]*src="data:image\/png;base64,L"/);
    expect(html).toContain('data-testid="fig-plan-missing"');
    expect(html).toContain('No detailed plan in force at the site position (City of Helsinki open data, which covers Helsinki only).');
    expect(html).toContain('data-testid="fig-waves-missing"');
    expect(html).toContain('No wave screening: no fetches entered or looked up in Waves.');
    for (const name of ['layout', 'anchoring', 'equipment']) expect(html).toContain(`data-testid="fig-${name}"`);
    expect(html).toContain('data-testid="equipment-plan"');
  });

  it('every figure caption carries its basis', () => {
    const captions = [...html.matchAll(/<figcaption>([\s\S]*?)<\/figcaption>/g)].map((m) => m[1]!);
    expect(captions.length).toBe(4);
    for (const c of captions) expect(c).toContain('Basis:');
  });

  it('without a price list: no anchoring or equipment figure, and still the disclaimer on every page', () => {
    const bare = buildReportHtml({ project, layout, model: null, image: null, language: 'en', date: '2026-12-23', figures });
    expect(bare).toContain('data-testid="fig-anchoring-missing"');
    expect(bare).toContain('data-testid="fig-equipment-missing"');
    expect(bare).toContain('No price list: no anchoring or equipment plan.');
    expect(bare.split(translate('en', 'app.disclaimer')).length - 1).toBe(2);
  });

  it('figures not prepared: the map figures say they could not be loaded', () => {
    const none = buildReportHtml({ project, layout, model, image: null, language: 'en', date: '2026-12-23' });
    expect(none).toContain('data-testid="fig-location-missing"');
    expect(none).toContain('The map could not be loaded when the report was printed.');
  });

  it('the design basis is one table per topic with its sources', () => {
    const basis = html.slice(html.indexOf('<h2>Design basis</h2>'), html.indexOf(`<h2>${translate('en', 'results.comparison')}</h2>`));
    expect(basis).toContain('<th>Source</th>');
    for (const topic of ['Layout', 'Waves', 'Anchoring', 'Equipment', 'Cost']) expect(basis).toContain(`<h3>${topic}</h3>`);
    expect(basis).toContain('D27');
  });
});

describe('wave figure with fetches entered by hand (U46 review)', () => {
  const p = structuredClone(project);
  p.waves = { ...p.waves, autoFetch: null, wind1: 14, wind50: 20, sectors: p.waves.sectors.map((s) => ({ ...s, fetch: 800 })) };
  it('shows the Hm0 chart as the figure and says why there is no fetch map', () => {
    const html = buildReportHtml({ project: p, layout, model, image: null, language: 'en', date: '2026-12-25', figures: { location: { missing: 'noPosition' }, plan: { missing: 'noPosition' }, waves: { missing: 'noFetches' } } });
    expect(html).toMatch(/data-testid="fig-waves"[\s\S]*?<svg/);
    expect(html).not.toContain('data-testid="fig-waves-missing"');
    expect(html).toContain(translate('en', 'fig.wavesNoMap'));
  });
});
