// The look shared by all examples: colors, text styles, and a few helpers that create blocks
// in these styles. Everything in here is built from the public API of the library.

import type { BoxLengths, Color, PageInfo, TextBlock, TextProps } from '../../src/index.ts';
import { columns, span, text } from '../../src/index.ts';

export const colors = {
  muted: '#666666',
  rule: '#dddddd',
  link: '#1f4e8c',
  paper: '#e7e5e0',
  stamp: '#2e7d32',
} satisfies Record<string, Color>;

const pageMarginX = '25mm';

export const pageMargin: BoxLengths = { x: pageMarginX, y: '1cm' };

// Body text is set in EB Garamond. The line height is a factor of the font's natural line
// height (1.3 for EB Garamond), not of the font size as in CSS.
export const bodyStyle: TextProps = {
  fontFamily: 'EB Garamond',
  fontSize: 11.5,
  lineHeight: 1.05,
};

// Headings and captions are set in a semibold sans-serif, labels in a regular one whose
// stroke weight matches the body text
export const headingStyle: TextProps = { fontFamily: 'Source Sans 3', fontWeight: 600 };
export const labelStyle: TextProps = { fontFamily: 'Source Sans 3', fontSize: 9 };
export const captionStyle: TextProps = { ...labelStyle, fontWeight: 600 };

// Table column headers in semibold small caps, which need some extra letter spacing
const columnHeaderStyle: TextProps = {
  ...captionStyle,
  letterSpacing: 0.6,
  fontFeatureSettings: { smcp: true, c2sc: true },
  // Workaround: the shaper applies `liga` before `smcp`, which turns "ff" into a ligature
  // that has no small caps form. Remove once @ralfstx/opentype applies lookups in order.
  fontVariantLigatures: 'none',
};

// Running headers in small caps, which need some extra letter spacing
export const headerStyle: TextProps = {
  fontSize: 9,
  color: colors.muted,
  letterSpacing: 0.6,
  fontFeatureSettings: { smcp: true, c2sc: true },
};

// Page numbers in old-style figures that blend in with the text
export const footerStyle: TextProps = {
  fontSize: 9,
  color: colors.muted,
  fontFeatureSettings: { onum: true },
};

type TextContent = Parameters<typeof text>[0];
type TextBlockProps = Omit<TextBlock, 'type' | 'text'>;

export const title = (content: TextContent, props?: TextBlockProps) =>
  text(content, { ...headingStyle, fontSize: 22, margin: { bottom: 8 }, ...props });

export const heading = (content: TextContent, props?: TextBlockProps) =>
  text(content, {
    ...headingStyle,
    fontSize: 14,
    margin: { top: 14, bottom: 3 },
    breakAfter: 'avoid',
    ...props,
  });

// Names and values from code are set in italics
export const code = (content: string) => span(content, { fontStyle: 'italic' });

export const paragraph = (content: TextContent, props?: TextBlockProps) =>
  text(content, { margin: { y: 6 }, ...props });

export const label = (content: TextContent, props?: TextBlockProps) =>
  text(content, { ...labelStyle, ...props });

export const caption = (content: TextContent, props?: TextBlockProps) =>
  text(content, { ...captionStyle, ...props });

export const columnHeader = (content: TextContent, props?: TextBlockProps) =>
  text(content, { ...columnHeaderStyle, ...props });

export const pageHeader = (name: string) =>
  columns([text('PDF Maker'), text(name, { textAlign: 'right', width: 'auto' })], {
    ...headerStyle,
    margin: { x: pageMarginX, top: '1cm' },
  });

export const pageFooter = ({ pageNumber, pageCount }: PageInfo) =>
  text(`Page ${pageNumber} of ${pageCount ?? '?'}`, {
    ...footerStyle,
    textAlign: 'right',
    margin: { x: pageMarginX, bottom: '1cm' },
  });
