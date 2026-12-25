import { centroid } from '../../engine/geometry';
import type { Layout, Project } from '../../engine/model';
import { localToLatLon, type GeoOrigin } from '../../state/geo';

/**
 * U46: the map figures of the layout report, prepared when printing. Each is an image or the reason
 * it is not there, so the report never shows an empty figure.
 */
export type FigureMissing = 'noPosition' | 'noPlanArea' | 'noAnswer' | 'noFetches' | 'noPriceList';

/** The longest wait for one figure (its plan lookup or its drawing), ms: then it is "not loaded". */
export const FIGURE_TIMEOUT_MS = 20000;
export type MapFigure = { image: string } | { missing: FigureMissing };
export interface ReportFigures {
  location: MapFigure;
  plan: MapFigure;
  waves: MapFigure;
}

type Position = { lat: number; lon: number };

/**
 * The site position (an entered wave position first, else the centre of the water area on a placed
 * map, as `useSitePosition`; U36: the start map is no site until a water area is drawn on it), the
 * centre of the site on a placed map (`site`; the detailed plan is looked up and drawn there) and
 * the map origin, which the site outline needs.
 */
export function reportPosition(project: Pick<Project, 'map' | 'site' | 'waves'>): { position: Position | null; site: Position | null; origin: GeoOrigin | null } {
  const { map, site } = project;
  const placed = map !== null && (!map.startMap || site.water.length >= 3);
  const origin = map && placed ? { lat: map.lat, lon: map.lon } : null;
  const centre = origin ? localToLatLon(origin, site.water.length >= 3 ? centroid(site.water) : { x: 0, y: 0 }) : null;
  return { position: project.waves.location ?? centre, site: centre, origin: map && placed ? map : null };
}

export interface FigureDeps {
  renderSite: (kind: 'location' | 'plan', project: Project, layout: Layout, position: Position, origin: GeoOrigin | null) => Promise<string | null>;
  renderWaves: (project: Project, layout: Layout) => Promise<string | null>;
  /** The detailed plan areas at a position (City of Helsinki WFS); empty outside them. */
  lookupPlan: (lat: number, lon: number) => Promise<unknown[]>;
}

/** The promise, or null after `ms` (a service that never answers). */
const within = <T>(promise: Promise<T>, ms: number): Promise<T | null> =>
  new Promise<T | null>((resolve, reject) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then(
      (x) => (clearTimeout(timer), resolve(x)),
      (e: unknown) => (clearTimeout(timer), reject(e)),
    );
  });

const image = async (render: () => Promise<string | null>): Promise<MapFigure> => {
  try {
    const src = await within(render(), FIGURE_TIMEOUT_MS);
    return src ? { image: src } : { missing: 'noAnswer' };
  } catch {
    return { missing: 'noAnswer' };
  }
};

export async function prepareReportFigures(project: Project, layout: Layout, deps: FigureDeps): Promise<ReportFigures> {
  const { position, site, origin } = reportPosition(project);
  const location: Promise<MapFigure> = position ? image(() => deps.renderSite('location', project, layout, position, origin)) : Promise.resolve({ missing: 'noPosition' });
  // The detailed plan at the site itself where it is on the map; else at the entered position.
  const at = site ?? position;
  const plan: Promise<MapFigure> = at
    ? within(Promise.resolve().then(() => deps.lookupPlan(at.lat, at.lon)), FIGURE_TIMEOUT_MS).then(
        (areas): Promise<MapFigure> =>
          areas === null
            ? Promise.resolve({ missing: 'noAnswer' })
            : areas.length > 0
              ? image(() => deps.renderSite('plan', project, layout, at, origin))
              : Promise.resolve({ missing: 'noPlanArea' }),
        (): MapFigure => ({ missing: 'noAnswer' }),
      )
    : Promise.resolve({ missing: 'noPosition' });
  const waves: Promise<MapFigure> = project.waves.autoFetch ? image(() => deps.renderWaves(project, layout)) : Promise.resolve({ missing: 'noFetches' });
  const [l, p, w] = await Promise.all([location, plan, waves]);
  return { location: l, plan: p, waves: w };
}
