import { PDFEmbeddedFont, type PDFFont } from '@ralfstx/pdf-core';

import type { FontWeight } from './api/text.ts';
import type { FontDef, FontSelector } from './fonts.ts';
import { weightToNumber } from './fonts.ts';

/**
 * Selects fonts for a single document. Must not be shared between
 * documents, since font instances collect the glyphs to embed.
 */
export class FontStore {
  readonly #fontDefs: FontDef[];
  readonly #fonts = new Map<FontDef, PDFFont>();

  constructor(fontDefs: FontDef[] = []) {
    this.#fontDefs = fontDefs;
  }

  async selectFont(selector: FontSelector): Promise<PDFFont> {
    try {
      return await this._loadFont(selector);
    } catch (error) {
      const { fontFamily: family, fontStyle: style, fontWeight: weight } = selector;
      const selectorStr = `'${family}', style=${style ?? 'normal'}, weight=${weight ?? 'normal'}`;
      throw new Error(`Could not load font for ${selectorStr}`, { cause: error });
    }
  }

  _loadFont(selector: FontSelector): Promise<PDFFont> {
    const fontDef = selectFontDef(this.#fontDefs, selector);
    let font = this.#fonts.get(fontDef);
    if (!font) {
      font = new PDFEmbeddedFont(fontDef.data);
      this.#fonts.set(fontDef, font);
    }
    return Promise.resolve(font);
  }
}

function selectFontDef(fontDefs: FontDef[], selector: FontSelector): FontDef {
  if (!fontDefs.length) {
    throw new Error('No fonts defined');
  }
  const fontsWithMatchingFamily = selector.fontFamily
    ? fontDefs.filter((def) => def.family === selector.fontFamily)
    : fontDefs;
  if (!fontsWithMatchingFamily.length) {
    const uniqueFamilies = [...new Set(fontDefs.map((f) => f.family))];
    throw new Error(
      `No matching font found for family '${selector.fontFamily}'. ` +
        `Registered families are: '${uniqueFamilies.join("', '")}'.`,
    );
  }
  let fontsWithMatchingStyle = fontsWithMatchingFamily.filter(
    (def) => def.style === (selector.fontStyle ?? 'normal'),
  );
  if (!fontsWithMatchingStyle.length) {
    fontsWithMatchingStyle = fontsWithMatchingFamily.filter(
      (def) =>
        (def.style === 'italic' && selector.fontStyle === 'oblique') ||
        (def.style === 'oblique' && selector.fontStyle === 'italic'),
    );
  }
  if (!fontsWithMatchingStyle.length) {
    const { fontFamily: family, fontStyle: style } = selector;
    const selectorStr = `'${family}', style=${style ?? 'normal'}`;
    throw new Error(`No matching font found for ${selectorStr}`);
  }
  const selected = selectFontForWeight(fontsWithMatchingStyle, selector.fontWeight ?? 'normal');
  if (!selected) {
    const { fontFamily: family, fontStyle: style, fontWeight: weight } = selector;
    const selectorStr = `'${family}', style=${style ?? 'normal'}, weight=${weight ?? 'normal'}`;
    throw new Error(`No matching font found for ${selectorStr}`);
  }
  return selected;
}

function selectFontForWeight(fonts: FontDef[], weight: FontWeight): FontDef | undefined {
  const weightNum = weightToNumber(weight);
  const font = fonts.find((font) => font.weight === weightNum);
  if (font) return font;

  // Fallback according to
  // https://developer.mozilla.org/en-US/docs/Web/CSS/font-weight#Fallback_weights
  const ascending = fonts.slice().sort((a, b) => a.weight - b.weight);
  const descending = ascending.slice().reverse();
  if (weightNum >= 400 && weightNum <= 500) {
    const font =
      ascending.find((font) => font.weight > weightNum && font.weight <= 500) ??
      descending.find((font) => font.weight < weightNum) ??
      ascending.find((font) => font.weight > 500);
    if (font) return font;
  }
  if (weightNum < 400) {
    const font =
      descending.find((font) => font.weight < weightNum) ??
      ascending.find((font) => font.weight > weightNum);
    if (font) return font;
  }
  if (weightNum > 500) {
    const font =
      ascending.find((font) => font.weight > weightNum) ??
      descending.find((font) => font.weight < weightNum);
    if (font) return font;
  }
  throw new Error(`Could not find font for weight ${weight}`);
}
