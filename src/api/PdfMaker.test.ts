import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { TextBlock } from './layout.ts';
import { PdfMaker } from './PdfMaker.ts';

describe('registerFont', () => {
  let robotoRegular: Uint8Array;
  let robotoLightItalic: Uint8Array;
  let sourceSans: Uint8Array;

  beforeAll(async () => {
    const fontDir = join(__dirname, '../test/resources/fonts');
    robotoRegular = await readFile(join(fontDir, 'roboto/Roboto-Regular.ttf'));
    robotoLightItalic = await readFile(join(fontDir, 'roboto/Roboto-LightItalic.ttf'));
    sourceSans = await readFile(join(fontDir, 'source-sans/SourceSans3-Regular.otf'));
  });

  it('reads family, style, and weight from the font', async () => {
    const pdfMaker = new PdfMaker();
    pdfMaker.registerFont(robotoRegular);
    pdfMaker.registerFont(robotoLightItalic);
    pdfMaker.registerFont(sourceSans);

    const regular = { text: 'foo', fontFamily: 'Roboto' };
    const lightItalic = { ...regular, fontStyle: 'italic', fontWeight: 300 } as const;
    const sans = { text: 'foo', fontFamily: 'Source Sans 3' };

    expect(await getEmbeddedFonts(pdfMaker, regular)).toEqual(['Roboto-Regular']);
    expect(await getEmbeddedFonts(pdfMaker, lightItalic)).toEqual(['Roboto-LightItalic']);
    expect(await getEmbeddedFonts(pdfMaker, sans)).toEqual(['SourceSans3-Regular']);
  });

  it('embeds a subset of fonts with TrueType outlines', async () => {
    const pdfMaker = new PdfMaker();
    pdfMaker.registerFont(robotoRegular);

    const pdf = await pdfMaker.makePdf({ content: [{ text: 'foo' }] });

    const objects = extractObjects(pdf);
    expect(getFontNames(objects)).toEqual(['Roboto-Regular']);
    expect(objects).toMatch(/\/Subtype\s*\/CIDFontType2\b/);
    expect(pdf.length).toBeLessThan(robotoRegular.length / 10);
  });

  it('embeds a subset of fonts with CFF outlines', async () => {
    const pdfMaker = new PdfMaker();
    pdfMaker.registerFont(sourceSans);

    const pdf = await pdfMaker.makePdf({ content: [{ text: 'foo' }] });

    const objects = extractObjects(pdf);
    expect(getFontNames(objects)).toEqual(['SourceSans3-Regular']);
    expect(objects).toMatch(/\/Subtype\s*\/CIDFontType0C\b/);
    expect(pdf.length).toBeLessThan(sourceSans.length / 10);
  });

  it('lets the config override the font metadata', async () => {
    const pdfMaker = new PdfMaker();
    pdfMaker.registerFont(robotoRegular, { family: 'Custom', weight: 'bold' });
    pdfMaker.registerFont(robotoLightItalic, { family: 'Custom', style: 'normal', weight: 400 });

    const normal = { text: 'foo', fontFamily: 'Custom' };
    const bold = { ...normal, fontWeight: 'bold' } as const;

    expect(await getEmbeddedFonts(pdfMaker, normal)).toEqual(['Roboto-LightItalic']);
    expect(await getEmbeddedFonts(pdfMaker, bold)).toEqual(['Roboto-Regular']);
  });
});

describe('makePdf', () => {
  let pdfMaker: PdfMaker;

  beforeEach(async () => {
    pdfMaker = new PdfMaker();
    pdfMaker.setResourceRoot(join(__dirname, '../test/resources'));
    const fontData = await readFile(
      join(__dirname, '../test/resources/fonts/roboto/Roboto-Regular.ttf'),
    );
    pdfMaker.registerFont(fontData);
  });

  it('creates data that starts with a PDF 1.7 header', async () => {
    const pdf = await pdfMaker.makePdf({ content: [{}] });

    const string = Buffer.from(pdf.buffer).toString();
    expect(string).toMatch(/^%PDF-1.7\n/);
  });

  it('creates data that ends with a single newline', async () => {
    const pdf = await pdfMaker.makePdf({ content: [{}] });

    const string = Buffer.from(pdf.buffer).toString();
    expect(string).toMatch(/[^\n]\n$/);
  });

  it('embeds only the glyphs used in the current document', async () => {
    const short = { content: [{ text: 'Hello' }] };
    const long = { content: [{ text: 'The quick brown fox jumps over the lazy dog 0123456789' }] };

    const before = await pdfMaker.makePdf(short);
    await pdfMaker.makePdf(long);
    const after = await pdfMaker.makePdf(short);

    // Sizes vary by a few bytes, since font subset tags are random and
    // compressed. Glyphs leaked from the long text would add kilobytes.
    expect(after.length).toBeLessThan(before.length + 200);
  });
});

async function getEmbeddedFonts(pdfMaker: PdfMaker, block: TextBlock): Promise<string[]> {
  return getFontNames(extractObjects(await pdfMaker.makePdf({ content: [block] })));
}

function getFontNames(objects: string): string[] {
  // Not `/BaseFont`, which can have the suffix `-Identity-H` for fonts with CFF outlines
  const names = [...objects.matchAll(/\/FontName\s*\/[A-Z]{6}\+([\w-]+)/g)].map((m) => m[1]);
  return [...new Set(names)];
}

function extractObjects(data: Uint8Array): string {
  const pdf = Buffer.from(data).toString('latin1');
  // Most dictionaries are packed into compressed object streams
  const packed = [...pdf.matchAll(/\/ObjStm.*?stream\n(.*?)\nendstream/gs)].map((match) =>
    inflateSync(Buffer.from(match[1], 'latin1')).toString('latin1'),
  );
  return [pdf, ...packed].join('\n');
}
