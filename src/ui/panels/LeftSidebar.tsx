/** Left sidebar (SPEC §8): project, site tools, boat classes, parameters, objective, layers. */
import { useRef, useState } from 'react';
import { estimateBoatWeight } from '../../engine/anchoring';
import { monohullBeam } from '../../engine/as3962';
import { BREAKWATERS } from '../../engine/breakwater';
import { distance } from '../../engine/geometry';
import type { BerthTarget, BerthType, BoatClass, ObjectiveId, ObstacleKind, Params, ZoneKind } from '../../engine/model';
import { PIER_SERIES } from '../../engine/modules';
import { shorelinesOf } from '../../engine/site';
import { targetCount } from '../../engine/targets';
import type { StringKey } from '../../i18n';
import { originPlacing, parseLatLon } from '../../state/geo';
import { MAP_PROVIDERS, type MapProvider } from '../../state/helsinki';
import { PlanPickControls } from './PlanPickControls';
import { appStore, LAYER_IDS, needsRegeneration, useAppStore, type ToolId } from '../../state/store';
import { LayerPresets } from './LayerPresets';
import { loadImage, readFileAsDataUrl } from '../export/download';
import { formatCount, formatLength, formatPercent } from '../format';
import { calibrateBackground, placeBackground } from '../tools/background';
import { deleteSiteObject, hasEntrance } from '../tools/sitePaths';
import { useT } from '../useT';
import { AnchoringSection } from './CostPanels';
import { BERTH_TYPE_OPTIONS } from '../berthTypes';
import { Button, LengthListField, NumberField, OptionalNumberField, ProductListField, Section } from './fields';

const state = () => appStore.getState();

const TOOLS: { id: ToolId; hint: StringKey }[] = [
  { id: 'select', hint: 'hint.select' },
  { id: 'edit', hint: 'hint.edit' },
  { id: 'water', hint: 'hint.polygon' },
  { id: 'shoreline', hint: 'hint.shoreline' },
  { id: 'entrance', hint: 'hint.entrance' },
  { id: 'access', hint: 'hint.access' },
  { id: 'breakwater', hint: 'hint.breakwater' },
  { id: 'obstacle', hint: 'hint.polygon' },
  { id: 'zone', hint: 'hint.polygon' },
  { id: 'measure', hint: 'hint.measure' },
];

/**
 * UI_REVIEW 7: the steps the generator needs, in order, ticked when done. A step's button
 * starts its drawing tool (or generates); the first open step is marked as the next one.
 */
