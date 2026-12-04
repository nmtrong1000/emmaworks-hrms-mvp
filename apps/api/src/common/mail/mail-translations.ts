import en from './i18n/en.json';
import vi from './i18n/vi.json';

export type MailLanguage = 'VI' | 'EN';

const TRANSLATIONS: Readonly<Record<MailLanguage, unknown>> = { VI: vi, EN: en };

/** The text of a key such as `email.invitation.subject`, with `{name}` parameters filled in. */
export function translate(
  language: MailLanguage,
  key: string,
  parameters: Readonly<Record<string, string | number>> = {},
): string {
  let node: unknown = TRANSLATIONS[language];
  for (const part of key.split('.')) {
    node = typeof node === 'object' && node !== null ? Reflect.get(node, part) : undefined;
  }
  if (typeof node !== 'string') {
    throw new Error(`Missing email translation ${key}`);
  }
  return node.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in parameters ? String(parameters[name]) : match,
  );
}
