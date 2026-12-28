import {
  DOMParser,
  type Document as XmlDocument,
  type Element as XmlElement,
  type Node as XmlNode,
} from '@xmldom/xmldom';
import type { Paragraph } from '@api/common/document-template/types';
import { type DocxPackage, listHeaderFooterParts, openDocx } from './open-docx';

// Paragraph ids are "<part>:<index>", for example "document:3" or "header1:0".
// The index counts every w:p in the part in document order, including empty ones and
// the Fallback copy of a text box. So an id does not change when text is edited elsewhere.
// Only the Choice copy of a text box is listed, so each text box paragraph appears once.

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const MC_NS = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
const ELEMENT_NODE = 1;

function isElement(node: XmlNode): node is XmlElement {
  return node.nodeType === ELEMENT_NODE;
}

function isW(node: XmlNode, localName: string): boolean {
  return isElement(node) && node.namespaceURI === W_NS && node.localName === localName;
}

export function isInFallback(node: XmlNode): boolean {
  let current: XmlNode | null = node.parentNode;
  while (current !== null) {
    if (isElement(current) && current.namespaceURI === MC_NS && current.localName === 'Fallback') {
      return true;
    }
    current = current.parentNode;
  }
  return false;
}

// One piece of paragraph text: a w:t (node set) or a w:tab / w:br (node undefined, "\t" or "\n").
export type TextPiece = {
  readonly text: string;
  readonly node: XmlElement | undefined;
};

// Elements that can wrap runs (w:r) in a paragraph. Their children are read.
const RUN_CONTAINERS: ReadonlySet<string> = new Set([
  'hyperlink',
  'smartTag',
  'ins',
  'fldSimple',
  'sdt',
  'sdtContent',
]);

// Text of one w:r: w:t, w:tab and w:br only. rPr and other run children are skipped.
function runPieces(run: XmlElement): readonly TextPiece[] {
  return Array.from(run.childNodes).flatMap((child): readonly TextPiece[] => {
    if (!isElement(child)) return [];
    if (isW(child, 't')) return [{ text: child.textContent ?? '', node: child }];
    if (isW(child, 'tab')) return [{ text: '\t', node: undefined }];
    if (isW(child, 'br')) return [{ text: '\n', node: undefined }];
    return [];
  });
}

// Text pieces of one paragraph in document order. Only runs count, so a w:tab in w:pPr/w:tabs
// (a tab stop) or w:rPr is never text. w:del is skipped. A nested w:p (text box content) is
// skipped too: it has its own id.
export function paragraphPieces(node: XmlNode): readonly TextPiece[] {
  return Array.from(node.childNodes).flatMap((child): readonly TextPiece[] => {
    if (!isElement(child)) return [];
    if (isW(child, 'r')) return runPieces(child);
    if (child.namespaceURI === W_NS && RUN_CONTAINERS.has(child.localName ?? '')) {
      return paragraphPieces(child);
    }
    return [];
  });
}

function paragraphText(node: XmlNode): string {
  return paragraphPieces(node)
    .map((piece) => piece.text)
    .join('');
}

// Splits "<part>:<index>" (for example "header1:0") into the part name and the w:p index.
export function parseParagraphId(
  id: string,
): { readonly partName: string; readonly index: number } | undefined {
  const match = /^(?<prefix>[A-Za-z0-9]+):(?<index>\d+)$/.exec(id);
  if (match?.groups === undefined) return undefined;
  return {
    partName: `word/${match.groups['prefix']}.xml`,
    index: Number(match.groups['index']),
  };
}

// Every w:p in the part in document order, including empty ones and the Fallback copies.
// The index of a paragraph in this list is the number in its id.
export function paragraphNodes(dom: XmlDocument): readonly XmlElement[] {
  return Array.from(dom.getElementsByTagNameNS(W_NS, 'p'));
}

function partParagraphs(partName: string, xml: string): readonly Paragraph[] {
  const dom = new DOMParser().parseFromString(xml, 'text/xml');
  const prefix = partName.replace(/^word\//, '').replace(/\.xml$/, '');
  const all = paragraphNodes(dom);
  // Empty paragraphs are dropped from the output, but their index is kept.
  return all.flatMap((paragraph, index) => {
    if (isInFallback(paragraph)) return [];
    const text = paragraphText(paragraph);
    return text === '' ? [] : [{ id: `${prefix}:${index}`, text }];
  });
}

export function listParagraphs(input: DocxPackage | Uint8Array): readonly Paragraph[] {
  const pkg = input instanceof Uint8Array ? openDocx(input) : input;
  const parts = ['word/document.xml', ...listHeaderFooterParts(pkg)];
  return parts.flatMap((partName) => {
    const xml = pkg.readPart(partName);
    return xml === undefined ? [] : partParagraphs(partName, xml);
  });
}

// Text of every w:p in one part's XML, Fallback copies included (a text box has two).
export function paragraphTexts(xml: string): readonly string[] {
  const dom = new DOMParser().parseFromString(xml, 'text/xml');
  return paragraphNodes(dom).map((node) => paragraphText(node));
}

// Every word/*.xml part: body, headers, footers, footnotes, endnotes, comments and others.
export function listWordXmlParts(pkg: DocxPackage): readonly string[] {
  return pkg.listParts().filter((name) => /^word\/.*\.xml$/.test(name));
}