function SiteChecklist() {
  const t = useT();
  const site = useAppStore((s) => s.project.site);
  const tool = useAppStore((s) => s.tool);
  const generated = useAppStore((s) => s.project.layouts.length > 0 && !needsRegeneration(s.project));
  const steps: { id: string; label: StringKey; done: boolean; run: () => void; active: boolean }[] = [
    { id: 'water', label: 'checklist.water', done: site.water.length >= 3, run: () => state().setTool('water'), active: tool === 'water' },
    { id: 'shoreline', label: 'checklist.shoreline', done: shorelinesOf(site).length > 0, run: () => state().setTool('shoreline'), active: tool === 'shoreline' },
    { id: 'entrance', label: 'checklist.entrance', done: hasEntrance(site), run: () => state().setTool('entrance'), active: tool === 'entrance' },
    { id: 'generate', label: 'checklist.generate', done: generated, run: () => state().generate(), active: false },
  ];
  const next = steps.findIndex((x) => !x.done);
  return (
    <div className="rounded border border-slate-200 bg-slate-50 p-2" data-testid="site-checklist">
      <div className="mb-1 text-xs font-medium text-slate-600">{next === -1 ? t('checklist.done') : t('checklist.title')}</div>
      <ol className="space-y-0.5">
        {steps.map((x, i) => (
          <li key={x.id}>
            <button
              type="button"
              data-step={x.id}
              data-done={x.done || undefined}
              aria-current={i === next ? 'step' : undefined}
              onClick={x.run}
              className={`flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-sm ${i === next ? 'bg-sky-100 font-medium text-sky-900' : x.done ? 'text-slate-500' : 'text-slate-700'} ${x.active ? 'ring-1 ring-sky-500' : ''} hover:bg-sky-50`}
            >
              <span
                aria-hidden="true"
                className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ${x.done ? 'bg-emerald-600 text-white' : i === next ? 'bg-sky-700 text-white' : 'bg-slate-300 text-slate-700'}`}
              >
                {x.done ? '✓' : i + 1}
              </span>
              <span>{t(x.label)}</span>
              {x.done && <span className="sr-only">({t('checklist.isDone')})</span>}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

const OBSTACLE_KINDS: ObstacleKind[] = ['rock', 'pier', 'island', 'structure', 'other'];
const ZONE_KINDS: ZoneKind[] = ['noNavigation', 'noStructures', 'protected'];
const OBJECTIVES: ObjectiveId[] = ['maxCapacity', 'spaceEfficiency', 'minInfrastructure', 'balanced'];
const CLASS_COLORS = ['#38bdf8', '#34d399', '#fbbf24', '#f87171', '#a78bfa', '#fb923c', '#2dd4bf', '#f472b6'];

function ProjectSection() {
  const t = useT();
  const name = useAppStore((s) => s.project.name);
  const author = useAppStore((s) => s.project.author ?? '');
  return (
    <Section title={t('section.project')}>
      <label className="block text-sm text-slate-700">
        {t('project.name')}
        <input
          className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-0.5 text-sm"
          value={name}
          onChange={(e) => state().setProjectName(e.target.value)}
          onBlur={() => state().endCoalescing()}
        />
      </label>
      <label className="block text-sm text-slate-700">
        {t('project.author')}
        <input
          className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-0.5 text-sm"
          value={author}
          placeholder={t('project.authorHint')}
          onChange={(e) => state().setProjectAuthor(e.target.value)}
          onBlur={() => state().endCoalescing()}
        />
      </label>
    </Section>
  );
}

function SiteSection() {
  const t = useT();
  const tool = useAppStore((s) => s.tool);
  const site = useAppStore((s) => s.project.site);
  const obstacleKind = useAppStore((s) => s.obstacleKind);
  const zoneKind = useAppStore((s) => s.zoneKind);
  const draft = useAppStore((s) => s.draft);
  const language = useAppStore((s) => s.language);
  const hint = TOOLS.find((x) => x.id === tool)?.hint ?? (tool === 'calibrate' ? 'hint.calibrate' : null);

  /** `width` and `gangways` are set for access pontoons (D21, D32), `product` for breakwaters (D58), edited here. */
  const objects: { key: string; label: string; width?: number; gangways?: number[]; product?: string }[] = [];
  if (site.water.length > 0) objects.push({ key: 'water', label: t('site.water') });
  // D69: every piece of shoreline is an object of its own, numbered when there are several.
  const extraShores = site.shorelines ?? [];
  if (site.shoreline.length > 0) objects.push({ key: 'shoreline', label: extraShores.length > 0 ? `${t('site.shoreline')} 1` : t('site.shoreline') });
  extraShores.forEach((line, i) => {
    if (line.length > 0) objects.push({ key: `shoreline:${i + 1}`, label: `${t('site.shoreline')} ${i + 2}` });
  });
  if (hasEntrance(site)) objects.push({ key: 'entrance', label: t('site.entrance') });
  for (const p of site.accessPontoons ?? []) {
    objects.push({
      key: `access:${p.id}`,
      label: `${t('site.accessPontoon')} (${p.id}), ${formatLength(distance(p.start, p.end), language)} m`,
      width: p.width,
      gangways: p.gangways ?? [],
    });
  }
  for (const b of site.breakwaters ?? []) {
    objects.push({
      key: `breakwater:${b.id}`,
      label: `${t('site.breakwater')} (${b.id}), ${formatLength(distance(b.start, b.end), language)} m`,
      product: b.product,
    });
  }
  for (const o of site.obstacles) objects.push({ key: `obstacle:${o.id}`, label: `${t(`kind.${o.kind}`)} (${o.id})` });
  for (const z of site.zones) objects.push({ key: `zone:${z.id}`, label: `${t(`zone.${z.kind}`)} (${z.id})` });

  return (
    <Section title={t('section.site')}>
      <SiteChecklist />
      <div className="grid grid-cols-2 gap-1">
        {TOOLS.map(({ id }) => (
          <Button key={id} active={tool === id} onClick={() => state().setTool(id)}>
            {t(`tool.${id}`)}
          </Button>
        ))}
      </div>
      {hint && <p className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-600">{t(hint)}</p>}
      {tool === 'measure' && draft.length === 2 && (
        <p className="text-sm font-medium text-violet-700">
          {t('measure.distance')}: {formatLength(distance(draft[0]!, draft[1]!), language)} m
        </p>
      )}
      {tool === 'obstacle' && (
        <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
          {t('site.obstacleKind')}
          <select className="rounded border border-slate-300 px-1 py-0.5 text-sm" value={obstacleKind} onChange={(e) => state().setObstacleKind(e.target.value as ObstacleKind)}>
            {OBSTACLE_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`kind.${k}`)}
              </option>
            ))}
          </select>
        </label>
      )}
      {tool === 'zone' && (
        <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
          {t('site.zoneKind')}
          <select className="rounded border border-slate-300 px-1 py-0.5 text-sm" value={zoneKind} onChange={(e) => state().setZoneKind(e.target.value as ZoneKind)}>
            {ZONE_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`zone.${k}`)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div>
        <div className="text-xs font-medium text-slate-500">{t('site.objects')}</div>
        {objects.length === 0 ? (
          <p className="text-xs text-slate-500">{t('site.empty')}</p>
        ) : (
          <ul className="text-sm">
            {objects.map((o) => (
              <li key={o.key} className="flex items-center justify-between gap-1 py-0.5">
                <span className="truncate">{o.label}</span>
                {o.width !== undefined && (
                  <span className="w-14 shrink-0">
                    <NumberField
                      bare
                      label={`${t('site.accessWidth')}: ${o.label}`}
                      value={o.width}
                      min={0.5}
                      max={20}
                      onChange={(width) =>
                        state().updateSite(
                          (s) => ({
                            ...s,
                            accessPontoons: (s.accessPontoons ?? []).map((p) => (`access:${p.id}` === o.key ? { ...p, width } : p)),
                          }),
                          { coalesce: `${o.key}:width` },
                        )
                      }
                    />
                  </span>
                )}
                <button
                  type="button"
                  className="rounded px-1 text-xs text-red-700 hover:bg-red-50"
                  aria-label={`${t('site.delete')}: ${o.label}`}
                  onClick={() => state().updateSite((s) => deleteSiteObject(s, o.key))}
                >
                  {t('site.delete')}
                </button>
              </li>
            )).flatMap((li, i) => {
              const o = objects[i]!;
              if (o.product !== undefined) {
                // D58: the Marinetek type of a breakwater.
                return [
                  li,
                  <li key={`${o.key}:product`} className="pb-1 pl-2">
                    <label className="flex items-center justify-between gap-2 text-xs text-slate-700">
                      {t('site.breakwaterType')}
                      <select
                        className="min-w-0 rounded border border-slate-300 px-1 py-0.5 text-xs"
                        aria-label={`${t('site.breakwaterType')}: ${o.label}`}
                        value={o.product}
                        onChange={(e) =>
                          state().updateSite((s) => ({
                            ...s,
                            breakwaters: (s.breakwaters ?? []).map((b) => (`breakwater:${b.id}` === o.key ? { ...b, product: e.target.value } : b)),
                          }))
                        }
                      >
                        {BREAKWATERS.map((b) => (
                          <option key={b.id} value={b.id}>
                            {`${b.name} (${formatLength(b.width, language)} m)`}
                          </option>
                        ))}
                      </select>
                    </label>
                  </li>,
                ];
              }
              if (o.gangways === undefined) return [li];
              return [
                li,
                <li key={`${o.key}:gangways`} className="pb-1 pl-2">
                  <LengthListField
                    label={`${t('site.gangways')} (${o.key.slice('access:'.length)})`}
                    value={o.gangways}
                    allowZero
                    placeholder={t('site.gangwaysMiddle')}
                    onChange={(gangways) =>
                      state().updateSite(
                        (s) => ({
                          ...s,
                          accessPontoons: (s.accessPontoons ?? []).map((p) => {
                            if (`access:${p.id}` !== o.key) return p;
                            const { gangways: _old, ...rest } = p;
                            return gangways.length > 0 ? { ...rest, gangways } : rest;
                          }),
                        }),
                        { coalesce: `${o.key}:gangways` },
                      )
                    }
                  />
                </li>,
              ];
            })}
          </ul>
        )}
      </div>
    </Section>
  );
}

/** Online map under the drawing: no file to load, no calibration. */
function MapControls() {
  const t = useT();
  const map = useAppStore((s) => s.project.map);
  const [place, setPlace] = useState('');
  const [invalid, setInvalid] = useState(false);

  const show = () => {
    const position = parseLatLon(place);
    setInvalid(position === null);
    if (!position) return;
    const s = state();
    const empty = s.project.site.water.length === 0 && s.project.background === null;
    // On an empty project start at a scale that suits a harbour (2 px per metre).
    if (empty) s.setView({ cx: 0, cy: 0, zoom: 2 });
    const view = empty ? { cx: 0, cy: 0 } : s.view;
    const origin = originPlacing(position.lat, position.lon, { x: view.cx, y: view.cy });
    s.setMap({ provider: map?.provider ?? 'osm', lat: origin.lat, lon: origin.lon, opacity: map?.opacity ?? 0.8, ...(map?.planOverlay ? { planOverlay: true } : {}) });
  };

  return (
    <div className="space-y-1">
      <div className="text-xs font-medium text-slate-500">{t('map.title')}</div>
      <div className="flex gap-1">
        <input
          aria-label={t('map.place')}
          placeholder="60.1549, 24.9560"
          className={`min-w-0 flex-1 rounded border px-1.5 py-0.5 text-sm ${invalid ? 'border-red-500 bg-red-50' : 'border-slate-300'}`}
          value={place}
          onChange={(e) => {
            setPlace(e.target.value);
            setInvalid(false);
          }}
          onKeyDown={(e) => e.key === 'Enter' && show()}
        />
        <Button onClick={show}>{t('map.show')}</Button>
      </div>
      {invalid && <p className="text-xs text-red-700">{t('map.invalid')}</p>}
      <p className="text-xs text-slate-500">{t('map.hint')}</p>
      {map && (
        <>
          <p className="text-xs text-slate-600">
            {t('map.position')}: {map.lat.toFixed(5)}, {map.lon.toFixed(5)}
          </p>
          {/* U34: City of Helsinki base maps and detailed plan. */}
          <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
            {t('map.provider')}
            <select
              aria-label={t('map.provider')}
              className="min-w-0 rounded border border-slate-300 px-1 py-0.5 text-sm"
              value={map.provider}
              onChange={(e) => state().setMap({ ...map, provider: e.target.value as MapProvider })}
            >
              {MAP_PROVIDERS.map((p) => (
                <option key={p} value={p}>
                  {t(`map.provider.${p}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={map.planOverlay === true}
              onChange={(e) => {
                const { planOverlay: _, ...rest } = map;
                state().setMap(e.target.checked ? { ...rest, planOverlay: true } : rest);
              }}
            />
            {t('map.planOverlay')}
          </label>
          <PlanPickControls />
          {(map.provider !== 'osm' || map.planOverlay) && <p className="text-xs text-slate-500">{t('map.helsinkiNote')}</p>}
          <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
            {t('background.opacity')}
            <input
              type="range"
              aria-label={`${t('map.title')}: ${t('background.opacity')}`}
              min={0.1}
              max={1}
              step={0.05}
              value={map.opacity}
              onChange={(e) => state().setMap({ ...map, opacity: Number(e.target.value) }, { coalesce: 'map-opacity' })}
              onPointerUp={() => state().endCoalescing()}
            />
          </label>
          <Button variant="danger" onClick={() => state().setMap(null)}>
            {t('map.remove')}
          </Button>
        </>
      )}
    </div>
  );
}

function BackgroundSection() {
  const t = useT();
  const background = useAppStore((s) => s.project.background);
  const tool = useAppStore((s) => s.tool);
  const draft = useAppStore((s) => s.draft);
  const fileInput = useRef<HTMLInputElement>(null);
  const [realDistance, setRealDistance] = useState(50);

  const load = async (file: File) => {
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const image = await loadImage(dataUrl);
      const s = state();
      // Start with the image filling most of the current view; calibration sets the real scale.
      const widthMetres = (s.viewport.width * 0.8) / s.view.zoom;
      const placed = placeBackground(dataUrl, { width: image.width, height: image.height }, { x: s.view.cx, y: s.view.cy }, widthMetres);
      // U36: an image replaces the online map (one undo step); the map can be shown again above.
      s.commit((p) => ({ ...p, background: placed, map: null }));
    } catch {
      state().setNotice('The image could not be read.');
    }
  };

  return (
    <Section title={t('section.background')} defaultOpen={false}>
      <MapControls />
      <div className="text-xs font-medium text-slate-500">{t('background.image')}</div>
      <div className="flex flex-wrap gap-1">
        <Button onClick={() => fileInput.current?.click()}>{t('background.load')}</Button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          className="hidden"
          data-testid="background-file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void load(file);
          }}
        />
        {background && (
          <>
            <Button active={tool === 'calibrate'} onClick={() => state().setTool('calibrate')}>
              {t('tool.calibrate')}
            </Button>
            <Button variant="danger" onClick={() => state().setBackground(null)}>
              {t('background.remove')}
            </Button>
          </>
        )}
      </div>
      {background && (
        <>
          <p className="text-xs text-slate-600">
            {t('background.scale')}: {background.metresPerPixel.toFixed(3)} {t('background.metresPerPixel')}
          </p>
          {tool === 'calibrate' && (
            <div className="space-y-1 rounded bg-slate-100 p-2">
              <p className="text-xs text-slate-600">{t('hint.calibrate')}</p>
              <NumberField label={t('background.realDistance')} value={realDistance} min={0.1} onChange={setRealDistance} />
              <Button
                variant="primary"
                disabled={draft.length < 2}
                onClick={() => {
                  const calibrated = calibrateBackground(background, draft[0]!, draft[1]!, realDistance);
                  if (calibrated) {
                    state().setBackground(calibrated);
                    state().setTool('select');
                  }
                }}
              >
                {t('background.apply')}
              </Button>
            </div>
          )}
          <NumberField label={t('background.rotation')} value={background.rotation} min={-360} max={360} step={1} onChange={(rotation) => state().setBackground({ ...background, rotation }, { coalesce: 'bg-rotation' })} />
          <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
            {t('background.opacity')}
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={background.opacity}
              onChange={(e) => state().setBackground({ ...background, opacity: Number(e.target.value) }, { coalesce: 'bg-opacity' })}
              onPointerUp={() => state().endCoalescing()}
            />
          </label>
        </>
      )}
    </Section>
  );
}

