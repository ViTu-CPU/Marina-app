/**
 * Printable report of the selected alternative (U24): one self-contained HTML document
 * with A4 print styles. The browser prints it; "Save as PDF" gives the PDF report
 * (SPEC Phase 3). Every page carries the disclaimer (SPEC §1).
 */
import { frictionSensitivity, MOORING_NOTES, type AnchoringParams } from '../../engine/anchoring';
import { BOM_GROUPS, type BomGroup } from '../../engine/bom';
import { as3962NotesFor, dbw2005NotesFor } from '../as3962Notes';
import type { Layout, Params, Project } from '../../engine/model';
import { targetCount } from '../../engine/targets';
import { translate, type Language, type StringKey } from '../../i18n';
import { comparisonRows } from '../compare';
import { anchoringStatusLabel, computeCostModel, excludesLabel, type CostModel } from '../costModel';
import { formatCount, formatEuro, formatKn, formatLength } from '../format';
import { groupIssues } from '../issueGroups';
import { esc, printDocument, tableHelpers } from './htmlDoc';
import { pierSummaries } from './berthList';
import { anchoringPlanSvg, equipmentPlanSvg, layoutPlanSvg } from './planSvg';
import { basisRows, notesList, summaryHtml } from './reportSummary';
import { fairwayWidthFor } from '../../engine/fill';
import { waveHeightChartSvg, waveScreeningParts } from './waveReport';
import { reportPosition, type FigureMissing, type MapFigure, type ReportFigures } from './reportFigures';
import { designBasis, solutionReasons } from './reportReasons';
import { HEL_SOURCE } from '../../state/helsinki';
import { OSM_ATTRIBUTION } from '../../state/geo';
import { pierAxis } from '../../engine/rows';
import { bearingOf, waveAssessment } from '../../engine/waves';

export interface ReportInput {
  project: Project;
  layout: Layout;
  /** Anchoring plan and cost estimate; null without a price list. */
  model: CostModel | null;
  /** PNG of the canvas as a data URL, or null. */
  image: string | null;
  language: Language;
  /** Date of the report, YYYY-MM-DD. */
  date: string;
  /** U46: the map figures prepared when printing; missing = not prepared (each says it could not be loaded). */
  figures?: ReportFigures | null;
}

const BOM_GROUP_KEY: Record<BomGroup, StringKey> = {
  pontoons: 'bom.pontoons',
  fingers: 'bom.fingers',
  gangways: 'bom.gangways',
  anchoring: 'bom.anchoring',
  fittings: 'bom.fittings',
  labour: 'bom.labour',
  plant: 'bom.plant',
};

/** D70: products as "length × width" with the numbers as entered, m. */
const formatProducts = (list: readonly { length: number; width: number; maxBoat?: number }[]): string =>
  list.map((x) => `${x.length} × ${x.width}${x.maxBoat === undefined ? '' : ` (boats ≤ ${x.maxBoat})`}`).join('; ');

/** Numeric dock and fairway parameters shown under the inputs (the labels carry the unit). */
const PARAMS: (keyof Params)[] = [
  'mainPierWidth',
  'fingerWidth',
  'fingerLengthRatio',
  'beamClearance',
  'lengthClearance',
  'shoreOffset',
  'maxMainPierLength',
  'fairwayFactor',
  'fairwayMin',
  'obstacleClearance',
];

/** Anchoring inputs shown in the report (the labels carry the unit). */
const ANCHORING: (keyof AnchoringParams)[] = [
  'depth',
  'highWater',
  'lowWater',
  'windSpeed',
  'leewardFactor',
  'waveLineLoad',
  'waveMin',
  'waveLoadFullHs',
  'waveLoadZeroHs',
  'currentSpeed',
  'pontoonDraft',
  'extraStatic',
  'iceLineLoad',
  'iceThickness',
  'unevenFactor',
  'slopeDeg',
  'capacityFactor',
  'lineSpacing',
  'splayAngle',
  'chainLengthFactor',
  'chainSafetyFactor',
  'corrosionAllowance',
  'slidingSafetyFactor',
  'maxAnchorMass',
  'maxAnchorsPerLine',
  'tipAnchorMinLength',
  'fingerPileMinLength',
];

