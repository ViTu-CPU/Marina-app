/**
 * D86: the pontoon series of one pier, or of the piers drawn next: the project's series, a preset
 * (width and module lengths) or custom module lengths.
 */
import { PIER_SERIES, type PierSeriesSpec } from '../../engine/modules';
import { useT } from '../useT';
import { LengthListField, NumberField } from './fields';

export interface ProjectSeries {
  /** Name shown in "Project series (…)". */
  name: string;
  width: number;
  moduleLengths: readonly number[];
}

interface Props {
  label: string;
  /** Null = the project's series. */
  value: PierSeriesSpec | null;
  project: ProjectSeries;
  /** The pier's present width (default the project's): kept by "Free length" and as the start of "Custom". */
  width?: number;
  /** `typing`: from the module-lengths or width field (to be merged into one undo step), not the select. */
  onChange: (spec: PierSeriesSpec | null, typing: boolean) => void;
  /** With custom: a width field here too (the pier panel has its own). */
  widthLabel?: string;
  disabled?: boolean;
}

export function PierSeriesPicker({ label, value, project, width, onChange, widthLabel, disabled = false }: Props) {
  const t = useT();
  const selected = value === null ? 'project' : PIER_SERIES.some((p) => p.id === value.series) ? value.series : 'custom';
  const current: PierSeriesSpec = value ?? { series: 'custom', width: width ?? project.width, moduleLengths: [...project.moduleLengths] };
  return (
    <>
      <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
        {label}
        <select
          className="max-w-[11rem] rounded border border-slate-300 px-1 py-0.5 text-sm"
          value={selected}
          disabled={disabled}
          onChange={(e) => {
            const id = e.target.value;
            if (id === 'project') return onChange(null, false);
            if (id === 'custom') return onChange({ ...current, series: 'custom' }, false);
            const p = PIER_SERIES.find((x) => x.id === id);
            // "Free length" only drops the modules: its 3.0 m is a placeholder for generating, not a product width.
            if (p) onChange({ series: p.id, width: p.lengths.length === 0 ? current.width : p.width, moduleLengths: [...p.lengths] }, false);
          }}
        >
          <option value="project">{t('pierSeries.project').replace('{name}', project.name)}</option>
          {PIER_SERIES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.id === 'free' ? t('pierSeries.free') : p.name}
            </option>
          ))}
          <option value="custom">{t('pierSeries.custom')}</option>
        </select>
      </label>
      {selected === 'custom' && !disabled && (
        <>
          {widthLabel && (
            <NumberField label={widthLabel} value={current.width} min={0.5} max={60} step={0.1} onChange={(w) => onChange({ ...current, width: w }, true)} />
          )}
          <LengthListField
            label={t('param.pierModuleLengths')}
            value={[...current.moduleLengths].sort((a, b) => a - b)}
            onChange={(v) => onChange({ ...current, moduleLengths: [...v].sort((a, b) => b - a) }, true)}
          />
        </>
      )}
      {selected === 'custom' && disabled && (
        <div className="flex justify-between gap-2 text-sm">
          <span className="text-slate-600">{t('param.pierModuleLengths')}</span>
          <span className="text-slate-900" data-testid="pier-series-lengths">
            {current.moduleLengths.length === 0 ? t('pierSeries.anyLength') : [...current.moduleLengths].sort((a, b) => a - b).join('; ')}
          </span>
        </div>
      )}
    </>
  );
}