function BoatClassesSection() {
  const t = useT();
  const classes = useAppStore((s) => s.project.boatClasses);
  const language = useAppStore((s) => s.language);
  const berthTarget = useAppStore((s) => s.project.params.berthTarget);
  const counts = berthTarget === 'count';
  /**
   * Switch between target shares and target counts (D20) in one undo step. When counts
   * are switched on for the first time, they start from the preferred (or first)
   * alternative, or from the shares of 100 berths when there is none.
   */
  const setTarget = (target: BerthTarget) => {
    if (target === berthTarget) return;
    const { project } = state();
    if (target === 'count' && classes.every((c) => c.count === 0)) {
      const reference = project.layouts.find((l) => l.id === project.preferredLayoutId) ?? project.layouts[0];
      state().setBoatClasses(
        classes.map((c) => ({
          ...c,
          count: reference ? (reference.stats.berthsByClass[c.id] ?? 0) : Math.round(c.share * 100),
        })),
        { coalesce: 'berth-target' },
      );
    }
    state().setParams({ berthTarget: target }, { coalesce: 'berth-target' });
    state().endCoalescing();
  };
  const update = (id: string, patch: Partial<BoatClass>, field: string) =>
    state().setBoatClasses(
      classes.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      { coalesce: `class:${id}:${field}` },
    );
  const add = () => {
    let n = classes.length + 1;
    while (classes.some((c) => c.id === `class-${n}`)) n++;
    state().setBoatClasses([
      ...classes,
      {
        id: `class-${n}`,
        name: '6 m',
        length: 6,
        // D78: the monohull beam of AS 3962:2020 Table 3.2.
        beam: monohullBeam(6),
        color: CLASS_COLORS[classes.length % CLASS_COLORS.length]!,
        share: 0.1,
        count: 10,
      },
    ]);
  };
  // D36: the boat weight sizes the stern buoys; shown when the project has any.
  const buoys = useAppStore((s) => s.project.params.berthType === 'sternBuoy' || s.project.layouts.some((l) => l.berths.some((b) => b.buoy)));
  const shareSum = classes.reduce((sum, c) => sum + c.share, 0);
  const countSum = classes.reduce((sum, c) => sum + targetCount(c), 0);

  return (
    <Section title={t('section.boats')}>
      <div className="flex items-center justify-between gap-2 text-sm text-slate-700">
        <span id="berth-target">{t('boats.target')}</span>
        <div className="flex gap-1" role="group" aria-labelledby="berth-target">
          <Button active={!counts} onClick={() => setTarget('share')}>
            {t('boats.targetShare')}
          </Button>
          <Button active={counts} onClick={() => setTarget('count')}>
            {t('boats.targetCount')}
          </Button>
        </div>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-slate-500">
            <th className="font-medium">{t('boats.name')}</th>
            <th className="font-medium">{t('boats.length')}</th>
            <th className="font-medium">{t('boats.beam')}</th>
            {buoys && (
              <th className="font-medium" title={t('boats.weightNote')}>
                {t('boats.weight')}
              </th>
            )}
            <th className="font-medium">{counts ? t('boats.count') : t('boats.share')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {classes.map((c) => (
            <tr key={c.id}>
              <td className="pr-1">
                <div className="flex items-center gap-1">
                  <input
                    type="color"
                    aria-label={`${t('boats.color')}: ${c.name}`}
                    className="h-5 w-5 shrink-0 cursor-pointer border-0 bg-transparent p-0"
                    value={c.color}
                    onChange={(e) => update(c.id, { color: e.target.value }, 'color')}
                    onBlur={() => state().endCoalescing()}
                  />
                  <input
                    aria-label={`${t('boats.name')}: ${c.name}`}
                    className={`${buoys ? 'w-11' : 'w-14'} rounded border border-slate-300 px-1 py-0.5 text-sm`}
                    value={c.name}
                    onChange={(e) => update(c.id, { name: e.target.value }, 'name')}
                    onBlur={() => state().endCoalescing()}
                  />
                </div>
              </td>
              <td className="w-14 pr-1">
                <NumberField bare label={`${t('boats.length')}: ${c.name}`} value={c.length} min={1} max={100} onChange={(length) => update(c.id, { length }, 'length')} />
              </td>
              <td className="w-14 pr-1">
                <NumberField bare label={`${t('boats.beam')}: ${c.name}`} value={c.beam} min={0.5} max={30} onChange={(beam) => update(c.id, { beam }, 'beam')} />
              </td>
              {buoys && (
                <td className="w-14 pr-1">
                  <OptionalNumberField
                    label={`${t('boats.weight')}: ${c.name}`}
                    value={c.weight}
                    min={0.05}
                    max={500}
                    placeholder={`≈${formatLength(estimateBoatWeight(c.length), language)}`}
                    onChange={(weight) =>
                      state().setBoatClasses(
                        classes.map((x) => {
                          if (x.id !== c.id) return x;
                          const { weight: _old, ...rest } = x;
                          return weight === undefined ? rest : { ...rest, weight };
                        }),
                        { coalesce: `class:${c.id}:weight` },
                      )
                    }
                  />
                </td>
              )}
              <td className="w-14 pr-1">
                {counts ? (
                  <NumberField
                    bare
                    label={`${t('boats.count')}: ${c.name}`}
                    value={c.count}
                    min={0}
                    max={10000}
                    step={1}
                    onChange={(count) => update(c.id, { count: Math.round(count) }, 'count')}
                  />
                ) : (
                  <NumberField
                    bare
                    label={`${t('boats.share')}: ${c.name}`}
                    value={Math.round(c.share * 1000) / 10}
                    min={0}
                    max={100}
                    step={1}
                    onChange={(percent) => update(c.id, { share: percent / 100 }, 'share')}
                  />
                )}
              </td>
              <td>
                <button
                  type="button"
                  className="rounded px-1 text-red-700 hover:bg-red-50 disabled:opacity-30"
                  aria-label={`${t('boats.delete')}: ${c.name}`}
                  disabled={classes.length <= 1}
                  onClick={() => state().setBoatClasses(classes.filter((x) => x.id !== c.id))}
                >
                  ×
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex items-center justify-between">
        <Button onClick={add}>{t('boats.add')}</Button>
        {counts ? (
          <span className="text-xs text-slate-500" title={t('boats.countNote')}>
            {t('boats.countSum')} {formatCount(countSum, language)}
          </span>
        ) : (
          <span className={`text-xs ${Math.abs(shareSum - 1) > 0.005 ? 'text-amber-700' : 'text-slate-500'}`} title={t('boats.shareNote')}>
            {t('boats.shareSum')} {formatPercent(shareSum, language)}
          </span>
        )}
      </div>
    </Section>
  );
}

type NumericParam = Exclude<keyof Params, 'boatsPerBay' | 'orientation' | 'berthTarget' | 'fingerProducts' | 'berthType' | 'boomProducts' | 'waterDepth' | 'pierSeries' | 'pierModuleLengths'>;

function ParamField({ name, min, max, step }: { name: NumericParam; min: number; max: number; step?: number }) {
  const t = useT();
  const value = useAppStore((s) => s.project.params[name]);
  return (
    <NumberField
      label={t(`param.${name}`)}
      value={value}
      min={min}
      max={max}
      {...(step === undefined ? {} : { step })}
      onChange={(v) => state().setParams({ [name]: v }, { coalesce: `param:${name}` })}
    />
  );
}

/** D44: the pier pontoon series: a preset sets the width and the module lengths; editing either makes it custom. */
function PierSeriesField() {
  const t = useT();
  const series = useAppStore((s) => s.project.params.pierSeries);
  const width = useAppStore((s) => s.project.params.mainPierWidth);
  const lengths = useAppStore((s) => s.project.params.pierModuleLengths);
  const preset = PIER_SERIES.find((x) => x.id === series);
  return (
    <>
      <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
        {t('param.pierSeries')}
        <select
          className="max-w-[11rem] rounded border border-slate-300 px-1 py-0.5 text-sm"
          value={preset ? series : 'custom'}
          onChange={(e) => {
            const p = PIER_SERIES.find((x) => x.id === e.target.value);
            if (p) state().setParams({ pierSeries: p.id, mainPierWidth: p.width, pierModuleLengths: [...p.lengths] });
          }}
        >
          {PIER_SERIES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.id === 'free' ? t('pierSeries.free') : p.name}
            </option>
          ))}
          {!preset && <option value="custom">{t('pierSeries.custom')}</option>}
        </select>
      </label>
      <NumberField
        label={t('param.mainPierWidth')}
        value={width}
        min={0.5}
        max={20}
        onChange={(v) => state().setParams({ mainPierWidth: v, ...(preset && preset.width !== v ? { pierSeries: 'custom' } : {}) }, { coalesce: 'param:mainPierWidth' })}
      />
      <LengthListField
        label={t('param.pierModuleLengths')}
        value={[...lengths].sort((a, b) => a - b)}
        onChange={(v) => state().setParams({ pierModuleLengths: [...v].sort((a, b) => b - a), pierSeries: 'custom' }, { coalesce: 'param:pierModuleLengths' })}
      />
    </>
  );
}

function DockSection() {
  const t = useT();
  const boatsPerBay = useAppStore((s) => s.project.params.boatsPerBay);
  const orientation = useAppStore((s) => s.project.params.orientation);
  const berthType = useAppStore((s) => s.project.params.berthType);
  const boomProducts = useAppStore((s) => s.project.params.boomProducts);
  const fingerProducts = useAppStore((s) => s.project.params.fingerProducts);
  return (
    <Section title={t('section.dock')}>
      <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
        {t('param.berthType')}
        <select
          className="max-w-[11rem] rounded border border-slate-300 px-1 py-0.5 text-sm"
          value={berthType}
          onChange={(e) => state().setParams({ berthType: e.target.value as BerthType })}
        >
          {BERTH_TYPE_OPTIONS.map((b) => (
            <option key={b} value={b}>
              {t(`berthType.${b}`)}
            </option>
          ))}
        </select>
      </label>
      {berthType === 'sternBuoy' && <ParamField name="buoyDepthFactor" min={0} max={10} step={0.5} />}
      {(berthType === 'yBoom' || berthType === 'mixed') && (
        <>
          <ProductListField
            label={t('param.boomProducts')}
            value={boomProducts}
            onChange={(v) => state().setParams({ boomProducts: v }, { coalesce: 'param:boomProducts' })}
          />
        </>
      )}
      <PierSeriesField />
      <ParamField name="fingerLengthRatio" min={0.1} max={1.5} step={0.05} />
      <ProductListField
        label={t('param.fingerProducts')}
        value={fingerProducts}
        placeholder={t('param.fingerProductsEmpty')}
        onChange={(v) => state().setParams({ fingerProducts: v }, { coalesce: 'param:fingerProducts' })}
      />
      <p className="text-xs text-slate-500">{t('param.fingerProductsHint')}</p>
      <ParamField name="fingerWidth" min={0.1} max={5} />
      <div className="flex items-center justify-between gap-2 text-sm text-slate-700">
        <span id="boats-per-bay">{t('param.boatsPerBay')}</span>
        <div className="flex gap-1" role="group" aria-labelledby="boats-per-bay">
          {([1, 2] as const).map((n) => (
            <Button key={n} active={boatsPerBay === n} onClick={() => state().setParams({ boatsPerBay: n })}>
              {n}
            </Button>
          ))}
        </div>
      </div>
      <ParamField name="beamClearance" min={0} max={5} />
      <ParamField name="lengthClearance" min={0} max={5} />
      <ParamField name="shoreOffset" min={0} max={200} step={1} />
      <ParamField name="shoreGap" min={0} max={50} step={0.5} />
      <ParamField name="gangwayLength" min={1} max={30} step={0.5} />
      <ParamField name="maxMainPierLength" min={5} max={1000} step={5} />
      <div className="flex items-center justify-between gap-2 text-sm text-slate-700">
        <span id="pier-direction">{t('param.orientation')}</span>
        <div className="flex gap-1" role="group" aria-labelledby="pier-direction">
          <Button active={orientation === 'auto'} onClick={() => state().setParams({ orientation: 'auto' })}>
            {t('param.orientationAuto')}
          </Button>
          <Button active={orientation !== 'auto'} onClick={() => orientation === 'auto' && state().setParams({ orientation: 0 })}>
            °
          </Button>
        </div>
      </div>
      {orientation !== 'auto' && (
        <NumberField label={t('param.orientationFixed')} value={orientation} min={0} max={360} step={5} onChange={(v) => state().setParams({ orientation: v }, { coalesce: 'param:orientation' })} />
      )}
      <p className="text-xs text-slate-500">{t('param.assumption')}</p>
    </Section>
  );
}

function FairwaySection() {
  const t = useT();
  // D38: the fairway of stern-buoy rows; shown when the project has any.
  const buoys = useAppStore((s) => s.project.params.berthType === 'sternBuoy' || s.project.layouts.some((l) => l.berths.some((b) => b.buoy)));
  return (
    <Section title={t('section.fairway')}>
      <ParamField name="fairwayFactor" min={0.5} max={5} />
      <ParamField name="fairwayMin" min={1} max={100} step={0.5} />
      {buoys && (
        <>
          <ParamField name="buoyFairwayFactor" min={0.5} max={10} step={0.1} />
          <ParamField name="buoyFairwayMin" min={1} max={200} step={1} />
        </>
      )}
      <ParamField name="obstacleClearance" min={0} max={50} step={0.5} />
    </Section>
  );
}

function ObjectiveSection() {
  const t = useT();
  const objective = useAppStore((s) => s.project.objective);
  const setWeight = (key: keyof typeof objective.weights, value: number) =>
    state().setObjective({ weights: { ...objective.weights, [key]: value } }, { coalesce: `weight:${key}` });
  return (
    <Section title={t('section.objective')}>
      <div role="radiogroup" aria-label={t('section.objective')} className="space-y-0.5">
        {OBJECTIVES.map((id) => (
          <label key={id} className="flex items-center gap-2 text-sm text-slate-700">
            <input type="radio" name="objective" checked={objective.id === id} onChange={() => state().setObjective({ id })} />
            {t(`objective.${id}`)}
          </label>
        ))}
      </div>
      {objective.id === 'minInfrastructure' && (
        <NumberField label={t('objective.targetBerths')} value={objective.targetBerths} min={0} max={100000} step={1} onChange={(targetBerths) => state().setObjective({ targetBerths: Math.round(targetBerths) }, { coalesce: 'target' })} />
      )}
      {objective.id === 'balanced' && (
        <>
          <NumberField label={t('objective.weightCapacity')} value={objective.weights.capacity} min={0} max={100} onChange={(v) => setWeight('capacity', v)} />
          <NumberField label={t('objective.weightPontoon')} value={objective.weights.pontoon} min={0} max={100} onChange={(v) => setWeight('pontoon', v)} />
          <NumberField label={t('objective.weightFairway')} value={objective.weights.fairway} min={0} max={100} onChange={(v) => setWeight('fairway', v)} />
        </>
      )}
    </Section>
  );
}

function LayersSection() {
  const t = useT();
  const layers = useAppStore((s) => s.layers);
  return (
    <Section title={t('section.layers')} defaultOpen={false}>
      <LayerPresets />
      <div className="grid grid-cols-2 gap-x-2">
        {LAYER_IDS.map((id) => (
          <label key={id} className="flex items-center gap-1.5 text-sm text-slate-700">
            <input type="checkbox" checked={layers[id]} onChange={() => state().toggleLayer(id)} />
            {t(`layer.${id}`)}
          </label>
        ))}
      </div>
    </Section>
  );
}

export function LeftSidebar() {
  return (
    <aside className="order-2 w-full shrink-0 border-b border-slate-200 bg-white md:order-none md:w-72 md:overflow-y-auto md:border-b-0 md:border-r" aria-label="Inputs">
      <ProjectSection />
      <SiteSection />
      <BackgroundSection />
      <BoatClassesSection />
      <DockSection />
      <FairwaySection />
      <ObjectiveSection />
      <AnchoringSection />
      <LayersSection />
    </aside>
  );
}