export function buildReportHtml(input: ReportInput): string {
  const { project, layout, model, language, date } = input;
  const t = (key: StringKey) => translate(language, key);
  const { table, kv } = tableHelpers(t);
  /** U42: engine messages in the report's language. */
  const issues = (list: Layout['issues']) =>
    list.length === 0
      ? `<p class="small">${esc(t('results.noIssues'))}</p>`
      : `<ul>${groupIssues(list)
          .map((g) => `<li><b>${esc(t(`severity.${g.severity}`))}</b>: ${esc(g.issues[0]!.message)}${g.issues.length > 1 ? ` <i>(+${g.issues.length - 1} ${esc(t('issues.similar'))})</i>` : ''}</li>`)
          .join('')}</ul>`;
  const parts: string[] = [];

  // Title and disclaimer.
  const strategy = layout.modified ? `${layout.strategy}, ${t('results.manuallyEdited')}` : layout.strategy;
  parts.push(`<h1>${esc(project.name || t('app.title'))}</h1>`);
  parts.push(
    `<p class="meta">${esc(t('report.title'))} · ${esc(t('report.date'))} ${esc(date)}${project.author ? ` · ${esc(t('report.author'))}: ${esc(project.author)}` : ''} · ${esc(t('report.alternative'))}: ${esc(layout.name)} (${esc(strategy)}) · ${esc(t('report.status'))}: ${esc(t(`feasibility.${layout.feasibility}`))}</p>`,
  );
  parts.push(`<div class="disclaimer">${esc(t('app.disclaimer'))}</div>`);
  // U38: key figures and the open items first.
  const asNotes = as3962NotesFor(project, layout, model?.choices.pontoonFreeboard ?? null);
  const dbwNotes = dbw2005NotesFor(project, layout);
  const waves = waveAssessment(project.waves, project.anchoring.depth, layout.piers.map((p) => ({ id: p.id, bearing: bearingOf(pierAxis(p).along) })));
  parts.push(`<h2>${esc(t('summary.title'))}</h2>`);
  parts.push(summaryHtml({ project, layout, model, waves, asNotes, dbwNotes, language }));
  /** U38: long tables go to the appendix at the end. */
  const appendix: string[] = [];
  // U46: the solution and its reasons, the figures (each with its basis) and the design basis by topic.
  parts.push(...reasonsAndFigures({ ...input, t, table }));

  // Comparison of the alternatives, the reported one highlighted.
  const selected = project.layouts.findIndex((l) => l.id === layout.id);
  const rows = comparisonRows(project.layouts, project.boatClasses, language, project.params.berthTarget);
  // U40: the cost of every alternative from the same price list, below the geometric rows.
  if (model) {
    const others = project.layouts.map((l) => (l.id === layout.id ? model : computeCostModel(project, l, model.priceList)));
    const euro = (v: number) => `${formatEuro(v, language)} €`;
    const cell = (f: (m: CostModel) => string) => others.map((m) => (m ? f(m) : '–'));
    const unpriced = others.some((m) => (m?.estimate.unpriced.length ?? 0) > 0);
    rows.push(
      { label: { text: `${t('cost.totalVat0')}${unpriced ? ` (${t('compare.excludesUnpriced')})` : ''}` }, unit: '', values: cell((m) => euro(m.estimate.totalVat0)), best: [] },
      { label: { text: t('cost.range') }, unit: '', values: cell((m) => `${euro(m.estimate.range[0])} … ${euro(m.estimate.range[1])}`), best: [] },
      { label: { text: t('cost.perBerth') }, unit: '', values: cell((m) => euro(m.estimate.perBerth)), best: [] },
      {
        label: { text: t('compare.pileLines') },
        unit: '',
        values: cell((m) => {
          const seabed = m.anchoring.lines.filter((l) => l.fixing === 'seabed' && l.role !== 'buoy');
          const guide = m.anchoring.piles.filter((x) => x.kind === 'guide').length;
          return `${formatCount(seabed.filter((l) => l.status !== 'OK').length, language)} / ${formatCount(seabed.length, language)}${guide > 0 ? ` · ${t('compare.guidePiles').replace('{n}', formatCount(guide, language))}` : ''}`;
        }),
        best: [],
      },
    );
  }
  parts.push(`<h2>${esc(t('results.comparison'))}</h2>`);
  parts.push(
    `<table class="data"><thead><tr><th></th>${project.layouts
      .map((l, i) => `<th class="n${i === selected ? ' sel' : ''}">${esc(l.name)}<br><span class="small">${esc(l.strategy)}</span></th>`)
      .join('')}</tr></thead><tbody>${rows
      .map(
        (r) =>
          `<tr><td>${esc('key' in r.label ? t(r.label.key) : r.label.text)}${r.unit ? ` (${esc(r.unit)})` : ''}</td>${r.values
            .map((v, i) => `<td class="n${i === selected ? ' sel' : ''}">${esc(v)}</td>`)
            .join('')}</tr>`,
      )
      .join('')}</tbody></table>`,
  );
  parts.push(`<h3>${esc(t('results.issues'))}: ${esc(layout.name)}</h3>${issues(layout.issues)}`);

  // U41: berths per pier and boat class (the full berth list is the Excel export "Berth list").
  const piersSummary = pierSummaries(layout);
  const used = project.boatClasses.filter((c) => piersSummary.some((p) => (p.byClass[c.id] ?? 0) > 0));
  if (piersSummary.length > 0) {
    parts.push(`<h3>${esc(t('berthList.title'))}</h3>`);
    parts.push(
      `<div class="compact">${table(
        [t('berthList.pier'), `${t('berthList.length')} (m)`, ...used.map((c) => c.name), t('berthList.total')],
        [
          ...piersSummary.map((p) => [esc(p.pierId), esc(formatLength(p.length, language)), ...used.map((c) => esc(formatCount(p.byClass[c.id] ?? 0, language))), `<strong>${esc(formatCount(p.total, language))}</strong>`]),
          [
            `<strong>${esc(t('berthList.total'))}</strong>`,
            `<strong>${esc(formatLength(piersSummary.reduce((s2, p) => s2 + p.length, 0), language))}</strong>`,
            ...used.map((c) => `<strong>${esc(formatCount(piersSummary.reduce((s2, p) => s2 + (p.byClass[c.id] ?? 0), 0), language))}</strong>`),
            `<strong>${esc(formatCount(piersSummary.reduce((s2, p) => s2 + p.total, 0), language))}</strong>`,
          ],
        ],
        used.map((_, i) => i + 2).concat([1, used.length + 2]),
      )}</div>`,
    );
    parts.push(`<p class="small">${esc(t('berthList.note'))}</p>`);
  }

  // Inputs.
  const counts = project.params.berthTarget === 'count';
  parts.push(`<h2>${esc(t('report.inputs'))}</h2><div class="cols"><div>`);
  parts.push(`<h3>${esc(t('section.boats'))}</h3>`);
  parts.push(
    table(
      [t('boats.name'), t('boats.length'), t('boats.beam'), counts ? t('boats.count') : t('boats.share')],
      project.boatClasses.map((c) => [
        esc(c.name),
        esc(formatLength(c.length, language)),
        esc(formatLength(c.beam, language)),
        esc(counts ? formatCount(targetCount(c), language) : formatCount(c.share * 100, language)),
      ]),
      [1, 2, 3],
    ),
  );
  parts.push(`<h3>${esc(t('section.dock'))} / ${esc(t('section.fairway'))}</h3>`);
  const p = project.params;
  parts.push(
    kv([
      ...PARAMS.map((k): [string, string] => [t(`param.${k}` as StringKey), String(p[k])]),
      [t('param.boatsPerBay'), String(p.boatsPerBay)],
      [t('param.orientation'), p.orientation === 'auto' ? t('param.orientationAuto') : `${p.orientation}°`],
      [t('param.fingerProducts'), p.fingerProducts.length > 0 ? formatProducts(p.fingerProducts) : '–'],
      ...(p.berthType === 'yBoom' || p.berthType === 'mixed' ? [[t('param.boomProducts'), p.boomProducts.length > 0 ? formatProducts(p.boomProducts) : '–'] as [string, string]] : []),
    ]),
  );
  parts.push(`<p class="small">${esc(t('param.assumption'))}</p></div><div>`);
  parts.push(`<h3>${esc(t('section.anchoring'))}</h3>`);
  const a = project.anchoring;
  parts.push(
    kv([
      [t('anchoring.seabed'), t(`seabed.${a.seabed}` as StringKey)],
      ...ANCHORING.map((k): [string, string] => [t(`anchoring.${k}` as StringKey), String(a[k])]),
      ...(a.normalHighWater === null ? [] : [[t('anchoring.normalHighWater'), String(a.normalHighWater)] as [string, string]]),
      ...(a.normalLowWater === null ? [] : [[t('anchoring.normalLowWater'), String(a.normalLowWater)] as [string, string]]),
      [t('anchoring.friction'), a.seabed === 'softClayMud' ? '–' : String(a.friction[a.seabed])],
      [t('anchoring.winterInWater'), t(a.winterInWater ? 'common.yes' : 'common.no')],
      ...(a.capacityFactorSource ? [[t('anchoring.capacityFactorSource'), a.capacityFactorSource] as [string, string]] : []),
      ...(a.cohesive
        ? (Object.entries(a.cohesive) as [keyof NonNullable<typeof a.cohesive>, number][]).map(([k, v]): [string, string] => [`${t('anchoring.cohesive')}: ${t(`cohesive.${k}` as StringKey)}`, String(v)])
        : []),
    ]),
  );
  // D50: where the water levels came from.
  const wl = project.waterLevels;
  if (wl) {
    const m = (x: number) => formatLength(x, language);
    parts.push(
      `<p class="small">${esc(t('levels.applied'))} ${esc(wl.station)} (${esc(t(wl.source === 'fmi' ? 'levels.sea' : 'levels.lake'))}, ${esc(m(wl.distance / 1000))} km, ${wl.startYear}–${wl.endYear}): ${esc(t('levels.values'))} ${esc([wl.levels.hw, wl.levels.mhw, wl.levels.mw, wl.levels.mnw, wl.levels.nw].map(m).join(' / '))} m; ${esc(wl.fetchedOn)}. ${esc(t('levels.note'))}</p>`,
    );
  }
  parts.push('</div></div>');
  // U38: where the site is and what the study is based on.
  parts.push(`<h3>${esc(t('basis.title'))}</h3>`);
  parts.push(kv(basisRows(project, layout, model, language)));

  // D40, D41, D47: wave screening, when a fetch and a wind are entered.
  parts.push(...waveScreeningParts(project, layout.piers, language));

  // D52, D80: AS 3962:2020 advisory checks, notes of one kind grouped (U38).
  parts.push(`<h2>${esc(t('as3962.title'))}</h2>`);
  parts.push(asNotes.length === 0 ? `<p>${esc(t('as3962.none'))}</p>` : notesList(asNotes, language));
  parts.push(`<p class="small">${esc(t('as3962.note'))}</p>`);

  // I132: California DBW 2005 advisory checks.
  parts.push(`<h2>${esc(t('dbw2005.title'))}</h2>`);
  parts.push(dbwNotes.length === 0 ? `<p>${esc(t('dbw2005.none'))}</p>` : notesList(dbwNotes, language));
  parts.push(`<p class="small">${esc(t('dbw2005.note'))}</p>`);

  // Anchoring plan and cost estimate.
  if (!model) {
    parts.push(`<h2>${esc(t('section.anchoringPlan'))}</h2><p>${esc(t('report.noPriceList'))}</p>`);
  } else {
    const { anchoring, estimate, priceList } = model;
    const name = (id: string | null) => (id ? (priceList.products.find((x) => x.id === id)?.name ?? id) : t('anchoring.none'));
    const sum = (key: (l: (typeof anchoring.lines)[number]) => string, value: (l: (typeof anchoring.lines)[number]) => number, lines = anchoring.lines) => {
      const map = new Map<string, number>();
      for (const l of lines) map.set(key(l), (map.get(key(l)) ?? 0) + value(l));
      return [...map.entries()];
    };
    parts.push(`<h2>${esc(t('section.anchoringPlan'))}</h2>`);
    parts.push(
      kv([
        [t('anchoring.lines'), formatCount(anchoring.lines.length, language)],
        [t('anchoring.status'), anchoringStatusLabel(t, anchoring, language)],
        [t('anchoring.maxLine'), `${formatKn(anchoring.lines.reduce((m, l) => Math.max(m, l.horizontalKn), 0), language)} kN`],
        [t('anchoring.maxMass'), `${formatCount(anchoring.lines.filter((l) => l.role !== 'buoy' && Number.isFinite(l.requiredAnchorKg)).reduce((m, l) => Math.max(m, l.requiredAnchorKg), 0), language)} kg`],
        ...(anchoring.lines.some((l) => l.role === 'buoy')
          ? ([
              [t('anchoring.buoys'), formatCount(anchoring.lines.filter((l) => l.role === 'buoy').length, language)],
              [t('anchoring.maxSinker'), `${formatCount(anchoring.lines.filter((l) => l.role === 'buoy').reduce((m, l) => Math.max(m, l.requiredAnchorKg), 0), language)} kg`],
            ] as [string, string][])
          : []),
        ...sum((l) => name(l.chainId), (l) => l.chainLength).map(([n, m]): [string, string] => [`${t('anchoring.chains')}: ${n}`, `${formatLength(m, language)} m`]),
        ...sum(
          (l) => (l.status === 'INSUFFICIENT' ? t('anchoring.insufficientAnchor') : l.status === 'PILE' && !l.anchorId ? t('anchoring.pileAnchor') : name(l.anchorId)),
          (l) => l.anchorCount,
          anchoring.lines.filter((l) => l.fixing === 'seabed'),
        ).map(([n, c]): [string, string] => [`${t('anchoring.anchors')}: ${n}`, formatCount(c, language)]),
        ...(anchoring.lines.some((l) => l.fixing === 'wall') ? [[t('anchoring.wallFixings'), formatCount(anchoring.lines.filter((l) => l.fixing === 'wall').length, language)] as [string, string]] : []),
        ...(anchoring.piles.some((x) => x.kind !== 'guide') ? [[t('anchoring.endPiles'), formatCount(anchoring.piles.filter((x) => x.kind !== 'guide').length, language)] as [string, string]] : []),
        ...(anchoring.piles.some((x) => x.kind === 'guide')
          ? [[t('anchoring.guidePiles'), `${formatCount(anchoring.piles.filter((x) => x.kind === 'guide').length, language)} (${[...new Set(anchoring.piles.filter((x) => x.kind === 'guide').map((x) => x.holdsId))].join(', ')})`] as [string, string]]
          : []),
      ]),
    );
    // U39, U46: the anchoring plan drawing is among the figures.
    // D64: the spec's required text, the load table and the governing cases.
    parts.push(`<p class="disclaimer">${esc(t('mooring.disclaimer'))}</p>`);
    const n2 = (x: number) => formatKn(x, language);
    appendix.push(`<h3>${esc(t('mooring.loads'))}</h3>`);
    appendix.push(
      table(
        [t('mooring.pontoon'), t('mooring.case'), t('mooring.wind'), t('mooring.current'), t('mooring.wave'), t('mooring.uls')],
        anchoring.loads.flatMap((pl) => pl.cases.map((c) => [esc(pl.id), esc(c.id), esc(n2(c.wind)), esc(n2(c.current)), esc(n2(c.wave)), esc(n2(c.F_uls))])),
        [2, 3, 4, 5],
      ),
    );
    // I122: an access pontoon's load carried by the piers attached to it.
    const transfers = anchoring.loads.flatMap((pl) => pl.transfers.map((x) => `${pl.id} ${x.case} → ${x.to} ${x.toCase}: ${n2(x.kN)} kN`));
    if (transfers.length > 0) appendix.push(`<p>${esc(t('mooring.transfers'))} ${esc(transfers.join('; '))}</p>`);
    parts.push(`<h3>${esc(t('mooring.governing'))}</h3>`);
    // Factor of safety with its colour of the spec (§8): ● target met, ◐ at least 1, ○ below 1.
    const fosText = (x: number | null | undefined, goal: number) =>
      x === null || x === undefined || !Number.isFinite(x) ? '–' : `${x.toFixed(2)} ${x >= goal - 1e-9 ? '●' : x >= 1 ? '◐' : '○'}`;
    parts.push(
      table(
        [t('mooring.pontoon'), t('anchoring.lines'), t('mooring.case'), 'Th (kN)', 'Fv (kN)', t('mooring.chainFoS'), t('mooring.anchorFoS'), t('mooring.massReq'), t('mooring.anchors')],
        anchoring.loads.map((pl) => {
          const own = anchoring.lines.filter((l) => l.holdsId === pl.id && l.fixing === 'seabed');
          const worst = own.reduce<(typeof own)[number] | null>((w, l) => (!w || (l.governing?.anchorFoS ?? Infinity) < (w.governing?.anchorFoS ?? Infinity) ? l : w), null);
          const g = worst?.governing ?? null;
          const masses = own.map((l) => l.requiredAnchorKg).filter((x) => Number.isFinite(x));
          const piles = own.filter((l) => l.status !== 'OK').length;
          const guide = anchoring.piles.filter((x) => x.kind === 'guide' && x.holdsId === pl.id).length;
          return [
            esc(pl.id),
            esc(formatCount(own.length, language)),
            esc(g ? `${g.case} ${g.waterLevel}` : '–'),
            esc(g ? n2(g.Th) : '–'),
            esc(g ? n2(g.Fv) : '–'),
            esc(fosText(own.reduce((m, l) => Math.min(m, l.chainFoS ?? Infinity), Infinity), project.anchoring.chainSafetyFactor)),
            esc(fosText(g?.anchorFoS, project.anchoring.slidingSafetyFactor)),
            esc(masses.length > 0 ? `${formatCount(Math.max(...masses), language)} kg` : '–'),
            esc(guide > 0 ? t('compare.guidePiles').replace('{n}', formatCount(guide, language)) : `${formatCount(own.length - piles, language)} / ${formatCount(piles, language)}`),
          ];
        }),
        [1, 3, 4, 5, 6, 7],
      ),
    );
    parts.push(`<p class="small">${esc(t('mooring.legend'))}</p>`);
    parts.push(issues(anchoring.issues));
    appendix.push(`<h3>${esc(t('mooring.notes'))}</h3><ul class="small">${MOORING_NOTES.map((n) => `<li>${esc(n.text)}</li>`).join('')}</ul>`);
    // D62: block masses for other friction coefficients.
    const sens = frictionSensitivity(anchoring.lines, project.anchoring, priceList);
    if (sens.lines > 0) {
      const dec = (x: number) => String(x);
      appendix.push(`<h3>${esc(t('sensitivity.title'))}</h3>`);
      appendix.push(
        table(
          [t('sensitivity.friction'), `${t('sensitivity.largest')} (kg)`, `${t('sensitivity.total')} (t)`, `${t('sensitivity.feasible')} (${sens.maxPerLine > 1 ? `${sens.maxPerLine} × ` : ''}${formatCount(sens.heaviestBlockKg, language)} kg)`],
          sens.rows.map((r) => [
            `${esc(dec(r.friction))}${r.current ? ` (${esc(t('sensitivity.inUse'))})` : ''}`,
            esc(formatCount(r.maxKg, language)),
            esc(formatCount(r.totalKg / 1000, language)),
            `${esc(formatCount(r.feasible, language))} / ${esc(formatCount(sens.lines, language))}`,
          ]),
          [1, 2, 3],
        ),
      );
      appendix.push(`<p class="small">${esc(t('sensitivity.note'))}</p>`);
    }
    appendix.push(`<p class="small">${esc(t('anchoring.note'))}</p><p class="small">${esc(t('anchoring.compare'))}</p>`);

    parts.push(`<h2>${esc(t('section.cost'))}</h2>`);
    const euro = (v: number) => `${formatEuro(v, language)} €`;
    const excludes = excludesLabel(t, estimate.unpriced.length);
    parts.push(
      kv([
        ...BOM_GROUPS.map((g): [string, string] => [t(BOM_GROUP_KEY[g]), euro(estimate.byGroup[g])]),
        [t('cost.subtotal'), euro(estimate.subtotal)],
        [t('cost.overhead'), euro(estimate.overhead)],
        [t('cost.contingency'), euro(estimate.contingency)],
        [`${t('cost.totalVat0')}${excludes}`, euro(estimate.totalVat0)],
        [`${t('cost.vat')} ${String(estimate.vatPct)} %`, euro(estimate.vat)],
        [`${t('cost.totalWithVat')}${excludes}`, euro(estimate.totalWithVat)],
        [t('cost.range'), `${euro(estimate.range[0])} … ${euro(estimate.range[1])}`],
        [t('cost.perBerth'), euro(estimate.perBerth)],
        [t('cost.perPierMetre'), euro(estimate.perPierMetre)],
      ]),
    );
    // D62: what the totals leave out, by name.
    if (estimate.unpriced.length > 0) {
      parts.push(`<h3>${esc(t('cost.unpriced'))}: ${formatCount(estimate.unpriced.length, language)}</h3>`);
      parts.push(
        table(
          [t('cost.product'), t('cost.quantity'), t('report.basis')],
          estimate.unpriced.map((u) => [esc(u.name), `${esc(String(Math.round(u.quantity * 10) / 10))} ${esc(u.unit)}`, `<span class="small">${esc(u.reason)}</span>`]),
          [1],
        ),
      );
    }
    // D65: rescue ladders, safety equipment posts and power and water pedestals.
    const eq = estimate.equipment.items;
    const nOf = (k: string) => formatCount(eq.filter((x) => x.kind === k).length, language);
    parts.push(`<h3>${esc(t('equipment.title'))}</h3>`);
    parts.push(
      kv([
        [t('legend.ladder'), nOf('ladder')],
        [t('legend.safetyPost'), nOf('safetyPost')],
        [t('legend.pedestal'), `${nOf('pedestal')} (${formatCount(estimate.equipment.berths, language)} ${t('equipment.berths')})`],
      ]),
    );
    parts.push(`<p class="small">${esc(t('equipment.note'))}</p>`);
    parts.push(`<p class="small">${esc(t('cost.note'))} ${esc(t('cost.benchmark'))}</p>`);
    if (estimate.notes.length > 0) parts.push(`<ul class="small">${estimate.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`);
    parts.push(`<h3>${esc(t('cost.bom'))}</h3>`);
    parts.push(
      table(
        [t('cost.product'), t('cost.quantity'), t('report.unitPrice'), t('report.total'), t('report.basis')],
        estimate.lines.map((l) => [
          `${esc(l.name)}<br><span class="small">${esc(l.supplier)}</span>`,
          `${esc(String(l.orderQuantity))} ${esc(l.unit)}`,
          l.unitPrice === null ? '–' : esc(euro(l.unitPrice)),
          l.total === null ? '–' : esc(euro(l.total)),
          `<span class="small">${esc(l.basis)}</span>`,
        ]),
        [1, 2, 3],
      ),
    );

    // Sources: the price list's cost parameters and the products' sources (appendix, U38).
    appendix.push(`<h3>${esc(t('report.sources'))}</h3>`);
    appendix.push(`<p>${esc(t('report.sourcesNote'))}</p>`);
    appendix.push(`<h3>${esc(t('report.priceParams'))}</h3>`);
    appendix.push(
      table(
        [t('report.item'), t('report.value'), t('report.source')],
        priceList.parameters.map((x) => [esc(x.description || x.key), esc(`${x.value} ${x.unit}`.trim()), `<span class="small">${esc(x.source)}</span>`]),
        [1],
      ),
    );
    appendix.push(`<h3>${esc(t('report.productSources'))}</h3>`);
    const used = estimate.lines.filter((l, i, all) => all.findIndex((x) => x.productId === l.productId) === i);
    appendix.push(
      table(
        [t('cost.product'), t('report.source'), t('report.date')],
        used.map((l) => [
          `${esc(l.name)}${/ESTIMATE|Assumption/.test(l.note) ? `<br><span class="small">${esc(l.note)}</span>` : ''}`,
          l.sourceUrl ? `<a href="${esc(l.sourceUrl)}">${esc(l.sourceUrl)}</a>` : '–',
          esc(l.sourceDate),
        ]),
      ),
    );
  }

  if (appendix.length > 0) parts.push(`<h2 class="appendix">${esc(t('report.appendix'))}</h2>`, ...appendix);

  return printDocument(language, `${project.name || t('app.title')} – ${t('report.title')}`, parts.join('\n'));
}

