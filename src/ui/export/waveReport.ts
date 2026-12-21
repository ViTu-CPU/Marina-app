/**
 * Wave screening as printable HTML (D40, D47, U29): the section shared with the layout report,
 * and a report of its own that the wave window prints, with or without a layout, so the tool
 * also serves a wave-climate study alone. Every page carries the disclaimer (SPEC §1).
 */
import { breakwaterProposal, breakwaterShelter, weightPerMetre } from '../../engine/breakwater';
import { sectorFetches } from '../../engine/fetchRays';
import type { MainPier, Project } from '../../engine/model';
import { pierAxis } from '../../engine/rows';
import { bearingOf, WAVE_SECTORS, waveAssessment, waveSectorBearing, type WaveAssessment, type WaveSettings } from '../../engine/waves';
import { sectorBearing } from '../../engine/wind';
import { translate, type Language, type StringKey } from '../../i18n';
import { DEPTH_SOURCES } from '../../state/depth';
import { formatCount, formatLength, formatPercent } from '../format';
import { esc, printDocument, tableHelpers } from './htmlDoc';

/** Wave heights with two decimals: the criteria are 0.15–0.61 m (U25). */
const heightIn = (language: Language) => (m: number) =>
  new Intl.NumberFormat(language === 'fi' ? 'fi-FI' : 'en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(m);

const assess = (project: Project, piers: readonly MainPier[]): WaveAssessment | null =>
  waveAssessment(
    project.waves,
    project.anchoring.depth,
    piers.map((p) => ({ id: p.id, bearing: bearingOf(pierAxis(p).along) })),
  );

/**
 * The wave screening section (inputs, sectors, criteria, advice, breakwater, shelter, sources);
 * empty when no sector has both a fetch and a wind.
 */
export function waveScreeningParts(project: Project, piers: readonly MainPier[], language: Language): string[] {
  const t = (key: StringKey) => translate(language, key);
  const { table, kv } = tableHelpers(t);
  const parts: string[] = [];
  const waveResult = assess(project, piers);
  if (waveResult) {
    const w = project.waves;
    const len = (m: number) => formatLength(m, language);
    const height = heightIn(language);
    parts.push(`<h2>${esc(t('waves.title'))}</h2>`);
    parts.push(
      kv([
        [t('waves.fetchDepth'), len(w.fetchDepth ?? project.anchoring.depth)],
        ...(w.wind1 === null ? [] : [[t('waves.wind1'), len(w.wind1)] as [string, string]]),
        ...(w.wind50 === null ? [] : [[t('waves.wind50'), len(w.wind50)] as [string, string]]),
        [t('waves.windAveraging'), t(w.windAveragingS === 3600 ? 'waves.avg3600' : 'waves.avg600')],
        [t('waves.criteriaSet'), t(`waveCriteria.${w.criteria}`)],
        [t('waves.quality'), t(`waveQuality.${w.quality}`)],
      ]),
    );
    // U37: the heights as a chart first, with the criterion of each bar.
    const chart = waveHeightChartSvg(waveResult, language);
    if (chart) parts.push(`<div class="chart">${chart}<p class="small">${esc(t('waveChart.caption'))}</p></div>`);
    const ev = (x: (typeof waveResult.sectors)[number], e: 'oneYear' | 'fiftyYear') => x.events.find((y) => y.event === e);
    parts.push(
      `<div class="compact">${table(
        [t('waves.sector'), t('waves.fetchCol'), t('waves.depthCol'), t('waves.wind1Col'), t('waves.wind50Col'), t('waves.hm01'), t('waves.hm050'), t('waves.tpL'), t('waves.headingCol'), t('waves.statusCol')],
        waveResult.sectors.map((x) => {
          const one = ev(x, 'oneYear');
          const fifty = ev(x, 'fiftyYear');
          return [
            esc(`${WAVE_SECTORS[x.sector]} ${waveSectorBearing(x.sector)}°`),
            esc(len(x.fetch)),
            esc(len(x.depth)),
            esc(one ? len(one.wind) : '–'),
            esc(fifty ? len(fifty.wind) : '–'),
            esc(one ? height(one.waves.hm0) : '–'),
            esc(fifty ? height(fifty.waves.hm0) : '–'),
            esc(fifty ? `${len(fifty.waves.tp)} / ${len(fifty.waves.wavelength)}` : '–'),
            esc(waveResult.piers.length === 0 ? t('waves.allHeadings') : x.headings.map((hd) => t(`waveHeading.${hd}`)).join(', ')),
            x.status === 'exceeds' ? `<strong class="bad">${esc(t('waves.exceeds'))}</strong>` : x.status === 'ok' ? `<strong class="good">${esc(t('waves.ok'))}</strong>` : esc(t('waves.noCriterion')),
          ];
        }),
        [1, 2, 3, 4, 5, 6, 7],
        (i) => (waveResult.sectors[i]?.status === 'exceeds' ? 'bad' : ''),
      )}</div>`,
    );
    parts.push(`<h3>${esc(t('waves.criteria'))}</h3>`);
    const failing = waveResult.sectors.filter((x) => x.status === 'exceeds');
    // U37: the exceeded criteria as a table: direction, heading, event, Hm0 against its limit.
    parts.push(
      failing.length === 0
        ? `<p>${esc(t('waves.noneBad'))}</p>`
        : `<p>${esc(t('waves.bad'))}: <strong>${esc(failing.map((x) => WAVE_SECTORS[x.sector]!).join(', '))}</strong></p>` +
            `<div class="compact">${table(
              [t('waves.sector'), t('waves.headingCol'), t('waveCrit.event'), 'Hm0 (m)', t('waveCrit.limit'), t('waveCrit.over')],
              failing.flatMap((x) =>
                x.checks
                  .filter((c) => c.ok === false)
                  .map((c) => [
                    `<strong>${esc(WAVE_SECTORS[x.sector]!)}</strong>`,
                    esc(t(`waveHeading.${c.heading}`)),
                    esc(t(`waveEvent.${c.event}`)),
                    esc(height(c.waves.hm0)),
                    esc(height(c.limit!)),
                    `<strong class="bad">+${esc(formatPercent(c.waves.hm0 / c.limit! - 1, language))}</strong>`,
                  ]),
              ),
              [3, 4, 5],
            )}</div>`,
    );
    if (waveResult.piers.length > 0) parts.push(`<p class="small">${esc(t('waves.piers'))}: ${esc(waveResult.piers.map((p) => p.id).join(', '))}</p>`);
    parts.push(`<div class="disclaimer">${esc(t(`waveAdvice.${waveResult.advice}`))}</div>`);
    // D82: AS 3962:2020 4.8.2.1, estimated Hmax against 1.5 × the moderate Hs criteria.
    if (waveResult.criteria === 'as3962' && waveResult.sectors.some((x) => x.hmaxChecks.length > 0)) {
      parts.push(`<h3>${esc(t('waves.hmaxTitle'))}</h3>`);
      if (waveResult.hmaxExceeded.length === 0) parts.push(`<p class="small">${esc(t('waves.hmaxOk'))}</p>`);
      else {
        parts.push(`<p>${esc(t('waves.hmaxExceeded'))}</p>`);
        parts.push(
          `<div class="compact">${table(
            [t('waves.sector'), t('waves.headingCol'), t('waveCrit.event'), 'Hm0 (m)', t('waves.hmaxCol'), t('waveCrit.limit'), t('waveCrit.over')],
            waveResult.sectors.flatMap((x) =>
              x.hmaxChecks
                .filter((c) => !c.ok)
                .map((c) => [
                  `<strong>${esc(WAVE_SECTORS[x.sector]!)}</strong>`,
                  esc(t(`waveHeading.${c.heading}`)),
                  esc(t(`waveEvent.${c.event}`)),
                  esc(height(c.hm0)),
                  esc(height(c.hmax)),
                  esc(height(c.limit)),
                  `<strong class="bad">+${esc(formatPercent(c.hmax / c.limit - 1, language))}</strong>`,
                ]),
            ),
            [3, 4, 5, 6],
          )}</div>`,
        );
      }
    }
    if (waveResult.doubleBerthPiles && project.params.boatsPerBay === 2) parts.push(`<p class="small">${esc(t('waves.piles'))}</p>`);
    // D48: floating breakwater type.
    const proposal = breakwaterProposal(waveResult);
    if (proposal) {
      const p = proposal.proposed;
      parts.push(`<h3>${esc(t('breakwater.title'))}</h3>`);
      parts.push(
        `<p>${p ? `${esc(t('breakwater.proposed'))} <strong>${esc(p.name)}</strong> (${esc(p.modules.map((m) => `${m.code} ${len(m.length)} × ${len(p.width)} m`).join(', '))})` : esc(t('breakwater.none'))}</p>`,
      );
      parts.push(
        table(
          [t('breakwater.product'), t('breakwater.width'), t('breakwater.perMetre'), t('breakwater.result')],
          proposal.evaluations.map((e) => [
            esc(e.product.id),
            esc(`${len(e.product.width)} / ${height(e.product.freeboard)}`),
            esc(len(weightPerMetre(e.product))),
            esc(`${e.ok ? t('breakwater.ok') : e.checks.some((c) => c.transmitted === null) ? t('breakwater.beyondCurve') : t('breakwater.notEnough')}${e.beyondBestWavelength ? ` (${t('breakwater.beyondBest')} ${len(e.product.bestBelowWavelength)} m)` : ''}`),
          ]),
          [1, 2],
        ),
      );
      parts.push(`<p class="small">${esc(t('breakwater.note'))}</p>`);
    }
    // D58, I107: shelter behind the drawn breakwaters.
    const shelter = breakwaterShelter(project.site, piers, waveResult);
    if (shelter.length > 0) {
      parts.push(`<h3>${esc(t('shelter.title'))}</h3>`);
      parts.push(
        table(
          [t('shelter.direction'), t('shelter.pier'), t('shelter.share'), t('shelter.breakwater'), t('shelter.waves'), t('shelter.result')],
          shelter.map((r) => {
            const over = (c: (typeof r.checks)[number]) => (c.transmitted ?? c.check.waves.hm0) - c.check.limit!;
            const worst = r.checks.reduce((a, c) => (over(c) > over(a) ? c : a));
            const result = r.breakwaterId === null ? 'shelter.unsheltered' : worst.transmitted === null ? 'shelter.beyondCurve' : worst.ok && r.share >= 1 - 1e-9 ? 'shelter.ok' : worst.ok ? 'shelter.partly' : 'shelter.notEnough';
            return [
              esc(WAVE_SECTORS[r.sector]!),
              esc(r.pierId),
              esc(formatPercent(r.share, language)),
              esc(r.breakwaterId ?? '–'),
              esc(`${height(worst.check.waves.hm0)} → ${worst.transmitted === null ? '–' : height(worst.transmitted)} / ${height(worst.check.limit!)}`),
              esc(t(result as StringKey)),
            ];
          }),
          [2, 4],
        ),
      );
      parts.push(`<p class="small">${esc(t('shelter.note'))}</p>`);
    }
    const climate = w.climate;
    if (climate) {
      parts.push(
        `<p class="small">${esc(t('wind.title'))}: ${esc(climate.source)}; ${esc(t('wind.cell'))} ${climate.cell.lat.toFixed(2)}, ${climate.cell.lon.toFixed(2)}; ${climate.startYear}–${climate.endYear}; ${esc(climate.fetchedOn)}. ${esc(t('wind.note'))}</p>`,
      );
    }
    // I108: the FMI station climate and which climate gave the winds.
    const station = w.stationClimate;
    if (station) {
      parts.push(
        `<p class="small">${esc(t('station.title'))}: ${esc(station.source)}; ${station.startYear}–${station.endYear}; ${esc(station.fetchedOn)}. ${esc(t('station.choice'))}: ${esc(t(`station.choice.${w.climateChoice}`))}. ${esc(t('station.note'))}</p>`,
      );
    }
    parts.push(`<p class="small">${esc(t('waves.note'))}</p>`);
  }
  return parts;
}

/** Colours of the wave height chart: lighter for once a year, darker for 50 years. */
const BAR = {
  exceeds: ['#f87171', '#b91c1c'],
  ok: ['#6ee7b7', '#047857'],
  unknown: ['#cbd5e1', '#64748b'],
} as const;

/**
 * U37: Hm0 once a year and in 50 years per direction as bars, each bar red where it exceeds its
 * criterion, green where it meets it, grey without one; the criterion (the smallest allowed Hm0 of
 * the headings at the piers) as a black tick over the bar. Null without a screening.
 */
export function waveHeightChartSvg(result: WaveAssessment | null, language: Language): string | null {
  if (!result || result.sectors.length === 0) return null;
  const t = (key: StringKey) => translate(language, key);
  const height = heightIn(language);
  const W = 700;
  const H = 250;
  const m = { left: 44, right: 10, top: 30, bottom: 30 };
  const plotW = W - m.left - m.right;
  const plotH = H - m.top - m.bottom;
  const events = ['oneYear', 'fiftyYear'] as const;
  const values = result.sectors.flatMap((x) => [
    ...x.events.map((e) => e.waves.hm0),
    ...x.checks.flatMap((c) => (c.limit === null ? [] : [c.limit])),
  ]);
  const top = Math.max(0.1, ...values) * 1.18;
  const step = [0.05, 0.1, 0.2, 0.25, 0.5, 1].find((s) => top / s <= 6) ?? 2;
  const y = (v: number) => m.top + plotH - (v / top) * plotH;
  const f = (v: number) => v.toFixed(1);
  const out: string[] = [];
  for (let v = 0; v <= top + 1e-9; v += step) {
    out.push(`<line x1="${m.left}" x2="${W - m.right}" y1="${f(y(v))}" y2="${f(y(v))}" stroke="#e2e8f0"/>`);
    out.push(`<text x="${m.left - 5}" y="${f(y(v) + 3)}" font-size="9" text-anchor="end" fill="#64748b">${esc(height(v))}</text>`);
  }
  out.push(`<text x="4" y="${f(m.top + plotH / 2)}" font-size="9" fill="#334155" transform="rotate(-90 10 ${f(m.top + plotH / 2)})" text-anchor="middle">Hm0 (m)</text>`);
  const group = plotW / WAVE_SECTORS.length;
  const bw = Math.min(22, group / 3);
  WAVE_SECTORS.forEach((name, k) => {
    const cx = m.left + group * (k + 0.5);
    out.push(`<text x="${f(cx)}" y="${H - m.bottom + 16}" font-size="10.5" font-weight="600" text-anchor="middle" fill="#0f172a">${name}</text>`);
    const sector = result.sectors.find((x) => x.sector === k);
    if (!sector) {
      out.push(`<text x="${f(cx)}" y="${f(y(0) - 4)}" font-size="9" text-anchor="middle" fill="#94a3b8">–</text>`);
      return;
    }
    events.forEach((event, j) => {
      const e = sector.events.find((x) => x.event === event);
      if (!e) return;
      const checks = sector.checks.filter((c) => c.event === event);
      const status = checks.some((c) => c.ok === false) ? 'exceeds' : checks.some((c) => c.ok === true) ? 'ok' : 'unknown';
      const x0 = cx + (j === 0 ? -bw - 1 : 1);
      const v = e.waves.hm0;
      out.push(
        `<rect x="${f(x0)}" y="${f(y(v))}" width="${f(bw)}" height="${f(y(0) - y(v))}" fill="${BAR[status][j]}"><title>${esc(
          `${name}, ${t(`waveEvent.${event}`)}: ${height(v)} m`,
        )}</title></rect>`,
      );
      out.push(`<text x="${f(x0 + bw / 2)}" y="${f(y(v) - 3)}" font-size="8" text-anchor="middle" fill="#0f172a">${esc(height(v))}</text>`);
      const limits = checks.flatMap((c) => (c.limit === null ? [] : [c.limit]));
      if (limits.length > 0) {
        const lim = Math.min(...limits);
        out.push(`<line x1="${f(x0 - 3)}" x2="${f(x0 + bw + 3)}" y1="${f(y(lim))}" y2="${f(y(lim))}" stroke="#0f172a" stroke-width="2.2"/>`);
      }
    });
  });
  out.push(`<line x1="${m.left}" x2="${W - m.right}" y1="${f(y(0))}" y2="${f(y(0))}" stroke="#334155"/>`);
  // Legend.
  const legend: [string, string, string][] = [
    [BAR.exceeds[0], BAR.exceeds[1], t('waveChart.exceeds')],
    [BAR.ok[0], BAR.ok[1], t('waveChart.meets')],
    [BAR.unknown[0], BAR.unknown[1], t('waveChart.none')],
  ];
  let lx = m.left;
  out.push(`<text x="${lx}" y="15" font-size="9.5" fill="#334155">${esc(t('waveChart.pairs'))}</text>`);
  lx += 12 + t('waveChart.pairs').length * 4.9;
  legend.forEach(([light, dark, label]) => {
    out.push(`<rect x="${lx}" y="6" width="8" height="11" fill="${light}"/><rect x="${lx + 9}" y="6" width="8" height="11" fill="${dark}"/><text x="${lx + 21}" y="15" font-size="9.5" fill="#334155">${esc(label)}</text>`);
    lx += 30 + label.length * 4.9;
  });
  out.push(`<line x1="${lx}" x2="${lx + 16}" y1="11.5" y2="11.5" stroke="#0f172a" stroke-width="2.2"/><text x="${lx + 20}" y="15" font-size="9.5" fill="#334155">${esc(t('waveChart.limit'))}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 ${W} ${H}" role="img" aria-label="Wave heights per direction" data-testid="wave-height-chart">${out.join('')}</svg>`;
}

/** U37: the key figures of the screening as tiles: exceeding directions, highest waves, longest fetch. */
export function waveKeyFigures(result: WaveAssessment | null, language: Language, openSectors: readonly number[] = []): string {
  if (!result) return '';
  const t = (key: StringKey) => translate(language, key);
  const height = heightIn(language);
  const highest = (event: 'oneYear' | 'fiftyYear') =>
    result.sectors.reduce<{ v: number; k: number } | null>((best, x) => {
      const e = x.events.find((y) => y.event === event);
      return e && (!best || e.waves.hm0 > best.v) ? { v: e.waves.hm0, k: x.sector } : best;
    }, null);
  const one = highest('oneYear');
  const fifty = highest('fiftyYear');
  const longest = result.sectors.reduce<{ v: number; k: number } | null>((best, x) => (!best || x.fetch > best.v ? { v: x.fetch, k: x.sector } : best), null);
  const tile = (label: string, value: string, sub: string, bad = false) =>
    `<div class="kpi${bad ? ' bad' : ''}"><div class="l">${esc(label)}</div><div class="v">${esc(value)}</div><div class="s">${esc(sub)}</div></div>`;
  return `<div class="kpis">${[
    tile(t('waveKpi.exceeding'), `${formatCount(result.bad.length, language)} / ${formatCount(result.sectors.length, language)}`, result.bad.map((k) => WAVE_SECTORS[k]!).join(', ') || t('waves.ok'), result.bad.length > 0),
    tile(t('waveKpi.oneYear'), one ? `${height(one.v)} m` : '–', one ? WAVE_SECTORS[one.k]! : ''),
    tile(t('waveKpi.fiftyYear'), fifty ? `${height(fifty.v)} m` : '–', fifty ? WAVE_SECTORS[fifty.k]! : ''),
    tile(t('waveKpi.fetch'), longest ? `${openSectors.includes(longest.k) ? '≥ ' : ''}${formatLength(longest.v, language)} m` : '–', longest ? `${WAVE_SECTORS[longest.k]!}${openSectors.includes(longest.k) ? ` · ${t('autoFetch.open')}` : ''}` : ''),
  ].join('')}</div>`;
}

/** Status colours of the fetch figure, as in the wave window's table (red exceeds, green OK). */
const STATUS_FILL = { exceeds: '#dc2626', ok: '#059669', unknown: '#64748b' } as const;

/**
 * Fetch of each 45° sector as a wedge (radius ∝ fetch, colour = result of the sector) and, after
 * a map lookup, the 5° rays as a line. Null when no sector has a fetch.
 */
export function fetchFigureSvg(waves: WaveSettings, result: WaveAssessment | null, language: Language): string | null {
  const af = waves.autoFetch;
  const fetches = waves.sectors.map((x) => x.fetch);
  const max = Math.max(0, ...fetches, ...(af ? af.distances : []));
  if (!(max > 0)) return null;
  const size = 240;
  const c = size / 2;
  const radius = c - 24;
  const r = (m: number) => (m / max) * radius;
  const point = (bearing: number, rr: number) => {
    const a = (bearing * Math.PI) / 180;
    return [c + rr * Math.sin(a), c - rr * Math.cos(a)] as const;
  };
  const f = (x: number) => x.toFixed(1);
  const out: string[] = [];
  // Rings at round distances, at most four.
  const km = max / 1000;
  const step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50].find((s) => km / s <= 4) ?? 100;
  for (let d = step; d <= km + 1e-9; d += step) {
    const [x, y] = point(22.5, r(d * 1000));
    out.push(`<circle cx="${c}" cy="${c}" r="${f(r(d * 1000))}" fill="none" stroke="#e2e8f0" stroke-width="1"/>`);
    out.push(`<text x="${f(x + 2)}" y="${f(y - 2)}" font-size="9" fill="#64748b">${esc(`${formatLength(d, language)} km`)}</text>`);
  }
  ['N', 'E', 'S', 'W'].forEach((label, i) => {
    const [x, y] = point(i * 90, radius + 13);
    out.push(`<text x="${f(x)}" y="${f(y + 3)}" font-size="11" text-anchor="middle" fill="#334155">${label}</text>`);
  });
  fetches.forEach((fetch, k) => {
    if (!(fetch > 0)) return;
    const status = result?.sectors.find((x) => x.sector === k)?.status ?? 'unknown';
    const bearing = waveSectorBearing(k);
    const rr = r(fetch);
    const [ax, ay] = point(bearing - 21, rr);
    const [bx, by] = point(bearing + 21, rr);
    out.push(
      `<path d="M${c},${c} L${f(ax)},${f(ay)} A${f(rr)},${f(rr)} 0 0 1 ${f(bx)},${f(by)} Z" fill="${STATUS_FILL[status]}" fill-opacity="0.45" stroke="${STATUS_FILL[status]}" stroke-width="1"><title>${esc(
        `${WAVE_SECTORS[k]}: ${formatLength(fetch, language)} m`,
      )}</title></path>`,
    );
  });
  if (af && af.distances.length > 2) {
    const pts = af.distances.map((d, i) => point(i * af.stepDeg, r(d)).map(f).join(',')).join(' ');
    out.push(`<polygon points="${pts}" fill="none" stroke="#0369a1" stroke-width="1" stroke-dasharray="3 2"/>`);
  }
  out.push(`<circle cx="${c}" cy="${c}" r="2.5" fill="#0f172a"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Fetch per direction">${out.join('')}</svg>`;
}

export interface WaveReportInput {
  project: Project;
  /** Piers of the selected alternative; empty = no alternative (all headings are checked). */
  piers: readonly MainPier[];
  /** Name of the selected alternative, or null. */
  layoutName: string | null;
  /** Position of the site lookups and whether it was entered (else the centre of the site on the map). */
  position: { lat: number; lon: number } | null;
  positionEntered: boolean;
  /** The wind rose of the wave window as SVG markup, or null. */
  windRoseSvg: string | null;
  /** U37: the fetch rays on the map as a PNG data URL (waveMap.ts), or null. */
  mapImage?: string | null;
  /** U37: a close-up of the short fetches near the site, or null. */
  mapCloseUp?: string | null;
  language: Language;
  /** Date of the report, YYYY-MM-DD. */
  date: string;
}

/** U29: the wave screening as a report of its own, printable from the wave window. */
export function buildWaveReportHtml(input: WaveReportInput): string {
  const { project, piers, layoutName, position, positionEntered, windRoseSvg, language, date, mapImage = null, mapCloseUp = null } = input;
  const t = (key: StringKey) => translate(language, key);
  const { table } = tableHelpers(t);
  const len = (m: number) => formatLength(m, language);
  const ms = (x: number | null | undefined) => (x === null || x === undefined ? '–' : len(x));
  const w = project.waves;
  const result = assess(project, piers);
  const parts: string[] = [];

  // Title, what was studied, disclaimer and the result in one line.
  parts.push(`<h1>${esc(project.name || t('app.title'))}</h1>`);
  const where = position
    ? `${position.lat.toFixed(4)}, ${position.lon.toFixed(4)} (${t(positionEntered ? 'waveReport.positionEntered' : 'waveReport.positionSite')})`
    : t('waveReport.positionNone');
  parts.push(
    `<p class="meta">${esc(t('waveReport.title'))} · ${esc(t('report.date'))} ${esc(date)}${project.author ? ` · ${esc(t('report.author'))}: ${esc(project.author)}` : ''} · ${esc(t('waveReport.position'))}: ${esc(where)} · ${esc(t('report.alternative'))}: ${esc(layoutName ?? t('waveReport.noLayout'))}</p>`,
  );
  parts.push(`<div class="disclaimer">${esc(t('app.disclaimer'))}</div>`);
  if (!result) {
    parts.push(`<div class="summary">${esc(t('waves.enter'))}</div>`);
  } else {
    const bad = result.bad.map((k) => WAVE_SECTORS[k]!).join(', ');
    parts.push(
      `<div class="summary ${result.bad.length > 0 ? 'bad' : 'good'}"><strong>${esc(result.bad.length > 0 ? `${t('waves.bad')}: ${bad}` : t('waves.noneBad'))}</strong><br>${esc(
        t(`waveAdvice.${result.advice}`),
      )}</div>`,
    );
    const af0 = w.autoFetch;
    const open = af0 ? sectorFetches(af0.distances, af0.radius, af0.stepDeg).flatMap((x, k) => (x.open ? [k] : [])) : [];
    parts.push(waveKeyFigures(result, language, open));
  }

  // U37: the fetch rays on the map.
  if (mapImage) {
    parts.push(`<h2>${esc(t('waveReport.map'))}</h2>`);
    parts.push(`<img class="map wave" src="${mapImage}" alt="${esc(t('waveReport.mapAlt'))}" data-testid="wave-map">`);
    parts.push(`<p class="small">${esc(t('waveReport.mapCaption'))}</p>`);
    if (mapCloseUp) {
      parts.push(`<h3>${esc(t('waveReport.closeUp'))}</h3>`);
      parts.push(`<img class="map wave" src="${mapCloseUp}" alt="${esc(t('waveReport.closeUpAlt'))}" data-testid="wave-map-close">`);
      parts.push(`<p class="small">${esc(t('waveReport.closeUpCaption'))}</p>`);
    }
  }

  // U37: directions at a glance: the fetch per sector beside the wind rose.
  const rose = windRoseSvg && windRoseSvg.trimStart().startsWith('<svg') ? windRoseSvg : '';
  const glanceFetch = fetchFigureSvg(w, result, language);
  if (glanceFetch && rose) {
    parts.push(`<h2>${esc(t('waveReport.glance'))}</h2>`);
    parts.push(
      `<div class="pair"><figure>${glanceFetch}<figcaption>${esc(t('waveReport.fetchFigure'))}</figcaption></figure><figure>${rose}<figcaption>${esc(t('waveReport.roseCaption'))}</figcaption></figure></div>`,
    );
  }

  // Where the fetches and depths came from, with the fetch figure.
  parts.push(`<h2>${esc(t('waveReport.fetches'))}</h2>`);
  const figure = fetchFigureSvg(w, result, language);
  const af = w.autoFetch;
  const ad = w.autoDepth;
  const sources: string[] = [];
  if (af) {
    const open = sectorFetches(af.distances, af.radius, af.stepDeg).map((x) => x.open);
    sources.push(
      `<p>${esc(t('autoFetch.done'))} ${af.position.lat.toFixed(4)}, ${af.position.lon.toFixed(4)} (${esc(formatCount(af.radius / 1000, language))} km, ${esc(af.fetchedOn)})${
        open.some((x) => x) ? esc(` · ${WAVE_SECTORS.filter((_, k) => open[k]).join(', ')}: ${t('autoFetch.open')}`) : ''
      }.</p>`,
    );
    sources.push(`<p class="small">${esc(af.source)}</p>`);
  } else {
    sources.push(`<p>${esc(t('waveReport.fetchManual'))}</p>`);
  }
  sources.push(`<p>${esc(t('waves.fetchDepth'))}: ${esc(len(w.fetchDepth ?? project.anchoring.depth))}</p>`);
  if (ad) {
    sources.push(
      `<p>${esc(t('autoDepth.done'))} (${esc(ad.fetchedOn)}): ${esc(
        WAVE_SECTORS.map((name, k) => {
          const x = ad.sectors[k];
          return `${name} ${x ? `${len(x.depth)} m (${x.source === 'emodnet' ? 'EMODnet' : 'SYKE'})` : '–'}`;
        }).join(', '),
      )}</p>`,
    );
  }
  if (figure && !(glanceFetch && rose)) {
    parts.push(`<div class="figure">${figure}<div>${sources.join('')}<p class="small">${esc(t('waveReport.fetchFigure'))}</p></div></div>`);
  } else {
    parts.push(sources.join(''));
  }

  // The screening itself, shared with the layout report.
  const screening = waveScreeningParts(project, [...piers], language);
  if (screening.length > 0) parts.push(...screening);
  else parts.push(`<h2>${esc(t('waves.title'))}</h2><p>${esc(t('waves.enter'))}</p>`);

  // Wind climate: rose and extreme winds by direction, and the FMI station beside ERA5.
  parts.push(`<h2>${esc(t('waveReport.windClimate'))}</h2>`);
  const climate = w.climate;
  const station = w.stationClimate;
  if (!climate && !station) parts.push(`<p>${esc(t('waveReport.noClimate'))}</p>`);
  if (climate) {
    const pct = (x: number) => formatPercent(x, language);
    const highlight = new Set((result?.bad ?? []).map((k) => 2 * k));
    parts.push(`<h3>${esc(t('wind.title'))}</h3>`);
    parts.push(
      `<div class="figure">${glanceFetch && rose ? '' : rose}<div>${table(
        [t('wind.direction'), t('wind.share'), t('wind.oneYear'), t('wind.fiftyYear')],
        climate.sectors.map((s, k) => [esc(`${sectorBearing(k)}°`), esc(pct(s.rose.reduce((a, b) => a + b, 0))), esc(ms(s.oneYear)), esc(ms(s.fiftyYear))]),
        [1, 2, 3],
        (k) => (highlight.has(k) ? 'bad' : ''),
      )}<p class="small">${esc(t('wind.cell'))} ${climate.cell.lat.toFixed(2)}, ${climate.cell.lon.toFixed(2)} · ${climate.startYear}–${climate.endYear} · ${esc(formatCount(climate.hours, language))} h · ${esc(climate.fetchedOn)}</p></div></div>`,
    );
  }
  if (station) {
    parts.push(`<h3>${esc(t('station.title'))}</h3>`);
    parts.push(
      `<p class="small">${esc(station.source.split('; ').pop() ?? station.source)} · ${station.startYear}–${station.endYear} · ${esc(formatCount(station.hours, language))} h · ${esc(station.fetchedOn)}</p>`,
    );
    parts.push(
      table(
        [t('wind.direction'), t('station.era5'), t('station.fmi')],
        station.sectors.map((x, k) => [
          esc(`${sectorBearing(k)}°`),
          esc(climate ? `${ms(climate.sectors[k]?.oneYear)} / ${ms(climate.sectors[k]?.fiftyYear)}` : '–'),
          esc(`${ms(x.oneYear)} / ${ms(x.fiftyYear)}`),
        ]),
        [1, 2],
      ),
    );
    parts.push(`<p>${esc(t('station.choice'))}: ${esc(t(`station.choice.${w.climateChoice}`))}</p>`);
  }

  // How the fetches and depths were looked up (the wave and wind methods are in the sections above).
  if (af || ad) {
    parts.push(`<h2>${esc(t('waveReport.methods'))}</h2>`);
    if (af) parts.push(`<p class="small">${esc(t('autoFetch.note'))}</p>`);
    if (ad) parts.push(`<p class="small">${esc(t('autoDepth.note'))} ${esc(DEPTH_SOURCES.emodnet)}; ${esc(DEPTH_SOURCES.syke)}.</p>`);
  }

  return printDocument(language, `${project.name || t('app.title')} – ${t('waveReport.title')}`, parts.join('\n'));
}
