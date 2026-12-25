/** Right sidebar (SPEC §8): alternatives, selection, comparison table, issues. */
import { useState } from 'react';
import { boundingBox } from '../../engine/geometry';
import type { BerthType, Feasibility, Issue, Layout, MainPier, PierSide } from '../../engine/model';
import { IssueList } from './IssueList';
import { BERTH_TYPE_OPTIONS } from '../berthTypes';
import { pierAxis } from '../../engine/rows';
import { pierPolygon } from '../../engine/site';
import { appStore, useAppStore, type ResultsTab } from '../../state/store';
import type { StringKey } from '../../i18n';
import { comparisonRows } from '../compare';
import { formatCount, formatLength, modulesText } from '../format';
import { PIER_SERIES, pierModuleLengthsOf, pierModules } from '../../engine/modules';
import { PierSeriesPicker, type ProjectSeries } from './PierSeriesPicker';
import { isManual } from '../../engine/manual';
import { useT } from '../useT';
import { as3962NotesFor, dbw2005NotesFor } from '../as3962Notes';
import { DRAUGHT_COLUMNS, type DraughtColumn } from '../../engine/as3962';
import { useCostModel } from '../costModel';
import { AnchoringAndCost } from './CostPanels';
import { Button, NumberField, Section } from './fields';

const state = () => appStore.getState();

const BADGE: Record<Feasibility, string> = {
  geometricFail: 'bg-red-100 text-red-800',
  geometricOK: 'bg-amber-100 text-amber-900',
  operationalOK: 'bg-emerald-100 text-emerald-800',
};

