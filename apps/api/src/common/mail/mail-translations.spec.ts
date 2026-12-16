import en from './i18n/en.json';
import vi from './i18n/vi.json';
import { translate } from './mail-translations';

function listKeys(node: unknown, prefix = ''): string[] {
  if (typeof node !== 'object' || node === null) {
    return [prefix];
  }
  return Object.entries(node).flatMap(([key, value]) =>
    listKeys(value, prefix === '' ? key : `${prefix}.${key}`),
  );
}

describe('email translations', () => {
  describe('given the vi and en email texts', () => {
    it('when the vi and en files are read, then they have the same keys', () => {
      const keys = listKeys(vi).sort();

      expect(keys).toEqual(listKeys(en).sort());
    });

    it('when a text has a named parameter, then it is filled', () => {
      const text = translate('VI', 'email.invitation.expiry', { days: 7 });

      expect(text).toContain('hết hạn sau 7 ngày');
    });

    it('when a key is missing, then it is refused', () => {
      const translateMissing = () => translate('EN', 'email.unknown');

      expect(translateMissing).toThrow('email.unknown');
    });
  });
});
