import { en, type StringKey } from './en';

/**
 * The UI and the reports are in English only: the Finnish translation was removed (owner,
 * 2026-12-21, D83). `Language` stays as the parameter of the formatters and report builders.
 */
export type Language = 'en';
export type { StringKey };

/** Look up a UI string. */
export function translate(_language: Language, key: StringKey): string {
  return en[key];
}
