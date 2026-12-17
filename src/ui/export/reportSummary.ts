/**
 * U38: parts of the layout report that summarise rather than list: the summary box with key figures
 * and the open items, advisory notes grouped by kind, and the basis of the study (traceability).
 */
import type { As3962Note } from '../../engine/as3962';
import type { Layout, Project } from '../../engine/model';
import type { WaveAssessment } from '../../engine/waves';
import { WAVE_SECTORS } from '../../engine/waves';
import { translate, type Language, type StringKey } from '../../i18n';
import type { CostModel } from '../costModel';
import { formatCount, formatEuro, formatLength } from '../format';
import { localizeMessage } from '../fiMessages';
import { esc } from './htmlDoc';

export interface NoteGroup {
  note: As3962Note;
  /** Elements of the other notes of the same kind (same code, clause and severity). */
  others: string[];
  count: number;
}

/** Advisory notes of one kind (code, clause, severity) as one entry: the first note and the others' elements. */
export function groupNotes(notes: readonly As3962Note[]): NoteGroup[] {
  const groups = new Map<string, NoteGroup>();
  for (const n of notes) {
    const key = `${n.severity}|${n.code}|${n.clause}`;
    const g = groups.get(key);
    if (g) {
      g.count++;
      if (n.elementId) g.others.push(n.elementId);
    } else groups.set(key, { note: n, others: [], count: 1 });
  }
  const list = [...groups.values()];
  return [...list.filter((g) => g.note.severity === 'warning'), ...list.filter((g) => g.note.severity !== 'warning')];
}

/** The grouped notes as an HTML list in the language of `t`. */
export function notesList(notes: readonly As3962Note[], language: Language): string {
  const t = (key: StringKey) => translate(language, key);
  return `<ul>${groupNotes(notes)
    .map(
      (g) =>
        `<li${g.note.severity === 'warning' ? ' class="warn"' : ''}><strong>${esc(g.note.clause)}</strong> ${esc(localizeMessage(g.note.message, language))}${
          g.count > 1 ? ` <i>(+${g.count - 1} ${esc(t('issues.similar'))}${g.others.length > 0 ? `: ${esc(g.others.join(', '))}` : ''})</i>` : ''
        }</li>`,
    )
    .join('')}</ul>`;
}

export interface SummaryInput {
  project: Project;
  layout: Layout;
  model: CostModel | null;
  waves: WaveAssessment | null;
  asNotes: readonly As3962Note[];
  dbwNotes: readonly As3962Note[];
  language: Language;
}

/** An open item of the summary: 'bad' items are shown first and in red. */
export interface OpenItem {
  bad: boolean;
  text: string;
}

/**
 * U38: what a reader must know first, in order: errors of the layout, berths left out, anchor lines
 * that no concrete block holds, waves over the criteria, unpriced items, warnings of the guidelines.
 */
export function openItems(input: SummaryInput): OpenItem[] {
  const { layout, model, waves, asNotes, dbwNotes, language } = input;
  const t = (key: StringKey) => translate(language, key);
  const n = (x: number) => formatCount(x, language);
  const fill = (key: StringKey, values: Record<string, string>) => Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, v), t(key));
  const items: OpenItem[] = [];
  const errors = layout.issues.filter((i) => i.severity === 'error');
  if (errors.length > 0) items.push({ bad: true, text: fill('summary.errors', { n: n(errors.length), first: localizeMessage(errors[0]!.message, language) }) });
  const leftOut = layout.issues.filter((i) => i.code === 'BERTHS_LEFT_OUT_UNREACHABLE');
  if (leftOut.length > 0) items.push({ bad: true, text: localizeMessage(leftOut[0]!.message, language) });
  if (model) {
    const seabed = model.anchoring.lines.filter((l) => l.fixing === 'seabed' && l.role !== 'buoy');
    const piles = seabed.filter((l) => l.status === 'PILE').length;
    if (piles > 0) items.push({ bad: true, text: fill('summary.piles', { n: n(piles), total: n(seabed.length) }) });
    // D75: chain lines that concrete anchors of the allowed mass do not hold.
    const short = seabed.filter((l) => l.status === 'INSUFFICIENT');
    if (short.length > 0) items.push({ bad: true, text: fill('summary.insufficient', { n: n(short.length), total: n(seabed.length), ids: [...new Set(short.map((l) => l.holdsId))].join(', ') }) });
    // D72: pontoons held by guide piles because no concrete anchor holds them.
    const guide = model.anchoring.piles.filter((x) => x.kind === 'guide');
    if (guide.length > 0) items.push({ bad: true, text: fill('summary.guidePiles', { n: n(guide.length), ids: [...new Set(guide.map((x) => x.holdsId))].join(', ') }) });
    const weak = seabed.filter((l) => l.status === 'OK' && (l.governing?.anchorFoS ?? Infinity) < 1).length;
    if (weak > 0) items.push({ bad: true, text: fill('summary.weakAnchors', { n: n(weak) }) });
    if (model.estimate.unpriced.length > 0) items.push({ bad: false, text: fill('summary.unpriced', { n: n(model.estimate.unpriced.length), names: model.estimate.unpriced.map((u) => localizeMessage(u.name, language)).join('; ') }) });
  }
  if (waves && waves.bad.length > 0) {
    items.push({ bad: true, text: `${fill('summary.waves', { dirs: waves.bad.map((k) => WAVE_SECTORS[k]!).join(', ') })} ${t(`waveAdvice.${waves.advice}`)}` });
  }
  const warnings = (list: readonly As3962Note[]) => groupNotes(list).filter((g) => g.note.severity === 'warning').length;
  const asW = warnings(asNotes);
  const dbwW = warnings(dbwNotes);
  if (asW + dbwW > 0) items.push({ bad: false, text: fill('summary.guidelines', { as: n(asW), dbw: n(dbwW) }) });
  const otherWarnings = layout.issues.filter((i) => i.severity === 'warning' && i.code !== 'BERTHS_LEFT_OUT_UNREACHABLE').length;
  if (otherWarnings > 0) items.push({ bad: false, text: fill('summary.warnings', { n: n(otherWarnings) }) });
  return [...items.filter((x) => x.bad), ...items.filter((x) => !x.bad)];
}

