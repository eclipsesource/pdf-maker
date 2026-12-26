import { PDFEmbeddedFont } from '@ralfstx/pdf-core';

import { FontStore } from '../font-store.ts';
import type { FontDef } from '../fonts.ts';
import { weightToNumber } from '../fonts.ts';
import { createImageLoader } from '../image-loader.ts';
import { layoutPages } from '../layout/layout.ts';
import type { MakerCtx } from '../maker-ctx.ts';
import { readDocumentDefinition } from '../read/read-document.ts';
import { renderDocument } from '../render/render-document.ts';
import { readAs } from '../util/types.ts';
import type { DocumentDefinition } from './document.ts';
import type { FontStyle, FontWeight } from './text.ts';

export type FontConfig = {
  family?: string;
  style?: FontStyle;
  weight?: FontWeight;
};

/**
 * Generates PDF documents.
 */
export class PdfMaker {
  readonly #fontDefs: FontDef[] = [];
  #resourceRoot?: string;

  /**
   * Registers a font to be used in generated PDFs.
   *
   * @param data The font data. Must be in OpenType (OTF) or TrueType
   * (TTF) format. CID-keyed CFF fonts, mainly used for Chinese,
   * Japanese, and Korean, are not supported.
   * @param config Additional configuration that overrides the meta data
   * of the font. Only needed if the meta data cannot be extracted from
   * the font.
   */
  registerFont(data: Uint8Array, config?: FontConfig): void {
    const font = new PDFEmbeddedFont(data);
    this.#fontDefs.push({
      family: config?.family ?? font.familyName,
      style: config?.style ?? font.style,
      weight: weightToNumber(config?.weight ?? font.weight),
      data,
    });
  }

  /**
   * Sets the root directory to read resources from. This allows using
   * `file:/` URLs with relative paths in the document definition.
   *
   * @param root The root directory to read resources from.
   */
  setResourceRoot(root: string): void {
    this.#resourceRoot = root;
  }

  /**
   * Generates a PDF from the given document definition.
   *
   * @param definition The definition of the document to generate.
   * @returns The generated PDF document.
   */
  async makePdf(definition: DocumentDefinition): Promise<Uint8Array> {
    const def = readAs(definition, 'definition', readDocumentDefinition);
    const ctx: MakerCtx = {
      // Copy, so that fonts registered meanwhile don't affect this document
      fontStore: new FontStore([...this.#fontDefs]),
      imageLoader: createImageLoader(this.#resourceRoot),
      shapeCache: new Map(),
    };
    if (def.dev?.guides != null) ctx.guides = def.dev.guides;
    const pages = await layoutPages(def, ctx);
    return await renderDocument(def, pages);
  }
}
