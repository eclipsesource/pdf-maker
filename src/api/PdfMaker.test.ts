import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { beforeEach, describe, expect, it } from 'vitest';

import { PdfMaker } from './PdfMaker.ts';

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
