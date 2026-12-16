import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type MailLanguage, translate } from './mail-translations';

export const MAIL_TEMPLATES = [
  'invitation',
  'profile-change-submitted',
  'profile-change-approved',
  'profile-change-rejected',
  'missing-checkout-reminder',
  'leave-submitted',
  'leave-approved',
  'leave-rejected',
] as const;
export type MailTemplate = (typeof MAIL_TEMPLATES)[number];

export interface RenderedMail {
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

// Next to this file in src/ and dist/; the Lambda build copies them next to index.js.
const TEMPLATE_FOLDER = join(__dirname, 'templates');
// `{{name}}`, also as `{{ name }}`, which is how Prettier formats it in HTML.
const PLACEHOLDER = /\{\{\s*(\w+)\s*\}\}/g;
const HTML_COMMENT = /<!--[\s\S]*?-->\s*/g;

const cache = new Map<string, string>();

function toKeyPart(template: MailTemplate): string {
  return template.replace(/-(\w)/g, (_match, letter: string) => letter.toUpperCase());
}

function readTemplate(file: string): string {
  let template = cache.get(file);
  if (template === undefined) {
    template = readFileSync(join(TEMPLATE_FOLDER, file), 'utf8');
    cache.set(file, template);
  }
  return template;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderMail(
  template: MailTemplate,
  language: MailLanguage,
  values: Readonly<Record<string, string | number>>,
): RenderedMail {
  const resolve = (name: string): string => {
    if (name in values) {
      return String(values[name]);
    }
    if (name === 'lang') {
      return language.toLowerCase();
    }
    if (name === 'footer') {
      return translate(language, 'email.common.footer');
    }
    return translate(language, `email.${toKeyPart(template)}.${name}`, values);
  };
  return {
    subject: resolve('subject'),
    html: readTemplate(`${template}.html`)
      .replace(HTML_COMMENT, '')
      .replace(PLACEHOLDER, (_match, name: string) => escapeHtml(resolve(name))),
    text: readTemplate(`${template}.txt`).replace(PLACEHOLDER, (_match, name: string) =>
      resolve(name),
    ),
  };
}

export function listPlaceholders(file: string): string[] {
  const names = [...readTemplate(file).replace(HTML_COMMENT, '').matchAll(PLACEHOLDER)].map(
    (match) => match[1],
  );
  return [...new Set(names)].sort();
}
