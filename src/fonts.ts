import type { FontStyle, FontWeight } from './api/text.ts';
import { printValue } from './util/print-value.ts';

/**
 * A registered font. Family, style, and weight are used to select the
 * font and may differ from the font's own metadata.
 */
export type FontDef = {
  family: string;
  style: FontStyle;
  weight: number;
  data: Uint8Array;
};

export type FontSelector = {
  fontFamily?: string;
  fontStyle?: FontStyle;
  fontWeight?: FontWeight;
};

export function weightToNumber(weight: FontWeight): number {
  if (weight === 'normal') {
    return 400;
  }
  if (weight === 'bold') {
    return 700;
  }
  if (typeof weight !== 'number' || !isFinite(weight) || weight < 1 || weight > 1000) {
    throw new Error(`Invalid font weight: ${printValue(weight)}`);
  }
  return weight;
}
