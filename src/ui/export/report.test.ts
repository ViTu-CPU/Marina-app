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
import { localizeMessage } from '../fiMessages';
import { as3962NotesFor, dbw2005NotesFor } from '../as3962Notes';
import { parseProject, serializeProject } from '../../state/projectFile';
import { createAppStore } from '../../state/store';
import { anchoringPlanSvg, layoutPlanSvg, pierSpacings } from './planSvg';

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
    const fi = buildReportHtml({ project, layout, model, image: null, language: 'fi', date: '2026-11-15' });
    expect(fi).toMatch(/Yhteensä ALV 0 % \(ei sisällä \d+ hinnoittelematonta erää, ks\. luettelo\)/);
    // The friction sensitivity needs chains: with a wave analysis of 0.5 kN/m the demo is held by them.
    const analysed = { ...project, anchoring: { ...project.anchoring, waveMin: 0.5 } };
    const am = computeCostModel(analysed, layout, parsed.priceList)!;
    expect(am.anchoring.piles.filter((x) => x.kind === 'guide')).toEqual([]);
    const ah = buildReportHtml({ project: analysed, layout, model: am, image: null, language: 'en', date: '2026-11-15' });
    expect(ah).toContain(translate('en', 'sensitivity.title'));
    expect(ah).toContain('Gravity block capacity in soft clay is highly uncertain; requires geotechnical data.');
    expect(buildReportHtml({ project: analysed, layout, model: am, image: null, language: 'fi', date: '2026-11-15' })).toContain(translate('fi', 'sensitivity.note'));
    expect(fi).toContain('Alustava mitoitus. Ei korvaa suunnittelijan laskelmaa, pohjatutkimusta eikä valmistajan (esim. Seaflex/JFlex) mitoitusta. Jääkuormia ei mitoiteta.');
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

  it('in Finnish; without a price list or an image', () => {
    const fi = buildReportHtml({ project, layout, model: null, image: null, language: 'fi', date: '2026-11-15' });
    expect(fi).toContain('Venesataman alustava layout-tarkastelu');
    expect(fi).toContain(translate('fi', 'report.noPriceList'));
    expect(fi).not.toContain('<img');
    expect(fi).toContain('lang="fi"');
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
    expect(waveInput(project, layout)).toEqual({ exceeding: [], hs50: null });
    const withFetch = { ...project, waves: { ...project.waves, wind1: 15, wind50: 22, sectors: project.waves.sectors.map((x, k) => ({ ...x, fetch: k === 2 ? 3000 : k === 4 ? 200 : 0 })) } };
    expect(waveInput(withFetch, layout).exceeding).toContain('E');
    const m = computeCostModel(withFetch, layout, parsed.priceList)!;
    expect(m.anchoring.issues.some((i) => i.code === 'WAVE_LOAD_ABOVE_CRITERIA')).toBe(true);
    // 2 kN/m across every pier, with or without a fetch (spec §3.4).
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

describe('the report in Finnish (U42)', () => {
  it('translates the D72 anchoring messages (added lines, guide piles on the sides or along the middle)', () => {
    expect(localizeMessage('P1: 42 anchor lines from 21 stations about 1.5 m apart (more than at the module joints), so that each concrete anchor is at most 5 000 kg (D72).', 'fi')).toBe(
      'P1: 42 ankkurilinjaa 21 kiinnityskohdasta noin 1.5 m välein (enemmän kuin moduulisaumoissa), jotta jokainen betoniankkuri on enintään 5 000 kg (D72).',
    );
    expect(
      localizeMessage(
        'P2: no concrete anchor of at most 5 000 kg holds its chains even with more stations (at least 2.0 m apart, 2.0 m between concrete anchors) (worst P2-A3: block: needs 6 252 kg, max product 5 000 kg). It is held by 6 guide piles in pile guides on its sides instead of chains, 62.5 kN each → pile guide G700 (ULS 375.2 kN). Pile length and section by geotechnical design.',
        'fi',
      ),
    ).toBe(
      'P2: mikään enintään 5 000 kg:n betoniankkuri ei pidä sen ketjuja edes lisäämällä kiinnityskohtia (vähintään 2.0 m välein, 2.0 m betoniankkureiden välissä) (pahin P2-A3: painoankkuri tarvitsisi 6 252 kg, suurin tuote 5 000 kg). Sitä pitää ketjujen sijaan 6 ohjauspaalua paaluohjaimissa sen kyljillä, 62.5 kN kukin → paaluohjain G700 (ULS 375.2 kN). Paalun pituus ja poikkileikkaus geoteknisestä suunnittelusta.',
    );
    expect(
      localizeMessage(
        'P3: no concrete anchor of at most 5 000 kg holds its chains (worst P3-A1: block: needs 9 000 kg, max product 5 000 kg). It is held by 2 guide piles through mooring wells along its middle instead of chains, 80.0 kN each (ULS 160.0 kN). Pile length and section by geotechnical design.',
        'fi',
      ),
    ).toMatch(/^P3: mikään enintään 5 000 kg:n betoniankkuri ei pidä sen ketjuja \(pahin P3-A1: .*\)\. Sitä pitää ketjujen sijaan 2 ohjauspaalua kiinnityskaivojen läpi sen keskilinjalla, 80\.0 kN kukin \(ULS 160\.0 kN\)\./);
  });

  it('translates the depth checks with the draught column of AS 3962:2020 Table 3.1 (D77)', () => {
    const p = DEMO_PROJECTS[0]!.create();
    const l = generateLayouts({ site: p.site, boatClasses: p.boatClasses, params: p.params, objective: p.objective }).layouts[0]!;
    for (const [draughtColumn, fi] of [['p95', '95. persentiili'], ['average', 'keskiarvo']] as const) {
      p.anchoring = { ...p.anchoring, depth: 1.5, draughtColumn };
      const as = as3962NotesFor(p, l, null).find((n) => n.code === 'AS_BERTH_DEPTH')!;
      const dbw = dbw2005NotesFor(p, l).find((n) => n.code === 'DBW_DEPTH' && n.severity === 'warning')!;
      for (const text of [as.message, dbw.message]) {
        const out = localizeMessage(text, 'fi');
        expect(out).not.toBe(text);
        expect(out).toContain('AS 3962:2020 -taulukon 3.1');
        expect(out).toContain(fi);
        expect(out).not.toMatch(/Table 3\.1|percentile|average|yachts/);
      }
    }
  });

  it('translates the walkway checks of AS 3962:2020 Table 3.3, primary and secondary (D79)', () => {
    const tail = ', as clear width between cleats and other fittings.';
    expect(localizeMessage(`P1: secondary walkway (berths, reached from an access pontoon) 1.6 m wide on 201.0 m; AS 3962:2020 asks for at least 1.8 m (Table 3.3: 1.5 m; over 200 m 2.4 m for primary and 1.8 m for secondary walkways)${tail}`, 'fi')).toBe(
      'P1: toissijainen kulkutie (venepaikat, kulku kulkulaiturilta) 1.6 m leveä ja 201.0 m pitkä; AS 3962:2020 edellyttää vähintään 1.8 m (taulukko 3.3: 1,5 m; yli 200 m pääkulkuteillä 2,4 m ja toissijaisilla 1,8 m) vapaana leveytenä polttareiden ja muiden varusteiden välissä.',
    );
    expect(localizeMessage(`A1: access pontoon, a primary walkway, 1.6 m wide on 80.0 m; AS 3962:2020 asks for at least 1.8 m (Table 3.3: 1.5 m; over 200 m 2.4 m for primary and 1.8 m for secondary walkways; a primary walkway is at least as wide as its gangway, 1.8 m clear for 130 berths (3.5.2, 3.6.1))${tail}`, 'fi')).toBe(
      'A1: kulkulaituri, pääkulkutie, 1.6 m leveä ja 80.0 m pitkä; AS 3962:2020 edellyttää vähintään 1.8 m (taulukko 3.3: 1,5 m; yli 200 m pääkulkuteillä 2,4 m ja toissijaisilla 1,8 m; pääkulkutie on vähintään kulkusiltansa levyinen, 1.8 m vapaata 130 venepaikalle (3.5.2, 3.6.1)) vapaana leveytenä polttareiden ja muiden varusteiden välissä.',
    );
    for (const what of ['primary walkway (its own gangway to the shore)', 'secondary walkway (berths)']) {
      expect(localizeMessage(`P2: ${what} 1.4 m wide on 50.0 m; AS 3962:2020 asks for at least 1.5 m (Table 3.3: 1.5 m; over 200 m 2.4 m for primary and 1.8 m for secondary walkways)${tail}`, 'fi')).toMatch(/^P2: (pääkulkutie|toissijainen kulkutie) /);
    }
  });

  it('translates the AS 3962:2020 messages changed by D80 (entrance, gangway width and slope, berth width)', () => {
    const messages = [
      'Entrance 15.0 m wide; AS 3962: at least 20.0 m (the greatest of 20 m, L + 2 m and 5 × the widest beam), preferably 30 m or 6 B, whichever is the greater (30.0 m). Only a short section narrowed at the breakwaters may be 15.0 m (the greater of 15 m and 3 B); a narrower channel needs "Narrow Channel" signs at its entrances.',
      'P1: its gangway serves 20 berths → clear width at least 1.2 m (AS 3962:2020 Table 3.4; the bill of materials takes a gangway at least this wide when the price list has one); handrails on both sides for unrestricted access.',
      'P1: the 6.0 m gangway rises 2.3 m at the extreme water level, slope 1:2.4; AS 3962:2020 Table 3.5: at most 1:4 for general berths, taken at the lowest water (accessible berths 1:14 / 1:8, not checked). A longer gangway is needed (at least 9.6 m).',
      'Enter the quay level above the design water level (anchoring parameters) to check the gangway slope: AS 3962:2020 allows at most 1:4 at the lowest water for general berths.',
      "Single berths (booms, stern buoys or one boat per bay) are beam + 0.5 m wide; AS 3962 gives beam + 1.0 m for a single berth (2 × beam + 1.0 m for a double one, which two boats per bay at + 0.5 m each meet). The project keeps 0.5 m (owner's choice D43).",
      "Single berths (booms, stern buoys or one boat per bay) are beam + 0.5 m wide; AS 3962 gives beam + 1.5 m for a single berth (2 × beam + 2.0 m for a double one). The project keeps 0.5 m (owner's choice D43).",
      'Double berths are 2 × beam + 1.0 m wide; AS 3962 gives 2 × beam + 1.5 m.',
      'Gangway for P1, at least 1.8 m clear (AS 3962:2020 Table 3.4, 130 berths)',
    ];
    for (const text of messages) {
      const out = localizeMessage(text, 'fi');
      expect(out, text).not.toBe(text);
      expect(out).not.toMatch(/\b(Table|whichever|at most|berths|gangway)\b/);
    }
    expect(localizeMessage(messages[5]!, 'fi')).not.toContain('täyttää');
  });

  /** Text of the tool's own in English: common English words outside quotations and proper names. */
  const english = (html: string): string[] => {
    const text = html
      .replace(/<svg[\s\S]*?<\/svg>/g, '')
      .replace(/<style[\s\S]*?<\/style>/g, '')
      .split(/<[^>]+>/)
      .map((x) => x.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim())
      .map((x) => x.replace(/"[^"]*"/g, '').replace(/California Department of Boating and Waterways, Layout & Design Guidelines for Marina Berthing Facilities/g, ''));
    return text.filter((x) => x.length > 8 && /\b(the|and|of|is|are|with|not|from|than|lines?|berths?|anchors?|hour|crane|pontoon)\b/.test(x));
  };

  it('has no English text of the tool in a Finnish report (finger piers, stern buoys, an access pontoon)', () => {
    for (const berthType of ['finger', 'sternBuoy'] as const) {
      const p = DEMO_PROJECTS[1]!.create();
      p.params = { ...p.params, berthType };
      p.site = { ...p.site, accessPontoons: [{ id: 'A1', start: { x: 20, y: 6 }, end: { x: 120, y: 6 }, width: 1.6 }] };
      p.waves = { ...p.waves, wind1: 15, wind50: 22, sectors: p.waves.sectors.map((s, k) => ({ ...s, fetch: [1200, 3000, 800, 0, 0, 0, 400, 2500][k]! })) };
      p.layouts = generateLayouts({ site: p.site, boatClasses: p.boatClasses, params: p.params, objective: p.objective }).layouts;
      const l = p.layouts[0]!;
      const m = computeCostModel(p, l, parsed.priceList)!;
      expect(english(buildReportHtml({ project: p, layout: l, model: m, image: null, language: 'fi', date: '2026-12-02' }))).toEqual([]);
    }
  });

  it('English reports keep the engine texts', () => {
    expect(localizeMessage('No pier can reach the shoreline.', 'en')).toBe('No pier can reach the shoreline.');
    expect(localizeMessage('No pier can reach the shoreline.', 'fi')).toBe('Mikään laituri ei ulotu rantaan.');
    expect(localizeMessage('Something new the rules do not know.', 'fi')).toBe('Something new the rules do not know.');
  });
});

describe('author of the study (U43)', () => {
  it('in the meta line and the basis of both reports; kept in the project file; empty = left out', () => {
    const withAuthor = { ...project, author: 'A. Engineer, Marina Oy' };
    const html = buildReportHtml({ project: withAuthor, layout, model, image: null, language: 'fi', date: '2026-12-02' });
    expect(html).toContain('Laatija: A. Engineer, Marina Oy');
    expect(buildReportHtml({ project, layout, model, image: null, language: 'en', date: '2026-12-02' })).toContain(translate('en', 'basis.noAuthor'));
    const back = parseProject(serializeProject(withAuthor));
    expect(back.ok && back.project.author).toBe('A. Engineer, Marina Oy');
    const store = createAppStore();
    store.getState().replaceProject(withAuthor);
    store.getState().setProjectAuthor('  ');
    expect('author' in store.getState().project).toBe(false);
  });
});
