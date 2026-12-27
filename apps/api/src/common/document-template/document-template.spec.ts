import PizZip from 'pizzip';
import type { FieldCatalog, FillData } from './fields';
import { fillTemplate } from './fill/fill';
import { loadTemplate } from './template/load';

const FIELDS = {
  'paper.number': { type: 'text' },
  'paper.notes': { type: 'text' },
  'paper.amount': { type: 'money' },
  'paper.amount_words': { type: 'money_words', source: 'paper.amount' },
  'person.gender': { type: 'gender' },
  'person.salutation': { type: 'salutation', source: 'person.gender' },
  'leave.from': { type: 'date' },
  'leave.from_day': { type: 'date_day', source: 'leave.from' },
  'leave.from_month': { type: 'date_month', source: 'leave.from' },
  'leave.from_year': { type: 'date_year', source: 'leave.from' },
} as const satisfies FieldCatalog;

type Data = FillData<typeof FIELDS>;

const NAMESPACE = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';

function buildZip(lines: readonly string[], extra: Readonly<Record<string, string>> = {}): PizZip {
  const zip = new PizZip();
  const paragraphs = lines.map((line) => `<w:p><w:r><w:t>${line}</w:t></w:r></w:p>`).join('');
  zip.file(
    '[Content_Types].xml',
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${TYPE}"/></Types>`,
  );
  zip.file(
    'word/document.xml',
    `<w:document ${NAMESPACE}><w:body>${paragraphs}</w:body></w:document>`,
  );
  for (const [name, content] of Object.entries(extra)) {
    zip.file(name, content);
  }
  return zip;
}

function build(...args: Parameters<typeof buildZip>): Uint8Array {
  return buildZip(...args).generate({ type: 'uint8array' });
}

/** Each place is the dots it replaced; a place that starts with a space gets one before its value. */
function mapTags(places: Readonly<Record<string, readonly string[]>>) {
  const tags = Object.entries(places).map(([key, dots]) => [
    key.replaceAll('.', '__'),
    {
      key,
      occurrences: dots.map((text) => ({
        originalText: text.trim(),
        spaceBefore: text.startsWith(' '),
      })),
    },
  ]);
  return { version: 1, tags: Object.fromEntries(tags) };
}

function fill(line: string, places: Parameters<typeof mapTags>[0], data: Data): string {
  const template = loadTemplate({
    docx: build([line]),
    tagMap: mapTags(places),
    catalog: FIELDS,
  });
  const { docx } = fillTemplate({ template, data });
  const xml = new PizZip(docx).file('word/document.xml')?.asText() ?? '';
  return xml.replace(/<w:br\/>/g, '\n').replace(/<[^>]+>/g, '');
}

describe('fillTemplate', () => {
  describe('given a form with three blanks for the start date', () => {
    const line =
      'Từ ngày @{{leave__from_day}} tháng @{{leave__from_month}} năm @{{leave__from_year}}';
    const places = {
      'leave.from_day': ['…1'],
      'leave.from_month': ['…2'],
      'leave.from_year': ['…3'],
    };

    it('when the date is there, then each blank gets its part', () => {
      const text = fill(line, places, { 'leave.from': '2027-07-01' });

      expect(text).toBe('Từ ngày 01 tháng 07 năm 2027');
    });

    it('when the date is missing, then each blank keeps its dots', () => {
      expect(fill(line, places, {})).toBe('Từ ngày …1 tháng …2 năm …3');
    });
  });

  describe('given a tag stands in two places', () => {
    const line = 'Số:@{{paper__number}}, số @{{paper__number}}';

    it('when it has a value, then only the place that asks for a space gets one', () => {
      const text = fill(line, { 'paper.number': [' ……', '__'] }, { 'paper.number': '001' });

      expect(text).toBe('Số: 001, số 001');
    });

    it('when it has none, then each place keeps its own dots', () => {
      expect(fill(line, { 'paper.number': [' ……', '__'] }, {})).toBe('Số:……, số __');
    });
  });

  describe('given one tag for one field', () => {
    it.each<[string, Data, string]>([
      ['person.gender', { 'person.gender': 'female' }, 'Nữ'],
      ['person.salutation', { 'person.gender': 'female' }, 'Bà'],
      ['paper.amount', { 'paper.amount': 12000000 }, '12.000.000'],
      ['paper.amount_words', { 'paper.amount': 12000000 }, 'Mười hai triệu đồng'],
      ['paper.notes', { 'paper.notes': 'Ăn trưa\nXăng xe' }, 'Ăn trưa\nXăng xe'],
      ['paper.notes', { 'paper.notes': '' }, '……'],
      ['paper.notes', { 'paper.notes': '@{{paper__number}}' }, '@{{paper__number}}'],
    ])('when %s is filled with %j, then it reads “%s”', (key, data, text) => {
      expect(fill(`@{{${key.replaceAll('.', '__')}}}`, { [key]: ['……'] }, data)).toBe(text);
    });

    it('when a value has the wrong type, then the error names the field and not the value', () => {
      const data: Data = { 'paper.amount': 'mười hai' };

      const act = () => fill('@{{paper__amount}}', { 'paper.amount': ['…'] }, data);

      expect(act).toThrow('FILL_WRONG_TYPE');
      expect(act).not.toThrow('mười hai');
    });
  });
});

