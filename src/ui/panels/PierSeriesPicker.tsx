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
  onChange: (spec: PierSeriesSpec | null) => void;
  /** With custom: a width field here too (the pier panel has its own). */
  widthLabel?: string;
  disabled?: boolean;
}

export function PierSeriesPicker({ label, value, project, onChange, widthLabel, disabled = false }: Props) {
  const t = useT();
  const selected = value === null ? 'project' : PIER_SERIES.some((p) => p.id === value.series) ? value.series : 'custom';
  const current: PierSeriesSpec = value ?? { series: 'custom', width: project.width, moduleLengths: [...project.moduleLengths] };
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
            if (id === 'project') return onChange(null);
            if (id === 'custom') return onChange({ ...current, series: 'custom' });
            const p = PIER_SERIES.find((x) => x.id === id);
            if (p) onChange({ series: p.id, width: p.width, moduleLengths: [...p.lengths] });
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
            <NumberField label={widthLabel} value={current.width} min={0.5} max={60} step={0.1} onChange={(width) => onChange({ ...current, width })} />
          )}
          <LengthListField
            label={t('param.pierModuleLengths')}
            value={[...current.moduleLengths].sort((a, b) => a - b)}
            onChange={(v) => onChange({ ...current, moduleLengths: [...v].sort((a, b) => b - a) })}
          />
        </>
      )}
    </>
  );
}
