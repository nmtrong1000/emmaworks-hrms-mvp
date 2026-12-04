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
  it('has the same keys in vi and en (docs/conventions/I18N.md)', () => {
    expect(listKeys(vi).sort()).toEqual(listKeys(en).sort());
  });

  it('fills in named parameters', () => {
    expect(translate('VI', 'email.invitation.expiry', { days: 7 })).toContain('hết hạn sau 7 ngày');
  });

  it('refuses a missing key', () => {
    expect(() => translate('EN', 'email.unknown')).toThrow('email.unknown');
  });
});
