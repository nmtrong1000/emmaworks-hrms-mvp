import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_LANGUAGE, LANGUAGES, TRANSLATION_MODULES } from './translation-loader';

/** apps/web/src/assets/i18n */
const I18N_DIR = join(__dirname, '../../../assets/i18n');

function listKeys(node: unknown, prefix = ''): string[] {
  if (typeof node !== 'object' || node === null) {
    return [prefix];
  }
  return Object.entries(node).flatMap(([key, value]) =>
    listKeys(value, prefix === '' ? key : `${prefix}.${key}`),
  );
}

function readKeys(language: string, module: string): string[] {
  const file = readFileSync(join(I18N_DIR, language, `${module}.json`), 'utf8');
  return listKeys(JSON.parse(file)).sort();
}

describe('translation files (docs/conventions/I18N.md)', () => {
  it.each(LANGUAGES)('%s has exactly one file per loaded module', (language) => {
    const files = readdirSync(join(I18N_DIR, language)).sort();
    expect(files).toEqual(TRANSLATION_MODULES.map((module) => `${module}.json`).sort());
  });

  const otherLanguages = LANGUAGES.filter((language) => language !== DEFAULT_LANGUAGE);
  describe.each(otherLanguages)(`${DEFAULT_LANGUAGE} and %s`, (language) => {
    it.each(TRANSLATION_MODULES)('have the same keys in %s.json', (module) => {
      expect(readKeys(language, module)).toEqual(readKeys(DEFAULT_LANGUAGE, module));
    });
  });
});
