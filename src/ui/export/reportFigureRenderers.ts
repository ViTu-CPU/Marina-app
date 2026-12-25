/**
 * U46: the browser side of the report's map figures: OpenStreetMap and City of Helsinki tiles drawn
 * on a canvas when printing. The decisions (which figure, why one is missing) are in reportFigures.ts.
 */
import { pierAxis } from '../../engine/rows';
import { bearingOf, waveAssessment } from '../../engine/waves';
import { translate, type Language, type StringKey } from '../../i18n';
import { OSM_ATTRIBUTION, osmTileUrl } from '../../state/geo';
import { baseTileUrl, HEL_ATTRIBUTION, lookupPlanAt, planTileUrl } from '../../state/helsinki';
import { formatLength } from '../format';
import type { FigureDeps } from './reportFigures';
import { renderSiteMap, siteMapPlan } from './siteMap';
import { renderWaveMap, waveMapPlan, type WaveMapText } from './waveMap';

/** Ground width of the location map, m: the site and its surroundings. */
export const LOCATION_SPAN_M = 3000;
/** The plan map shows the site with a margin, at least this wide, m. */
export const PLAN_MIN_SPAN_M = 300;

/** The texts of the wave map (U37), as the wave report draws them. */
export function waveMapText(language: Language): WaveMapText {
  const tr = (key: StringKey) => translate(language, key);
  return {
    rayLabel: (sector, fetch, open) => `${sector} · ${open ? `${tr('waveMap.atLeast')} ` : ''}${formatLength(fetch, language)} m`,
    scaleLabel: (metres) => `${formatLength(metres, language)} m`,
    legend: { exceeds: tr('waveMap.exceeds'), ok: tr('waveMap.ok'), unknown: tr('waveMap.unknown'), site: tr('waveMap.site') },
    attribution: OSM_ATTRIBUTION,
  };
}

export function browserFigureDeps(language: Language): FigureDeps {
  return {
    renderSite: (kind, project, layout, position, origin) => {
      if (kind === 'location') return renderSiteMap(siteMapPlan({ position, origin, site: project.site, layout, spanM: LOCATION_SPAN_M }), [osmTileUrl], [OSM_ATTRIBUTION]);
      const xs = project.site.water.map((p) => p.x);
      const ys = project.site.water.map((p) => p.y);
      const extent = xs.length > 0 ? Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) : 0;
      const plan = siteMapPlan({ position, origin, site: project.site, layout, spanM: Math.max(1.5 * extent, PLAN_MIN_SPAN_M) });
      return renderSiteMap(plan, [(t) => baseTileUrl('helsinki-base', t), planTileUrl], [HEL_ATTRIBUTION]);
    },
    renderWaves: (project, layout) => {
      const af = project.waves.autoFetch;
      if (!af) return Promise.resolve(null);
      const assessment = waveAssessment(project.waves, project.anchoring.depth, layout.piers.map((p) => ({ id: p.id, bearing: bearingOf(pierAxis(p).along) })));
      return renderWaveMap(waveMapPlan({ autoFetch: af, result: assessment }), waveMapText(language), osmTileUrl);
    },
    lookupPlan: (lat, lon) => lookupPlanAt(lat, lon),
  };
}
