/**
 * U46: why the reported solution is what it is, in sentences and tables built from the data. Every
 * number carries its source: a decision of docs/DECISIONS.md, a SPEC section, or the source text the
 * data itself carries (price-list parameters); a value without one is marked "Assumption".
 * No sentence claims technical or safety compliance (CLAUDE.md).
 */
import { anchoringWaveLoad } from '../../engine/anchoring';
import { equipmentSpacing } from '../../engine/bom';
import { fairwayWidthFor } from '../../engine/fill';
import type { Layout, Project } from '../../engine/model';
import { rankLayouts } from '../../engine/score';
import { targetCount } from '../../engine/targets';
import { pierAxis } from '../../engine/rows';
import { bearingOf, WAVE_SECTORS, waveAssessment } from '../../engine/waves';
import { translate, type Language, type StringKey } from '../../i18n';
import { waveInput, type CostModel } from '../costModel';
import { formatCount, formatEuro, formatKn, formatLength, formatRatio } from '../format';

export interface ReasonRow {
  text: string;
  /** 'D27', 'SPEC §7', or a source text the data carries; empty for a plain fact. */
  sources: string[];
}
export interface BasisRow {
  item: string;
  value: string;
  reason: string;
  source: string;
}
export type BasisTopic = 'layout' | 'waves' | 'anchoring' | 'equipment' | 'cost';

const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? `{${k}}`);

export function solutionReasons(project: Project, layout: Layout, model: CostModel | null, language: Language): ReasonRow[] {
  const t = (key: StringKey) => translate(language, key);
  const n = (v: number) => formatCount(v, language);
  const rows: ReasonRow[] = [];
  const all = project.layouts.length;
  if (project.preferredLayoutId === layout.id) {
    rows.push({ text: fill(t('reasons.chosen'), { name: layout.name, n: n(all) }), sources: [] });
  } else {
    const rank = rankLayouts(project.layouts, project.objective).findIndex((l) => l.id === layout.id) + 1;
    const o = project.objective;
    const weights = o.id === 'balanced' ? fill(t('reasons.weights'), { capacity: String(o.weights.capacity), pontoon: String(o.weights.pontoon), fairway: String(o.weights.fairway) }) : '';
    rows.push({ text: fill(t('reasons.ranked'), { name: layout.name, k: n(rank), n: n(all), objective: t(`objective.${o.id}` as StringKey), weights }), sources: ['SPEC §7'] });
  }
  if (layout.feasibility === 'geometricFail') rows.push({ text: t('reasons.geometricFail'), sources: ['SPEC §6'] });
  const berths = layout.stats.totalBerths;
  const counts = project.params.berthTarget === 'count';
  const target = counts ? project.boatClasses.reduce((s, c) => s + targetCount(c), 0) : project.objective.id === 'minInfrastructure' ? project.objective.targetBerths : null;
  rows.push({
    text: target === null ? fill(t('reasons.berths'), { berths: n(berths) }) : fill(t('reasons.berthsTarget'), { berths: n(berths), target: n(target) }),
    sources: ['SPEC §7'],
  });
  if (model) {
    const e = model.estimate;
    const euro = (v: number) => `${formatEuro(v, language)} €`;
    rows.push({
      text: fill(t('reasons.cost'), { low: euro(e.range[0]), high: euro(e.range[1]), perBerth: euro(e.perBerth), list: model.priceList.title }),
      sources: ['D24'],
    });
  } else {
    rows.push({ text: t('reasons.noPriceList'), sources: ['D24'] });
  }
  const errors = layout.issues.filter((i) => i.severity === 'error').length;
  const warnings = layout.issues.filter((i) => i.severity === 'warning').length;
  const unpriced = model?.estimate.unpriced.length ?? 0;
  const lines = model ? model.anchoring.lines.filter((l) => l.fixing === 'seabed' && l.role !== 'buoy' && l.status !== 'OK').length : 0;
  rows.push({ text: fill(t('reasons.open'), { errors: n(errors), warnings: n(warnings), unpriced: n(unpriced), lines: n(lines) }), sources: ['U38'] });
  return rows;
}

