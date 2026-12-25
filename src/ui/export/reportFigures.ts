import { centroid } from '../../engine/geometry';
import type { Layout, Project } from '../../engine/model';
import { localToLatLon, type GeoOrigin } from '../../state/geo';

/**
 * U46: the map figures of the layout report, prepared when printing. Each is an image or the reason
 * it is not there, so the report never shows an empty figure.
 */
export type FigureMissing = 'noPosition' | 'outsideHelsinki' | 'noAnswer' | 'noFetches' | 'noPriceList';
export type MapFigure = { image: string } | { missing: FigureMissing };
export interface ReportFigures {
  location: MapFigure;
  plan: MapFigure;
  waves: MapFigure;
}

type Position = { lat: number; lon: number };

/**
 * The site position (an entered wave position first, else the centre of the water area on a placed
 * map, as `useSitePosition`; U36: the start map is no site until a water area is drawn on it) and the
 * map origin, which the site outline needs.
 */
export function reportPosition(project: Pick<Project, 'map' | 'site' | 'waves'>): { position: Position | null; origin: GeoOrigin | null } {
  const { map, site } = project;
  const placed = map !== null && (!map.startMap || site.water.length >= 3);
  const origin = map && placed ? { lat: map.lat, lon: map.lon } : null;
  const centre = origin ? localToLatLon(origin, site.water.length >= 3 ? centroid(site.water) : { x: 0, y: 0 }) : null;
  return { position: project.waves.location ?? centre, origin: map && placed ? map : null };
}

export interface FigureDeps {
  renderSite: (kind: 'location' | 'plan', project: Project, layout: Layout, position: Position, origin: GeoOrigin | null) => Promise<string | null>;
  renderWaves: (project: Project, layout: Layout) => Promise<string | null>;
  /** The detailed plan areas at a position (City of Helsinki WFS); empty outside them. */
  lookupPlan: (lat: number, lon: number) => Promise<unknown[]>;
}

const image = async (render: () => Promise<string | null>): Promise<MapFigure> => {
  try {
    const src = await render();
    return src ? { image: src } : { missing: 'noAnswer' };
  } catch {
    return { missing: 'noAnswer' };
  }
};

export async function prepareReportFigures(project: Project, layout: Layout, deps: FigureDeps): Promise<ReportFigures> {
  const { position, origin } = reportPosition(project);
  const location: Promise<MapFigure> = position ? image(() => deps.renderSite('location', project, layout, position, origin)) : Promise.resolve({ missing: 'noPosition' });
  const plan: Promise<MapFigure> = position
    ? deps.lookupPlan(position.lat, position.lon).then(
        (areas): Promise<MapFigure> => (areas.length > 0 ? image(() => deps.renderSite('plan', project, layout, position, origin)) : Promise.resolve({ missing: 'outsideHelsinki' })),
        (): MapFigure => ({ missing: 'noAnswer' }),
      )
    : Promise.resolve({ missing: 'noPosition' });
  const waves: Promise<MapFigure> = project.waves.autoFetch ? image(() => deps.renderWaves(project, layout)) : Promise.resolve({ missing: 'noFetches' });
  const [l, p, w] = await Promise.all([location, plan, waves]);
  return { location: l, plan: p, waves: w };
}