/** U38: the summary box: key figures as tiles and the open items. */
export function summaryHtml(input: SummaryInput): string {
  const { project, layout, model, language } = input;
  const t = (key: StringKey) => translate(language, key);
  const s = layout.stats;
  const byClass = project.boatClasses
    .filter((c) => (s.berthsByClass[c.id] ?? 0) > 0)
    .map((c) => `${c.name} ${formatCount(s.berthsByClass[c.id] ?? 0, language)}`)
    .join(' · ');
  const euro = (v: number) => `${formatEuro(v, language)} €`;
  const tile = (label: string, value: string, sub: string, bad = false) =>
    `<div class="kpi${bad ? ' bad' : ''}"><div class="l">${esc(label)}</div><div class="v">${esc(value)}</div><div class="s">${esc(sub)}</div></div>`;
  const items = openItems(input);
  const tiles = [
    tile(t('summary.berths'), formatCount(s.totalBerths, language), byClass),
    tile(t('summary.pontoon'), `${formatLength(s.pontoonLength, language)} m`, `${t('summary.piers')} ${formatLength(s.mainPierLength, language)} m · ${t('summary.fingers')} ${formatLength(s.fingerLength, language)} m`),
    model
      ? tile(t('summary.cost'), `${euro(model.estimate.range[0])} … ${euro(model.estimate.range[1])}`, `${t('cost.perBerth')} ${euro(model.estimate.perBerth)}${model.estimate.unpriced.length > 0 ? ` · ${t('summary.excludesUnpriced')}` : ''}`)
      : tile(t('summary.cost'), '–', t('report.noPriceList')),
    tile(t('report.status'), t(`feasibility.${layout.feasibility}`), `${formatCount(layout.issues.filter((i) => i.severity === 'error').length, language)} ${t('summary.errorsShort')} · ${formatCount(layout.issues.filter((i) => i.severity === 'warning').length, language)} ${t('summary.warningsShort')}`, layout.feasibility === 'geometricFail'),
  ];
  return `<div class="kpis">${tiles.join('')}</div>${
    items.length === 0
      ? `<div class="summary good">${esc(t('summary.noOpen'))}</div>`
      : `<div class="summary${items.some((x) => x.bad) ? ' bad' : ''}"><strong>${esc(t('summary.open'))}</strong><ul>${items.map((x) => `<li${x.bad ? ' class="warn"' : ''}>${esc(x.text)}</li>`).join('')}</ul></div>`
  }`;
}

/**
 * U38: the basis of the study: where the site is, which inputs the layout was generated from, and
 * the dates of the data fetched from outside (traceability).
 */
export function basisRows(project: Project, layout: Layout, model: CostModel | null, language: Language): [string, string][] {
  const t = (key: StringKey) => translate(language, key);
  const rows: [string, string][] = [];
  const pos = (p: { lat: number; lon: number }) => `${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`;
  const w = project.waves;
  const position = w.location ?? (project.map && !project.map.startMap ? { lat: project.map.lat, lon: project.map.lon } : null);
  rows.push([t('report.author'), project.author ?? t('basis.noAuthor')]);
  rows.push([t('basis.position'), position ? `${pos(position)} (WGS 84)` : t('basis.noPosition')]);
  rows.push([t('basis.inputs'), project.generatedFrom ? `${project.generatedFrom}${layout.modified ? ` · ${t('results.manuallyEdited')}` : ''}` : '–']);
  rows.push([t('basis.alternative'), `${layout.name} (${layout.strategy}) · ${formatCount(project.layouts.length, language)} ${t('basis.alternatives')}`]);
  if (model) rows.push([t('basis.priceList'), `${model.priceList.title}${model.imported ? ` (${t('basis.imported')})` : ''}`]);
  const sd = project.siteDepth.result;
  if (sd) rows.push([t('basis.depth'), `${formatLength(sd.depth, language)} m · ${sd.source === 'emodnet' ? 'EMODnet' : 'SYKE'} · ${sd.fetchedOn}`]);
  if (project.waterLevels) rows.push([t('basis.levels'), `${project.waterLevels.station} · ${project.waterLevels.fetchedOn}`]);
  if (w.autoFetch) rows.push([t('basis.fetches'), `${pos(w.autoFetch.position)} · ${w.autoFetch.fetchedOn}`]);
  if (w.autoDepth) rows.push([t('basis.fetchDepths'), w.autoDepth.fetchedOn]);
  if (w.climate) rows.push([t('basis.wind'), `${w.climate.source.split(';')[0]} · ${w.climate.startYear}–${w.climate.endYear} · ${w.climate.fetchedOn}`]);
  if (w.stationClimate) rows.push([t('basis.station'), `${w.stationClimate.source.split('; ').pop()} · ${w.stationClimate.fetchedOn}`]);
  return rows;
}