export function designBasis(project: Project, layout: Layout, model: CostModel | null, language: Language): { topic: BasisTopic; rows: BasisRow[] }[] {
  const t = (key: StringKey) => translate(language, key);
  const m = (v: number) => `${formatLength(v, language)} m`;
  const p = project.params;
  const out: { topic: BasisTopic; rows: BasisRow[] }[] = [];

  // Layout.
  const active = project.boatClasses.filter((c) => layout.berths.some((b) => !b.removed && b.boatClassId === c.id));
  const longest = active.reduce((x, c) => Math.max(x, c.length), 0);
  const buoys = p.berthType === 'sternBuoy';
  const layoutRows: BasisRow[] = [{ item: t('param.berthType'), value: t(`berthType.${p.berthType}` as StringKey), reason: t('basisReason.berthType'), source: 'D33' }];
  if (longest > 0) {
    layoutRows.push({
      item: t('basisItem.fairway'),
      value: m(fairwayWidthFor(longest, p, p.berthType)),
      reason: fill(t('basisReason.fairway'), { factor: String(buoys ? p.buoyFairwayFactor : p.fairwayFactor), longest: m(longest), min: m(buoys ? p.buoyFairwayMin : p.fairwayMin) }),
      source: `D27; ${t('param.assumption')}`,
    });
  }
  const own = layout.piers.filter((x) => x.series !== undefined).length;
  layoutRows.push({
    item: t('basisItem.pierModules'),
    value: p.pierModuleLengths.length > 0 ? `${p.pierModuleLengths.map((x) => formatLength(x, language)).join(' / ')} m` : t('pierSeries.anyLength'),
    reason: fill(t('basisReason.pierModules'), { own: formatCount(own, language) }),
    source: 'D86',
  });
  out.push({ topic: 'layout', rows: layoutRows });

  // Waves.
  const assessment = waveAssessment(project.waves, project.anchoring.depth, layout.piers.map((x) => ({ id: x.id, bearing: bearingOf(pierAxis(x).along) })));
  if (!assessment || assessment.sectors.length === 0) {
    out.push({ topic: 'waves', rows: [{ item: t('basisItem.waveScreening'), value: t('basisValue.notScreened'), reason: t('basisReason.notScreened'), source: 'D40' }] });
  } else {
    const hm0 = (event: 'oneYear' | 'fiftyYear') => {
      const hs = assessment.sectors.flatMap((s) => s.events.filter((e) => e.event === event).map((e) => e.waves.hm0));
      return hs.length > 0 ? `${formatRatio(Math.max(...hs), language)} m` : '–';
    };
    out.push({
      topic: 'waves',
      rows: [
        { item: t('basisItem.hm0OneYear'), value: hm0('oneYear'), reason: t('basisReason.hm0'), source: 'D40, D41' },
        { item: t('basisItem.hm0FiftyYear'), value: hm0('fiftyYear'), reason: t('basisReason.hm0'), source: 'D40, D41' },
        {
          item: t('basisItem.exceeding'),
          value: assessment.bad.length > 0 ? assessment.bad.map((k) => WAVE_SECTORS[k]!).join(', ') : t('basisValue.none'),
          reason: t('basisReason.exceeding'),
          source: 'D45',
        },
      ],
    });
  }

  // Anchoring.
  const a = project.anchoring;
  const w = waveInput(project, layout);
  // The wave load the anchoring used (D76, D84), not a value derived again here.
  const wave = anchoringWaveLoad(a, w);
  const piles = a.anchorSystem === 'piles';
  out.push({
    topic: 'anchoring',
    rows: [
      { item: t('anchoring.anchorSystem'), value: t(`anchorSystem.${a.anchorSystem}` as StringKey), reason: t('basisReason.anchorSystem'), source: 'D75' },
      // Concrete anchors only: piles have no anchors per line and no friction (D75).
      ...(piles ? [] : [{ item: t('anchoring.maxAnchorsPerLine'), value: formatCount(a.maxAnchorsPerLine, language), reason: t('basisReason.anchorsPerLine'), source: 'D75' }]),
      {
        item: t('basisItem.waveLoad'),
        value:
          wave.basis === 'screening' || wave.basis === 'scaled'
            ? fill(t('basisValue.waveLoadHs'), { kn: formatKn(wave.kNm, language), hs: formatRatio(w.hs50!, language) })
            : fill(t('basisValue.waveLoad'), { kn: formatKn(wave.kNm, language) }),
        reason: t(`basisReason.waveLoad.${wave.basis}` as StringKey),
        source: 'D84, D76',
      },
      ...(piles || a.seabed === 'softClayMud' ? [] : [{ item: t('anchoring.friction'), value: String(a.friction[a.seabed]), reason: t('basisReason.friction'), source: 'D64, U27' }]),
      { item: t('anchoring.capacityFactor'), value: String(a.capacityFactor), reason: t('basisReason.capacityFactor'), source: a.capacityFactorSource ? `D64; ${a.capacityFactorSource}` : 'D64' },
      { item: t('basisItem.chainStations'), value: t('basisValue.everyJoint'), reason: t('basisReason.chainStations'), source: 'D46' },
    ],
  });

  if (model) {
    const list = model.priceList;
    // An empty source cell is no source: the value is then marked as an assumption (HANDOFF).
    const sourceOf = (key: string) => list.parameters.find((x) => x.key === key)?.source.trim() || t('basisValue.defaultAssumption');
    const s = equipmentSpacing(list);
    out.push({
      topic: 'equipment',
      rows: [
        { item: t('legend.ladder'), value: fill(t('basisValue.every'), { m: m(s.ladderSpacing) }), reason: t('basisReason.ladder'), source: `D65; ${sourceOf('ladder_spacing_m')}` },
        { item: t('legend.safetyPost'), value: fill(t('basisValue.every'), { m: m(s.safetyPostSpacing) }), reason: t('basisReason.safetyPost'), source: `D65; ${sourceOf('safety_post_spacing_m')}` },
        { item: t('legend.pedestal'), value: fill(t('basisValue.berthsPer'), { n: formatCount(s.berthsPerPedestal, language) }), reason: t('basisReason.pedestal'), source: `D65; ${sourceOf('berths_per_power_pedestal')}` },
      ],
    });
    const pct = (key: string, fallback: number) => `${list.parameters.find((x) => x.key === key)?.value ?? fallback} %`;
    out.push({
      topic: 'cost',
      rows: [
        { item: t('cost.overhead'), value: pct('site_overhead_pct', 10), reason: t('basisReason.overhead'), source: `D24; ${sourceOf('site_overhead_pct')}` },
        { item: t('cost.contingency'), value: pct('contingency_pct', 15), reason: t('basisReason.contingency'), source: `D24; ${sourceOf('contingency_pct')}` },
        { item: t('cost.range'), value: `${pct('range_low_pct', -30)} … +${pct('range_high_pct', 50)}`, reason: t('basisReason.range'), source: `D24; ${sourceOf('range_low_pct')}` },
        { item: t('cost.vat'), value: `${model.vatPct} %`, reason: t('basisReason.vat'), source: sourceOf('vat_pct') },
      ],
    });
  }
  return out;
}
