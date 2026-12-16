import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_LANGUAGE, LANGUAGES, TRANSLATION_MODULES } from './translation-loader';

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

const OTHER_FILES = LANGUAGES.filter((language) => language !== DEFAULT_LANGUAGE).flatMap(
  (language) => TRANSLATION_MODULES.map((module) => [language, module] as const),
);

describe('translation files', () => {
  describe('given the translation files in assets/i18n', () => {
    it.each(LANGUAGES)(
      'when the %s files are listed, then there is one per loaded module',
      (language) => {
        const files = readdirSync(join(I18N_DIR, language)).sort();

        expect(files).toEqual(TRANSLATION_MODULES.map((module) => `${module}.json`).sort());
      },
    );

    it.each(OTHER_FILES)(
      `when %s/%s.json is read, then it has the keys of the ${DEFAULT_LANGUAGE} file`,
      (language, module) => {
        const keys = readKeys(language, module);

        expect(keys).toEqual(readKeys(DEFAULT_LANGUAGE, module));
      },
    );
  });
});
