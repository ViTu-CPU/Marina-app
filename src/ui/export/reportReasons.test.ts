import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePriceListFile } from '../../catalog/priceList';
import { DEMO_PROJECTS } from '../../engine/demos';
import { generateLayouts } from '../../engine/generate';
import { rankLayouts } from '../../engine/score';
import { computeCostModel } from '../costModel';
import { designBasis, solutionReasons } from './reportReasons';
import { translate } from '../../i18n';

const parsed = parsePriceListFile(readFileSync('data/hinnasto.xlsx'), 'hinnasto.xlsx');
if (!parsed.ok) throw new Error(parsed.errors.join());
const project = DEMO_PROJECTS[0]!.create();
project.layouts = rankLayouts(generateLayouts({ site: project.site, boatClasses: project.boatClasses, params: project.params, objective: project.objective }).layouts, project.objective);
const second = project.layouts[1]!;
const model = computeCostModel(project, second, parsed.priceList)!;
const DECISIONS = readFileSync('docs/DECISIONS.md', 'utf8');
const CLAIMS = /\b(complies|compliant|compliance with|meets the (standard|requirement)|is safe|certified)\b/i;

const allText = (m: typeof model | null) => {
  const reasons = solutionReasons(project, second, m, 'en');
  const basis = designBasis(project, second, m, 'en');
  return {
    texts: [...reasons.map((r) => r.text), ...basis.flatMap((b) => b.rows.flatMap((r) => [r.item, r.value, r.reason]))],
    sources: [...reasons.flatMap((r) => r.sources), ...basis.flatMap((b) => b.rows.map((r) => r.source))],
  };
};

describe('reasons and design basis (U46)', () => {
  it('every decision id cited exists in DECISIONS.md', () => {
    for (const m of [model, null]) {
      const ids = allText(m).sources.flatMap((s) => s.match(/\b[DIU]\d+\b/g) ?? []);
      expect(ids.length).toBeGreaterThan(0);
      for (const id of ids) expect(DECISIONS, id).toContain(`| ${id} |`);
    }
  });

  it('makes no compliance claims', () => {
    for (const m of [model, null]) for (const text of allText(m).texts) expect(text).not.toMatch(CLAIMS);
  });

  it('says the alternative was chosen by the user, or its rank by the objective', () => {
    expect(solutionReasons(project, second, model, 'en')[0]!.text).toContain('ranked 2 of');
    expect(solutionReasons({ ...project, preferredLayoutId: second.id }, second, model, 'en')[0]!.text).toContain('chosen by the user');
  });

  it('without a price list: no equipment or cost basis, and the reasons say the cost is not estimated', () => {
    expect(designBasis(project, second, null, 'en').map((b) => b.topic)).not.toContain('equipment');
    expect(designBasis(project, second, null, 'en').map((b) => b.topic)).not.toContain('cost');
    expect(solutionReasons(project, second, null, 'en').map((r) => r.text).join(' ')).toContain('No price list');
  });

  it('gives lengths with one decimal', () => {
    const fairway = designBasis(project, second, model, 'en').find((b) => b.topic === 'layout')!.rows.find((r) => r.item === 'Fairway width')!;
    expect(fairway.value).toMatch(/^\d+\.\d m$/);
  });
});

describe('design basis after the review (U46)', () => {
  const rowOf = (p: typeof project, m: typeof model | null, item: string) =>
    designBasis(p, second, m, 'en').flatMap((b) => b.rows).find((r) => r.item === item);

  it('the wave load is the one the anchoring used: an entered 3 kN/m minimum prints 3.0 kN/m', () => {
    const p = { ...project, anchoring: { ...project.anchoring, anchorWaveLoad: 'minimum' as const, waveMin: 3 } };
    expect(rowOf(p, model, 'Wave load on the anchoring')?.value).toMatch(/^3\.0 kN\/m/);
  });

  it('a wave analysis below 2 kN/m is said to be the user\'s and used as given', () => {
    const p = { ...project, anchoring: { ...project.anchoring, waveMin: 1.2 } };
    const row = rowOf(p, model, 'Wave load on the anchoring')!;
    expect(row.value).toMatch(/^1\.2 kN\/m/);
    expect(row.reason).toMatch(/entered/i);
  });

  it('the friction coefficient cites the mooring specification, and pile anchoring has no friction or anchors-per-line rows', () => {
    expect(rowOf(project, model, translate('en', 'anchoring.friction'))?.source).toBe('D64, U27');
    const piles = { ...project, anchoring: { ...project.anchoring, anchorSystem: 'piles' as const } };
    expect(rowOf(piles, model, translate('en', 'anchoring.friction'))).toBeUndefined();
    expect(rowOf(piles, model, translate('en', 'anchoring.maxAnchorsPerLine'))).toBeUndefined();
  });

  it('a price-list parameter with an empty source is marked as an assumption', () => {
    const list = { ...model.priceList, parameters: model.priceList.parameters.map((x) => (x.key === 'contingency_pct' ? { ...x, source: '' } : x)) };
    expect(rowOf(project, { ...model, priceList: list }, translate('en', 'cost.contingency'))?.source).toBe(`D24; ${translate('en', 'basisValue.defaultAssumption')}`);
  });
});
