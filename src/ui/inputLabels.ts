import type { StringKey } from '../i18n';

/** Proposal B11: the label of a changed input as `changedInputs` names it (site.<key>, params.<key>, …). */
const LABELS: Record<string, StringKey> = {
  'site.water': 'site.water',
  'site.shoreline': 'site.shoreline',
  'site.shorelines': 'inputs.shorelines',
  'site.entrance': 'site.entrance',
  'site.obstacles': 'layer.obstacles',
  'site.zones': 'layer.zones',
  'site.accessPontoons': 'inputs.accessPontoons',
  'site.breakwaters': 'inputs.breakwaters',
  boatClasses: 'section.boats',
  depth: 'anchoring.depth',
  'params.waterDepth': 'inputs.waterDepth',
  'params.berthTarget': 'objective.targetBerths',
};

/** The UI label of a changed input; a parameter without its own entry uses its field label. */
export function inputLabel(key: string, t: (key: StringKey) => string, has: (key: string) => key is StringKey): string {
  const own = LABELS[key];
  if (own) return t(own);
  const param = `param.${key.replace(/^params\./, '')}`;
  return has(param) ? t(param) : key;
}

/** At most `max` labels; the rest as "n more". */
export function changedList(labels: string[], more: (n: number) => string, max = 4): string {
  return labels.length <= max ? labels.join(', ') : `${labels.slice(0, max - 1).join(', ')}, ${more(labels.length - max + 1)}`;
}
