import PizZip from 'pizzip';

interface TemplateFiles {
  readonly fileName: string;
  readonly docx: Buffer;
  readonly tagMap: unknown;
}

/** `probation.template.docx` gives `probation.zip`, with that file and `probation.map.json` in it. */
export function zipTemplate({ fileName, docx, tagMap }: TemplateFiles): {
  readonly fileName: string;
  readonly content: Buffer;
} {
  const name = fileName.replace(/(\.template)?\.docx$/i, '');
  const zip = new PizZip();
  zip.file(fileName, docx);
  zip.file(`${name}.map.json`, JSON.stringify(tagMap, null, 2));
  return {
    fileName: `${name}.zip`,
    content: zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }),
  };
}
