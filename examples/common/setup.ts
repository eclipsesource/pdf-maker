// Loads the fonts and writes the generated PDFs, so that the examples can focus on the
// document definition. See hello-world.ts for these steps without any helpers.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { PdfMaker } from '../../src/index.ts';

export const exampleDir = fileURLToPath(new URL('..', import.meta.url));

const fontFiles = [
  'EBGaramond-Regular.ttf',
  'EBGaramond-Italic.ttf',
  'EBGaramond-Bold.ttf',
  'SourceSans3-Regular.ttf',
  'SourceSans3-Semibold.ttf',
];

export async function registerFonts(pdfMaker: PdfMaker): Promise<void> {
  for (const file of fontFiles) {
    pdfMaker.registerFont(await readFile(join(exampleDir, 'fonts', file)));
  }
}

export async function writePdf(name: string, pdf: Uint8Array): Promise<void> {
  const outDir = join(exampleDir, 'out');
  await mkdir(outDir, { recursive: true });
  const outFile = join(outDir, `${name}.pdf`);
  await writeFile(outFile, pdf);
  console.log(`PDF written to ${outFile}`);
}