describe('loadTemplate', () => {
  const tagMap = mapTags({ 'paper.number': ['……'] });
  const lines = ['Số @{{paper__number}}'];

  describe('given a tag map with the contract number', () => {
    it.each<[string, Uint8Array, string]>([
      ['an old .doc', Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1), 'OLD_FORMAT'],
      ['a PDF', new TextEncoder().encode('%PDF-1.7'), 'DOCX_NOT_ZIP'],
      ['a cut zip', build(lines).slice(0, 60), 'DOCX_CORRUPT_ZIP'],
      ['a file with macros', build(lines, { 'word/vbaProject.bin': 'x' }), 'DOCX_MACRO'],
      ['a file without the tag', build(['Số']), 'LOAD_MAP_TAG_NOT_IN_DOCX'],
      ['a file with another tag', build([...lines, '@{{x}}']), 'LOAD_DOCX_TAG_NOT_IN_MAP'],
      ['a loop', build([...lines, '@{{#x}}@{{/x}}']), 'LOAD_DOCX_TAG_NOT_IN_MAP'],
      ['the tag twice', build([...lines, ...lines]), 'LOAD_OCCURRENCE_COUNT_MISMATCH'],
      ['an open tag', build([...lines, '@{{x']), 'LOAD_UNCLOSED_TAG'],
      [
        'a tag in a footnote',
        build(lines, {
          'word/footnotes.xml': `<w:footnotes ${NAMESPACE}><w:p><w:r><w:t>@{{x}}</w:t></w:r></w:p></w:footnotes>`,
        }),
        'LOAD_DELIMITER_OUTSIDE_BODY',
      ],
    ])('when the Word file is %s, then it is refused', (_what, docx, reason) => {
      expect(() => loadTemplate({ docx, tagMap, catalog: FIELDS })).toThrow(reason);
    });
  });

  describe('given the right Word file', () => {
    it.each<[string, unknown, string]>([
      ['is not one of the tool', { fields: [] }, 'LOAD_TAG_MAP_WRONG_SHAPE'],
      ['is null', null, 'LOAD_TAG_MAP_WRONG_SHAPE'],
      ['has another version', { ...tagMap, version: 2 }, 'LOAD_TAG_MAP_WRONG_SHAPE'],
      ['has something more', { ...tagMap, extra: true }, 'LOAD_TAG_MAP_WRONG_SHAPE'],
      ['has a list of tags', { version: 1, tags: [] }, 'LOAD_TAG_MAP_WRONG_SHAPE'],
      ['has a tag with no place', mapTags({ 'paper.number': [] }), 'LOAD_TAG_MAP_WRONG_SHAPE'],
      ['has a place with no dots', mapTags({ 'paper.number': [''] }), 'LOAD_TAG_MAP_WRONG_SHAPE'],
      ['has a field of no catalog', mapTags({ 'employee.x': ['…'] }), 'LOAD_TAG_MAP_WRONG_SHAPE'],
      [
        'has a tag under another name',
        {
          version: 1,
          tags: {
            other: {
              key: 'paper.number',
              occurrences: [{ originalText: '……', spaceBefore: false }],
            },
          },
        },
        'LOAD_TAG_NAME_MISMATCH',
      ],
    ])('when the tag map %s, then it is refused', (_what, wrong, reason) => {
      const act = () => loadTemplate({ docx: build(lines), tagMap: wrong, catalog: FIELDS });

      expect(act).toThrow(reason);
    });
  });
});