/** U46: one figure block: the content and a caption with what it shows and its basis. */
const figureBlock = (name: string, title: string, content: string, caption: string, basis: string, t: (key: StringKey) => string): string =>
  `<figure class="fig" data-testid="fig-${name}"><h3>${esc(title)}</h3>${content}<figcaption>${esc(caption)} <b>${esc(t('fig.basis'))}</b> ${esc(basis)}</figcaption></figure>`;

const missingFigure = (name: string, title: string, t: (key: StringKey) => string, reason: FigureMissing): string =>
  `<h3>${esc(title)}</h3><p class="small" data-testid="fig-${name}-missing">${esc(t(`figure.missing.${reason}` as StringKey))}</p>`;

/** U46: "Solution and reasons", "Figures" and "Design basis" of the layout report. */
function reasonsAndFigures(input: ReportInput & { t: (key: StringKey) => string; table: ReturnType<typeof tableHelpers>['table'] }): string[] {
  const { project, layout, model, image, language, t, table } = input;
  const figures = input.figures ?? null;
  const out: string[] = [];
  const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? `{${k}}`);
  const n = (v: number) => formatCount(v, language);
  const m = (v: number) => `${formatLength(v, language)} m`;

  out.push(`<h2>${esc(t('report.reasons'))}</h2>`);
  out.push(
    `<ul class="reasons">${solutionReasons(project, layout, model, language)
      .map((r) => `<li>${esc(r.text)}${r.sources.length > 0 ? ` <span class="small">(${esc(r.sources.join(', '))})</span>` : ''}</li>`)
      .join('')}</ul>`,
  );

  out.push(`<h2>${esc(t('report.figures'))}</h2>`);
  const mapFigure = (name: 'location' | 'plan' | 'waves', title: string, figure: MapFigure | null, caption: string, basis: string, extra = '') =>
    figure && 'image' in figure
      ? figureBlock(name, title, `<img class="map" src="${figure.image}" alt="${esc(title)}">${extra}`, caption, basis, t)
      : missingFigure(name, title, t, figure && 'missing' in figure ? figure.missing : 'noAnswer');
  const { position } = reportPosition(project);
  const where = position ? `${position.lat.toFixed(4)}, ${position.lon.toFixed(4)} (WGS 84)` : '–';
  out.push(mapFigure('location', t('fig.location'), figures?.location ?? null, fill(t('fig.locationCaption'), { where }), `${OSM_ATTRIBUTION} (U17); ${t('fig.positionBasis')} (U36)`));
  out.push(mapFigure('plan', t('fig.plan'), figures?.plan ?? null, t('fig.planCaption'), `${HEL_SOURCE} (U34)`));

  // The layout plan (U39); the screen capture only where it shows a map or a background.
  const active = project.boatClasses.filter((c) => layout.berths.some((b) => !b.removed && b.boatClassId === c.id));
  const longest = active.reduce((x, c) => Math.max(x, c.length), 0);
  const fairway = longest > 0 ? fairwayWidthFor(longest, project.params, project.params.berthType) : null;
  const onMap = (project.map !== null && !project.map.startMap) || project.background !== null;
  const screen = image && onMap ? `<h3>${esc(t('plan.screen'))}</h3><img class="map" src="${image}" alt="${esc(t('report.mapAlt'))}">` : '';
  out.push(
    figureBlock(
      'layout',
      t('plan.title'),
      layoutPlanSvg({ site: project.site, layout, classes: project.boatClasses, fairwayWidth: fairway, language }) + screen,
      `${t('plan.caption')} ${fill(t('fig.layoutFigures'), { berths: n(layout.stats.totalBerths), piers: m(layout.stats.mainPierLength), fairway: fairway === null ? '–' : m(fairway) })}`,
      t('fig.layoutBasis'),
      t,
    ),
  );

  const assessment = waveAssessment(project.waves, project.anchoring.depth, layout.piers.map((p) => ({ id: p.id, bearing: bearingOf(pierAxis(p).along) })));
  const chart = waveHeightChartSvg(assessment, language);
  const waveMap = figures?.waves ?? null;
  if (chart && !(waveMap && 'image' in waveMap)) {
    // Fetches entered by hand (D47) or a map that did not load: the Hm0 chart is the figure.
    const why = waveMap && 'missing' in waveMap && waveMap.missing === 'noFetches' ? t('fig.wavesNoMap') : t('figure.missing.noAnswer');
    out.push(figureBlock('waves', t('fig.waves'), `<div class="chart">${chart}</div><p class="small">${esc(why)}</p>`, t('fig.wavesCaption'), t('fig.wavesBasis'), t));
  } else {
    out.push(mapFigure('waves', t('fig.waves'), waveMap, t('fig.wavesCaption'), `${t('fig.wavesBasis')}; ${OSM_ATTRIBUTION} (U17)`, chart ? `<div class="chart">${chart}</div>` : ''));
  }

  if (!model) {
    out.push(missingFigure('anchoring', t('plan.anchoringTitle'), t, 'noPriceList'));
    out.push(missingFigure('equipment', t('fig.equipment'), t, 'noPriceList'));
  } else {
    const { anchoring, estimate } = model;
    out.push(
      figureBlock(
        'anchoring',
        t('plan.anchoringTitle'),
        anchoringPlanSvg({ site: project.site, layout, lines: anchoring.lines, piles: anchoring.piles, language }),
        `${t('plan.anchoringCaption')} ${fill(t('fig.anchoringFigures'), { lines: n(anchoring.lines.length), status: anchoringStatusLabel(t, anchoring, language) })}`,
        t('fig.anchoringBasis'),
        t,
      ),
    );
    const items = estimate.equipment.items;
    const of = (k: string) => n(items.filter((x) => x.kind === k).length);
    out.push(
      figureBlock(
        'equipment',
        t('fig.equipment'),
        equipmentPlanSvg({ site: project.site, layout, items, language }),
        fill(t('fig.equipmentFigures'), { ladders: of('ladder'), posts: of('safetyPost'), pedestals: of('pedestal') }),
        t('fig.equipmentBasis'),
        t,
      ),
    );
  }

  out.push(`<h2>${esc(t('report.designBasis'))}</h2>`);
  for (const topic of designBasis(project, layout, model, language)) {
    out.push(`<h3>${esc(t(`basisTopic.${topic.topic}` as StringKey))}</h3>`);
    out.push(
      `<div class="compact">${table(
        [t('report.item'), t('report.value'), t('basisCol.reason'), t('report.source')],
        topic.rows.map((r) => [esc(r.item), esc(r.value), esc(r.reason), `<span class="small">${esc(r.source)}</span>`]),
      )}</div>`,
    );
  }
  return out;
}