function FeasibilityBadge({ feasibility }: { feasibility: Feasibility }) {
  const t = useT();
  return (
    <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${BADGE[feasibility]}`} title={`${t(`feasibility.explain.${feasibility}`)} ${t('feasibility.note')}`}>
      {t(`feasibility.${feasibility}`)}
    </span>
  );
}

function Alternatives() {
  const t = useT();
  const layouts = useAppStore((s) => s.project.layouts);
  const preferred = useAppStore((s) => s.project.preferredLayoutId);
  const selectedId = useAppStore((s) => s.selectedLayoutId);
  const diagnostics = useAppStore((s) => s.diagnostics);
  const language = useAppStore((s) => s.language);
  return (
    <Section title={t('results.alternatives')}>
      {diagnostics.length > 0 && (
        <ul role="alert" className="space-y-1 rounded border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900">
          {diagnostics.map((d) => (
            <li key={d.code}>{d.message}</li>
          ))}
        </ul>
      )}
      {layouts.length === 0 && diagnostics.length === 0 && <p className="text-sm text-slate-500">{t('results.none')}</p>}
      <div className="flex items-center gap-2">
        <Button
          onClick={() => {
            if (!state().newManualLayout()) state().setNotice(t('manual.needWater'));
          }}
        >
          {t('manual.new')}
        </Button>
        <span className="text-xs text-slate-500">{t('manual.newHint')}</span>
      </div>
      {layouts.length > 0 && (
        <p className="text-xs text-slate-500" data-testid="feasibility-legend">
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-red-400" aria-hidden="true" />
          {t('feasibility.geometricFail')} · <span className="mx-1 inline-block h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
          {t('feasibility.geometricOK')} · <span className="mx-1 inline-block h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
          {t('feasibility.operationalOK')}. {t('feasibility.note')}
        </p>
      )}
      <ul className="space-y-1" aria-label={t('results.alternatives')}>
        {layouts.map((l) => (
          <li key={l.id}>
            <div
              role="button"
              tabIndex={0}
              aria-pressed={l.id === selectedId}
              data-testid="alternative"
              onClick={() => state().selectLayout(l.id)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && state().selectLayout(l.id)}
              className={`cursor-pointer rounded border p-2 text-sm ${l.id === selectedId ? 'border-sky-600 bg-sky-50' : 'border-slate-200 hover:bg-slate-50'}`}
            >
              <div className="flex items-start justify-between gap-1">
                <span className="font-medium text-slate-900">
                  {l.id === preferred && <span title={t('results.preferred')}>★ </span>}
                  {l.name}
                </span>
                <button
                  type="button"
                  className="shrink-0 rounded px-1 text-xs text-slate-600 hover:bg-slate-200"
                  onClick={(e) => {
                    e.stopPropagation();
                    state().setPreferredLayout(l.id === preferred ? null : l.id);
                  }}
                >
                  {l.id === preferred ? t('results.unmarkPreferred') : t('results.markPreferred')}
                </button>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-700">
                <span>
                  <strong>{formatCount(l.stats.totalBerths, language)}</strong> {t('results.berths')}
                </span>
                <span>
                  {formatLength(l.stats.pontoonLength, language)} m {t('results.pontoon')}
                </span>
                <FeasibilityBadge feasibility={l.feasibility} />
                {l.stats.targetShortfall > 0 && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900" data-testid="short-of-target">
                    {formatCount(l.stats.targetShortfall, language)} {t('results.shortOfTarget')}
                  </span>
                )}
                {l.unreachableRemoved > 0 && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900" data-testid="left-out">
                    {formatCount(l.unreachableRemoved, language)} {t('results.leftOut')}
                  </span>
                )}
                {l.modified && !isManual(l) && <span className="rounded bg-violet-100 px-1.5 py-0.5 text-xs font-medium text-violet-800">{t('results.manuallyEdited')}</span>}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** D22: refill one side of the selected pier with one class or the mix. */
function FillSides({ layout, pier }: { layout: Layout; pier: MainPier }) {
  const t = useT();
  const classes = useAppStore((s) => s.project.boatClasses);
  const shoreOffset = useAppStore((s) => s.project.params.shoreOffset);
  const projectType = useAppStore((s) => s.project.params.berthType);
  const [classId, setClassId] = useState<string>('');
  const [emptyLength, setEmptyLength] = useState<number>(shoreOffset);
  const [berthType, setBerthType] = useState<BerthType>(projectType);
  const fill = (side: PierSide) =>
    state().fillPierSide(layout.id, pier.id, side, { classId: classId === '' ? null : classId, emptyLength, berthType });
  return (
    <div className="space-y-1 rounded border border-slate-200 p-1.5">
      <div className="text-xs font-medium text-slate-500">{t('selection.fillTitle')}</div>
      <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
        {t('selection.fillClass')}
        <select
          className="rounded border border-slate-300 px-1 py-0.5 text-sm"
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
        >
          <option value="">{t('selection.fillMixed')}</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
        {t('fill.berthType')}
        <select className="max-w-[11rem] rounded border border-slate-300 px-1 py-0.5 text-sm" value={berthType} onChange={(e) => setBerthType(e.target.value as BerthType)}>
          {BERTH_TYPE_OPTIONS.map((b) => (
            <option key={b} value={b}>
              {t(`berthType.${b}`)}
            </option>
          ))}
        </select>
      </label>
      <NumberField label={t('selection.emptyLength')} value={emptyLength} min={0} max={1000} onChange={setEmptyLength} />
      <div className="flex gap-1">
        <Button onClick={() => fill('left')}>{t('selection.fillLeft')}</Button>
        <Button onClick={() => fill('right')}>{t('selection.fillRight')}</Button>
      </div>
      <p className="text-xs text-slate-500">{t('selection.fillNote')}</p>
    </div>
  );
}

function SelectionPanel({ layout }: { layout: Layout }) {
  const t = useT();
  const selection = useAppStore((s) => s.selection);
  const classes = useAppStore((s) => s.project.boatClasses);
  const language = useAppStore((s) => s.language);
  const tool = useAppStore((s) => s.tool);
  const row = (label: string, value: string) => (
    <div className="flex justify-between text-sm">
      <span className="text-slate-600">{label}</span>
      <span className="text-slate-900">{value}</span>
    </div>
  );

  let body = <p className="text-sm text-slate-500">{t('selection.none')}</p>;
  const projectLengths = useAppStore((s) => s.project.params.pierModuleLengths);
  const projectWidth = useAppStore((s) => s.project.params.mainPierWidth);
  const projectSeriesId = useAppStore((s) => s.project.params.pierSeries);
  const newPierSeries = useAppStore((s) => s.newPierSeries);
  const projectSeries: ProjectSeries = {
    name: projectSeriesId === 'free' ? t('pierSeries.free') : (PIER_SERIES.find((x) => x.id === projectSeriesId)?.name ?? t('pierSeries.custom')),
    width: projectWidth,
    moduleLengths: projectLengths,
  };
  const pier = selection?.kind === 'pier' ? layout.piers.find((p) => p.id === selection.id) : undefined;
  const berth = selection?.kind === 'berth' ? layout.berths.find((b) => b.id === selection.id) : undefined;
  if (pier) {
    const berths = layout.berths.filter((b) => b.pierId === pier.id && !b.removed).length;
    body = (
      <div className="space-y-1">
        {row(t('selection.pier'), pier.locked ? `${pier.id} (${t('selection.locked')})` : pier.id)}
        {pier.locked ? (
          row(t('selection.length'), `${formatLength(pierAxis(pier).length, language)} m`)
        ) : (
          <NumberField
            key={`${pier.id}-length`}
            label={t('selection.lengthEdit')}
            value={Math.round(pierAxis(pier).length * 10) / 10}
            min={1}
            max={1000}
            onChange={(length) => state().setPierLength(layout.id, pier.id, length, { coalesce: `pier-length:${pier.id}` })}
          />
        )}
        {/* D86: the pier's own pontoon series. */}
        <PierSeriesPicker
          label={t('selection.series')}
          value={pier.series === undefined ? null : { series: pier.series, width: pier.width, moduleLengths: pier.moduleLengths ?? [] }}
          project={projectSeries}
          width={pier.width}
          disabled={pier.locked}
          onChange={(spec, typing) => state().setPierSeries(layout.id, pier.id, spec, typing ? { coalesce: `pier-series:${pier.id}` } : {})}
        />
        {pierModuleLengthsOf(pier, projectLengths).length > 0 &&
          (() => {
            const moduleLengths = pierModuleLengthsOf(pier, projectLengths);
            // D73: the modules of the pier series it is built from.
            const modules = pierModules(pierAxis(pier).length, moduleLengths);
            const total = modules.reduce((a, b) => a + b, 0);
            const exact = Math.abs(total - pierAxis(pier).length) <= 0.05;
            return row(t('selection.modules'), modules.length === 0 ? '–' : `${modulesText(modules, language)}${exact ? '' : ` (${t('selection.notModular')})`}`);
          })()}
        {pier.locked ? (
          row(t('selection.width'), `${formatLength(pier.width, language)} m`)
        ) : (
          <NumberField
            key={`${pier.id}-width`}
            label={`${t('selection.width')} (m)`}
            value={pier.width}
            min={0.5}
            max={60}
            step={0.1}
            onChange={(width) => state().setPierWidth(layout.id, pier.id, width, { coalesce: `pier-width:${pier.id}` })}
          />
        )}
        <NumberField
          key={`${pier.id}-super`}
          label={t('selection.superstructure')}
          value={pier.superstructureHeight ?? 0}
          min={0}
          max={30}
          step={0.5}
          onChange={(h) => state().setPierSuperstructure(layout.id, pier.id, h, { coalesce: `pier-super:${pier.id}` })}
        />
        {row(t('selection.berthCount'), formatCount(berths, language))}
        <div className="flex flex-wrap gap-1">
          <Button onClick={() => state().setPierLocked(layout.id, pier.id, !pier.locked)}>{pier.locked ? t('selection.unlock') : t('selection.lock')}</Button>
          <Button variant="danger" disabled={pier.locked} onClick={() => state().deletePier(layout.id, pier.id)}>
            {t('selection.deletePier')}
          </Button>
        </div>
        <FillSides key={pier.id} layout={layout} pier={pier} />
      </div>
    );
  } else if (berth) {
    const boat = classes.find((c) => c.id === berth.boatClassId);
    body = (
      <div className="space-y-1">
        {row(t('selection.berth'), berth.removed ? `${berth.id} (${t('selection.removed')})` : berth.id)}
        {row(t('selection.pier'), `${berth.pierId}, ${t(`side.${berth.side}`)}`)}
        <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
          {t('selection.class')}
          <select
            className="rounded border border-slate-300 px-1 py-0.5 text-sm"
            value={berth.boatClassId}
            onChange={(e) => state().setBerthClass(layout.id, berth.id, e.target.value)}
          >
            {!boat && <option value={berth.boatClassId}>{berth.boatClassId}</option>}
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {`${c.name} (${formatLength(c.length, language)} × ${formatLength(c.beam, language)} m)`}
              </option>
            ))}
          </select>
        </label>
        <Button variant={berth.removed ? 'default' : 'danger'} onClick={() => state().setBerthRemoved(layout.id, berth.id, !berth.removed)}>
          {berth.removed ? t('selection.restore') : t('selection.remove')}
        </Button>
        {berth.issues.length > 0 && (
          <ul className="list-disc pl-4 text-xs text-red-800">
            {berth.issues.map((i, k) => (
              <li key={k}>{i.message}</li>
            ))}
          </ul>
        )}
      </div>
    );
  }
  return (
    <Section title={t('selection.title')}>
      {body}
      <div className="flex items-center gap-2 border-t border-slate-100 pt-1">
        <Button active={tool === 'pier'} onClick={() => state().setTool(tool === 'pier' ? 'select' : 'pier')}>
          {t('tool.pier')}
        </Button>
        {tool === 'pier' && <span className="text-xs text-slate-600">{t('hint.pier')}</span>}
      </div>
      {tool === 'pier' && (
        <PierSeriesPicker
          label={t('selection.newPierSeries')}
          value={newPierSeries}
          project={projectSeries}
          widthLabel={t('selection.newPierWidth')}
          onChange={(spec) => state().setNewPierSeries(spec)}
        />
      )}
      {layout.piers.length > 0 && (
        <div className="flex items-center gap-2">
          <Button
            onClick={() => {
              const n = state().optimizeBerths(layout.id);
              state().setNotice(t(n > 1 ? 'optimize.done' : n === 1 ? 'optimize.doneOne' : 'optimize.none').replace('{n}', formatCount(n, language)));
            }}
          >
            {t('optimize.button')}
          </Button>
          <span className="text-xs text-slate-600">{t('optimize.hint')}</span>
        </div>
      )}
    </Section>
  );
}

function Comparison() {
  const t = useT();
  const layouts = useAppStore((s) => s.project.layouts);
  const classes = useAppStore((s) => s.project.boatClasses);
  const selectedId = useAppStore((s) => s.selectedLayoutId);
  const language = useAppStore((s) => s.language);
  const berthTarget = useAppStore((s) => s.project.params.berthTarget);
  if (layouts.length === 0) return null;
  const rows = comparisonRows(layouts, classes, language, berthTarget);
  return (
    <Section title={t('results.comparison')}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs" data-testid="comparison">
          <thead>
            <tr>
              <th />
              {layouts.map((l) => (
                <th key={l.id} scope="col" className={`px-1 text-right font-semibold ${l.id === selectedId ? 'text-sky-800' : 'text-slate-700'}`} title={l.name}>
                  {l.strategy}
                  {l.modified ? '*' : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="border-t border-slate-100">
                <th scope="row" className={`py-0.5 pr-1 text-left font-normal text-slate-600 ${'text' in row.label ? 'pl-3' : ''}`}>
                  {'key' in row.label ? t(row.label.key) : row.label.text}
                  {row.unit && <span className="text-slate-400"> ({row.unit})</span>}
                </th>
                {row.values.map((value, k) => (
                  <td
                    key={k}
                    data-best={row.best.includes(k) || undefined}
                    className={`px-1 text-right tabular-nums ${row.best.includes(k) ? 'bg-emerald-100 font-semibold text-emerald-900' : 'text-slate-800'}`}
                  >
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function elementBox(layout: Layout, elementId: string) {
  const pier = layout.piers.find((p) => p.id === elementId);
  if (pier) return { box: boundingBox(pierPolygon(pier.start, pier.end, pier.width)), selection: { kind: 'pier' as const, id: pier.id } };
  const berth = layout.berths.find((b) => b.id === elementId);
  if (berth) return { box: boundingBox(berth.slot), selection: { kind: 'berth' as const, id: berth.id } };
  const finger = layout.fingers.find((f) => f.id === elementId);
  if (finger) return { box: boundingBox(finger.shape), selection: null };
  return null;
}

function Issues({ layout }: { layout: Layout }) {
  const t = useT();
  const show = (issue: Issue) => {
    if (!issue.elementId) return;
    const target = elementBox(layout, issue.elementId);
    if (!target) return;
    state().setTool('select');
    state().select(target.selection);
    state().zoomToBox(target.box);
  };
  return (
    <Section title={`${t('results.issues')} (${layout.issues.length})`}>
      {layout.issues.length === 0 ? (
        <p className="text-sm text-slate-500">{t('results.noIssues')}</p>
      ) : (
        <IssueList issues={layout.issues} onShow={show} testId="issues" />
      )}
    </Section>
  );
}

/** D52, D80: advisory checks against AS 3962:2020 (they do not change the status). */
function As3962Panel({ layout }: { layout: Layout }) {
  const t = useT();
  const project = useAppStore((s) => s.project);
  const model = useCostModel();
  const notes = as3962NotesFor(project, layout, model?.choices.pontoonFreeboard ?? null);
  return (
    <Section title={`${t('as3962.title')} (${notes.filter((n) => n.severity === 'warning').length})`} defaultOpen={false}>
      {notes.length === 0 ? (
        <p className="text-sm text-slate-500">{t('as3962.none')}</p>
      ) : (
        <ul className="space-y-1 text-sm" data-testid="as3962">
          {notes.map((n, i) => (
            <li key={i} className={n.severity === 'warning' ? 'text-amber-900' : 'text-slate-600'}>
              <span className="mr-1 rounded bg-slate-100 px-1 text-xs text-slate-600">{n.clause}</span>
              {n.message}
            </li>
          ))}
        </ul>
      )}
      {/* D77: the yacht column of AS 3962:2020 Table 3.1 for the depth checks (owner, K1: 95th percentile). */}
      <label className="flex items-center justify-between gap-2 text-sm text-slate-700" title={t('as3962.draughtColumnHint')}>
        {t('as3962.draughtColumn')}
        <select
          className="rounded border border-slate-300 px-1 py-0.5 text-sm"
          data-testid="draught-column"
          value={project.anchoring.draughtColumn}
          onChange={(e) => state().setAnchoring({ draughtColumn: e.target.value as DraughtColumn })}
        >
          {DRAUGHT_COLUMNS.map((x) => (
            <option key={x} value={x}>
              {t(`draughtColumn.${x}`)}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-slate-500">{t('as3962.note')}</p>
    </Section>
  );
}

/** I132: advisory checks against California DBW 2005 (they do not change the status). */
function Dbw2005Panel({ layout }: { layout: Layout }) {
  const t = useT();
  const project = useAppStore((s) => s.project);
  const notes = dbw2005NotesFor(project, layout);
  return (
    <Section title={`${t('dbw2005.title')} (${notes.filter((n) => n.severity === 'warning').length})`} defaultOpen={false}>
      {notes.length === 0 ? (
        <p className="text-sm text-slate-500">{t('dbw2005.none')}</p>
      ) : (
        <ul className="space-y-1 text-sm" data-testid="dbw2005">
          {notes.map((n, i) => (
            <li key={i} className={n.severity === 'warning' ? 'text-amber-900' : 'text-slate-600'}>
              <span className="mr-1 rounded bg-slate-100 px-1 text-xs text-slate-600">{n.clause}</span>
              {n.message}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-500">{t('dbw2005.note')}</p>
    </Section>
  );
}

const TABS: { id: ResultsTab; label: StringKey }[] = [
  { id: 'alternatives', label: 'tabs.alternatives' },
  { id: 'compare', label: 'tabs.compare' },
  { id: 'cost', label: 'tabs.cost' },
];

/** UI_REVIEW 8: the results in three tabs instead of one long column. */
export function RightSidebar() {
  const t = useT();
  const layout = useAppStore((s) => s.project.layouts.find((l) => l.id === s.selectedLayoutId) ?? null);
  const tab = useAppStore((s) => s.resultsTab);
  return (
    <aside className="order-3 flex w-full shrink-0 flex-col border-t border-slate-200 bg-white md:order-none md:w-96 md:border-t-0 md:border-l" aria-label="Results">
      <div role="tablist" aria-label={t('tabs.label')} className="flex shrink-0 border-b border-slate-200 bg-slate-50 text-sm">
        {TABS.map((x) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            id={`results-tab-${x.id}`}
            aria-selected={tab === x.id}
            aria-controls="results-tabpanel"
            onClick={() => state().setResultsTab(x.id)}
            className={`flex-auto whitespace-nowrap border-b-2 px-2 py-1.5 ${tab === x.id ? 'border-sky-600 bg-white font-medium text-sky-900' : 'border-transparent text-slate-600 hover:bg-white hover:text-slate-900'}`}
          >
            {t(x.label)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="results-tabpanel" aria-labelledby={`results-tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'alternatives' && (
          <>
            <Alternatives />
            {layout && <SelectionPanel layout={layout} />}
            {layout && <Issues layout={layout} />}
            {layout && <As3962Panel layout={layout} />}
            {layout && <Dbw2005Panel layout={layout} />}
          </>
        )}
        {tab === 'compare' && <Comparison />}
        {tab === 'cost' && (layout ? <AnchoringAndCost layout={layout} /> : <p className="p-3 text-sm text-slate-500">{t('tabs.noLayout')}</p>)}
      </div>
    </aside>
  );
}
