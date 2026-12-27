// What a kind of document can be filled with. The caller gives the list, so this code knows no
// document of its own.

export type FieldType =
  | 'text'
  | 'date'
  | 'date_day'
  | 'date_month'
  | 'date_year'
  | 'gender'
  | 'money'
  | 'salutation'
  | 'money_words';

// A field with a source is worked out from that field, such as the day of a date.
export type FieldDefinition = {
  readonly type: FieldType;
  readonly source?: string;
};

export type FieldCatalog = Readonly<Record<string, FieldDefinition>>;

// Gender values are strings ("male" or "female"), so they need no own literals here.
export type FillValue = string | number;

type PlainKey<Catalog extends FieldCatalog> = {
  [Key in keyof Catalog]: Catalog[Key] extends { readonly source: string } ? never : Key;
}[keyof Catalog];

// A value for each field that is not worked out from another one. undefined means missing.
export type FieldValues<Catalog extends FieldCatalog> = Readonly<
  Record<PlainKey<Catalog>, FillValue | undefined>
>;

export type FillData<Catalog extends FieldCatalog> = Partial<FieldValues<Catalog>>;

// docxtemplater reads a "." in a tag as a nested path (a.b looks up data.a.b). FillData is flat and
// keyed by field, so the tag uses "__" instead (for example {employee__full_name}).
export function toTagName(key: string): string {
  return key.replaceAll('.', '__');
}
