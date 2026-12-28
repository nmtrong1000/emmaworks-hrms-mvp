// Types shared by the checks and the filling.

export type Paragraph = {
  readonly id: string;
  readonly text: string;
};

// One blank that carries the tag, in docxtemplater visit order (headers, body, footers).
export type TagOccurrence = {
  readonly originalText: string;
  readonly spaceBefore: boolean;
};

export type TagEntry = {
  readonly key: string;
  readonly occurrences: readonly TagOccurrence[];
};

export type TagMap = {
  readonly version: 1;
  readonly tags: Readonly<Record<string, TagEntry>>;
};
