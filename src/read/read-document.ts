import type { PDFDocument } from '@ralfstx/pdf-core';

import type { FileRelationShip } from '../api/document.ts';
import type { BoxEdges, Size } from '../box.ts';
import { parseEdges } from '../box.ts';
import type { Obj } from '../util/types.ts';
import {
  dynamic,
  optional,
  readAs,
  readObject,
  required,
  typeError,
  types,
} from '../util/types.ts';
import type { Block, TextAttrs } from './read-block.ts';
import { readBlock, readInheritableAttrs } from './read-block.ts';
import { parseOrientation, readPageSize } from './read-page-size.ts';

export type DocumentDefinition = {
  pageSize?: Size;
  pageOrientation?: 'portrait' | 'landscape';
  language?: string;
  info?: Metadata;
  defaultStyle?: TextAttrs;
  dev?: { guides?: boolean };
  margin?: (info: PageInfo) => BoxEdges;
  header?: (info: PageInfo) => Block | undefined;
  footer?: (info: PageInfo) => Block | undefined;
  background?: (info: PageInfo) => Block | undefined;
  foreground?: (info: PageInfo) => Block | undefined;
  content: Block[];
  customData?: Record<string, string | Uint8Array>;
  embeddedFiles?: {
    content: Uint8Array;
    fileName: string;
    mimeType: string;
    description?: string;
    creationDate?: Date;
    modificationDate?: Date;
    relationship?: FileRelationShip;
  }[];
  outputIntents?: {
    subtype: string;
    outputConditionIdentifier: string;
    iccProfile: Uint8Array;
    outputCondition?: string;
    registryName?: string;
    info?: string;
  }[];
  xmpFragments?: {
    namespaceUri: string;
    prefix: string;
    unsafeInnerXML: string;
  }[];
  onRenderDocument?: (pdfDoc: PDFDocument) => void | Promise<void>;
};

export type Metadata = {
  title?: string;
  subject?: string;
  keywords?: string[];
  author?: string;
  creationDate?: Date;
  creator?: string;
  producer?: string;
  custom?: Record<string, string>;
};

export type PageInfo = {
  pageSize: { width: number; height: number };
  pageNumber: number;
  pageCount?: number;
};

export function readDocumentDefinition(input: unknown): DocumentDefinition {
  const def1 = readObject(input, {
    pageSize: optional(readPageSize),
    pageOrientation: optional(parseOrientation),
    language: optional(types.string({ pattern: /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{1,8})*$/ })),
    info: optional(readInfo),
    defaultStyle: optional(readInheritableAttrs),
    dev: optional(types.object({ guides: optional(types.boolean()) })),
    customData: optional(readCustomData),
    embeddedFiles: optional(types.array(readEmbeddedFiles)),
    outputIntents: optional(types.array(readOutputIntent)),
    xmpFragments: optional(types.array(readXmpFragment)),
    onRenderDocument: optional(),
  });
  if (def1.language && !def1.defaultStyle?.language) {
    def1.defaultStyle = { ...def1.defaultStyle, language: def1.language };
  }
  const tBlock = (block: unknown) => readBlock(block, def1.defaultStyle);
  const def2 = readObject(input, {
    margin: optional(dynamic(parseEdges)),
    // A function may return undefined to leave out the block on a page.
    header: optional(dynamic(optional(tBlock))),
    footer: optional(dynamic(optional(tBlock))),
    background: optional(dynamic(optional(tBlock))),
    foreground: optional(dynamic(optional(tBlock))),
    content: required(types.array(tBlock)),
  });
  return { ...def1, ...def2 } as DocumentDefinition;
}

function readInfo(input: unknown): Metadata {
  const properties = {
    title: optional(types.string()),
    subject: optional(types.string()),
    keywords: optional(types.array(types.string())),
    author: optional(types.string()),
    creationDate: optional(types.date()),
    creator: optional(types.string()),
    producer: optional(types.string()),
  };
  const obj = readObject(input, properties);
  const custom = Object.fromEntries(
    Object.entries(input as Obj)
      .filter(([key]) => !(key in properties))
      .map(([key, value]) => [key, readAs(value, key, types.string())]),
  );
  return Object.keys(custom).length ? { ...obj, custom } : obj;
}

function readCustomData(input: unknown) {
  const readValue = (input: unknown) => {
    if (typeof input === 'string') return input;
    if (typeof input === 'object' && input instanceof Uint8Array) return input;
    throw typeError('string or Uint8Array', input);
  };
  return Object.fromEntries(
    Object.entries(readObject(input)).map(([key, value]) => [key, readAs(value, key, readValue)]),
  );
}

/**
 * From the PDF-A3 specification, section **3.1. Requirements -
 * General**. See:
 * https://www.pdfa.org/wp-content/uploads/2018/10/PDF20_AN002-AF.pdf
 */
const readFileRelationship = types.string({
  enum: [
    'Source',
    'Data',
    'Alternative',
    'Supplement',
    'EncryptedPayload',
    'FormData',
    'Schema',
    'Unspecified',
  ],
});

function readEmbeddedFiles(input: unknown) {
  return readObject(input, {
    content: required(readData),
    fileName: required(types.string()),
    mimeType: required(types.string()),
    description: optional(types.string()),
    creationDate: optional(types.date()),
    modificationDate: optional(types.date()),
    relationship: optional(readFileRelationship),
  });
}

function readData(input: unknown): Uint8Array {
  if (input instanceof Uint8Array) return input;
  throw typeError('Uint8Array', input);
}

function readOutputIntent(input: unknown) {
  const intent = readObject(input, {
    subtype: required(types.string()),
    outputConditionIdentifier: required(types.string()),
    iccProfile: required(readIccProfile),
    outputCondition: optional(types.string()),
    registryName: optional(types.string()),
    info: optional(types.string()),
  });
  return intent;
}

function readIccProfile(input: unknown): Uint8Array {
  if (!(input instanceof Uint8Array)) {
    throw typeError('Uint8Array', input);
  }
  if (input.length < 128) {
    throw new TypeError('ICC profile is too short');
  }
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  const signature = String.fromCharCode(
    view.getUint8(36),
    view.getUint8(37),
    view.getUint8(38),
    view.getUint8(39),
  );
  if (signature !== 'acsp') {
    throw new TypeError(`Invalid ICC profile: expected signature 'acsp', got '${signature}'`);
  }
  const colorSpace = String.fromCharCode(
    view.getUint8(16),
    view.getUint8(17),
    view.getUint8(18),
    view.getUint8(19),
  );
  if (!['RGB ', 'CMYK', 'GRAY'].includes(colorSpace)) {
    throw new TypeError(
      `Unsupported ICC profile color space '${colorSpace.trim()}', expected RGB, CMYK, or GRAY`,
    );
  }
  return input;
}

function readXmpFragment(input: unknown) {
  return readObject(input, {
    namespaceUri: required(types.string()),
    prefix: required(types.string()),
    unsafeInnerXML: required(types.string()),
  });
}
