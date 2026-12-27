# Changelog

## [Unreleased]

### Fixed

- Text in some fonts with CFF outlines, such as Inter 4.1, was shown
  garbled because PDF viewers could not load the embedded font.
- PNG images that differ only in their transparency, such as black icons
  of the same size, are no longer mistaken for the same image.
- Links to anchors and embedded files could fail in some PDF viewers,
  because their names were not sorted in the PDF.
- Embedded files can now have names with any Unicode characters. Before,
  names such as `Łódź.xml` caused an error.
- The `id` of a block and the `link` of a text can now contain any
  Unicode characters. Before, characters such as `Ł` caused an error.
  In URLs, non-ASCII characters are now percent-encoded.
- Text and rows blocks with a fixed `height` are no longer split across
  pages. Content that is too tall now overflows the bottom edge of the
  block.

## [0.7.1] - 2026-12-26

### Added

- The `width` of a block can be a fraction such as `2fr`. A block with
  a fraction takes a share of the width that is left in its parent.
  Columns divide this width in proportion to their fractions, other
  blocks take all of it. A block without a width is the same as `1fr`.
- The `gap` property of a `columns` block sets the space between its
  columns.
- The `background` and `foreground` properties of a document define a
  block that is drawn on each page, behind or on top of all other
  content, e.g. a letterhead or a watermark. The block is laid out on
  the full page and can be placed using `margin` and `verticalAlign`.
- The `rotate` property of a block rotates the block about its center
  or about a given point, e.g. for a diagonal watermark. The rotation
  does not affect the layout.
- The functions for `header`, `footer`, `background`, and `foreground`
  can return `undefined` to leave out the block on a page. A page
  without a header or footer does not reserve space for it.
- OpenType fonts with CFF outlines, which most `.otf` files have, are now
  supported. CID-keyed CFF fonts, which are mainly used for Chinese,
  Japanese, and Korean, are not supported, and neither are the rare
  glyphs that are built from other glyphs in a deprecated way.

### Changed

- Blocks inside a block with `width: 'auto'` now fill the width of that
  block instead of shrinking to their own content, so `textAlign` and
  `graphics` work there. An `auto` block with text that wraps now takes
  the full available width.
- Characters that are missing in a font are now extracted from the PDF
  as the replacement character (`U+FFFD`), e.g. when copying text.

### Fixed

- Columns with `width: 'auto'` no longer squeeze the columns after them.
  When they don't all fit, they now share the available width.
- A `PdfMaker` that creates several PDFs no longer embeds the glyphs of
  earlier PDFs in later ones.
- Font features are now applied in the order defined by the font. For
  example, small caps no longer leave an "ff" or "fi" ligature in lower
  case.
- Embedded fonts are now named by their PostScript name in the PDF, e.g.
  `Roboto-LightItalic` instead of `Roboto Light Italic`.

## [0.7.0] - 2026-12-06

### Added

- Blocks can name their type in an optional `type` property: `text`,
  `image`, `columns`, `rows`, or `empty` for a block without content.
  The functions `text()`, `image()`, `columns()`, and `rows()` set it. A
  `type` that does not match the content of the block is reported as an
  error.
- TypeScript now rejects blocks with more than one of the properties
  `text`, `image`, `columns`, and `rows`.
- Gradients in SVG images now support the `spreadMethod` attribute,
  which repeats or reflects a gradient beyond its ends, and the
  `stop-opacity` property for translucent gradients.
- Lines now break after hyphens and dashes. Soft hyphens (`U+00AD`) and
  zero-width spaces (`U+200B`) can be used to mark further line break
  opportunities. A soft hyphen is shown as a hyphen only when the line
  breaks there.

### Changed

- Documents with lots of text are created about 4 to 10 times faster.
  Shaped words are cached within a document, and long text blocks are
  broken into lines in linear time.
- The dev guides (`dev: { guides: true }`) show page break settings with
  orange marks just outside the right edge of a block: a half circle for
  `avoid`, a wedge for `always`, and a bracket for `breakInside: 'avoid'`.
  Where a block was split across pages, its frame is dashed at the cut.
- Image blocks without a `width` or `height` now show JPG and PNG images
  at the size given by the resolution stored in the file, instead of one
  pt per pixel. Images with a resolution other than 72 dpi may appear
  larger or smaller. Blocks with a `width` or `height` and images
  without a resolution are not affected.
- JPG images are now shown upright according to their EXIF orientation.
  For photos turned by 90 degrees, width and height swap, which also
  changes the size in blocks with a `width` or `height`.

### Fixed

- An image block with a fixed `height` but no `width` could be wider
  than the available space. The image is now scaled down to fit.
- Images in a block with a fixed `height` were placed at the top
  instead of being centered vertically.
- A rows block with `insertAfterBreak` could create pages endlessly
  when a row did not fit on a page below the inserted block, or when a
  row had `breakBefore: 'always'`. The row is now placed directly after
  the inserted block.
- An `insertAfterBreak` block that was too tall for the page also
  created pages endlessly. It is no longer split and runs past the end
  of the page, like other blocks that cannot be split.
- An `insertAfterBreak` block did not inherit the text properties of
  its rows block or the default style, so a repeated table header could
  look different from the first one.
- Text in a rows block inside columns could be cut off at a page break,
  even with `breakInside: 'avoid'`. The lines that did not fit were
  silently dropped. The columns block is now moved to the next page as a
  whole.
- Rows after a `breakBefore` or `breakAfter: 'always'` inside columns,
  headers, footers, or a block with `breakInside: 'avoid'` were silently
  dropped. Forced breaks are now ignored inside such blocks.
- Text split across pages lost its line breaks and its `language` on
  the following pages.
- Lines could break at no-break spaces (`U+00A0`, `U+2007`, `U+202F`).
- Whitespace split across text spans was only partly removed at line
  breaks, which shifted right-aligned and centered lines.
- Text with mixed font sizes or line heights could overlap the line
  above it.
- Links in right-aligned or centered text were placed at the wrong
  position.
- Text in monospaced fonts was drawn with overlapping glyphs, and text
  with combining marks was misplaced in some fonts. Text shaping now
  also supports stacked combining marks, marks on ligatures, and
  contextual kerning.
- Soft hyphens were drawn as visible hyphens in the middle of words.

### Breaking

- Vertical margins now collapse like in CSS. The margins of a rows
  block collapse with those of its first and last row, unless the block
  has a padding on that side, graphics, or a fixed height. Margins next
  to a page break are dropped, except the top margin after a break that
  is forced by `breakBefore` or `breakAfter`. This can reduce the space
  around nested rows and at the top of pages in existing documents.
- Fonts are now registered under their typographic family name when the
  font provides one. Fonts with more than the four styles regular,
  italic, bold, and bold italic used to report a separate family for
  their extra styles, e.g. `Roboto Light` instead of `Roboto`. Such
  styles are now selected via `fontFamily` and `fontWeight`. A family
  name passed in the `family` option of `registerFont()` still takes
  precedence.
- A block with more than one of the properties `text`, `image`,
  `columns`, and `rows` is now rejected with an error. Such blocks used
  to be silently treated as the first matching block type, ignoring the
  other properties.

## [0.6.3] - 2026-08-02

### Added

- Image blocks now support SVG images in addition to JPG and PNG. SVG
  images are translated into PDF vector graphics, so they stay sharp at
  any size, and an SVG that is used multiple times is embedded only
  once. Text, clipping paths, masks, filters, and CSS style rules are
  not supported. See the [README](README.md#svg-images) for details.

### Fixed

- Quadratic curve commands (`Q`, `q`, `T`, `t`) in the `d` property of a
  `path` shape were rendered as a different curve. PDF has no quadratic
  curve operator, and the cubic one that was emitted used the current
  point as its first control point instead of the converted quadratic
  control points.

## [0.6.2] - 2026-06-11

### Added

- `outputIntents` property on `DocumentDefinition` for declaring PDF
  output intents (e.g. for PDF/A or PDF/X conformance). Accepts raw ICC
  profile data as `Uint8Array`, removing the need for consumers to
  depend on `@ralfstx/pdf-core`.
- `xmpFragments` property on `DocumentDefinition` for merging custom
  XMP metadata into the document's auto-generated XMP. This is needed
  e.g. for declaring PDF/A conformance level alongside output intents.

## [0.6.1] - 2026-03-08

### Changed

- Upgraded `@ralfstx/pdf-core` dependency from 0.1.x to 0.2.x. PDFs now
  include XMP metadata derived from the document info properties.

### Fixed

- TypeScript declaration files (`.d.ts`) for the public API were missing
  from the published package, breaking type resolution for consumers.

## [0.6.0] - 2026-02-28

### Added

- Text shaping (ligatures and kerning) is now enabled by default for
  all text. The following text properties have been added to control
  shaping behavior:
  - `fontKerning`: Controls kerning (`'normal'` | `'none'`).
  - `fontVariantLigatures`: Controls ligatures and contextual
    alternates (`'normal'` | `'none'`).
  - `fontFeatureSettings`: Low-level control over OpenType features
    as a `Record<string, boolean>` (e.g. `{ smcp: true, tnum: true }`).

- A `language` property (BCP 47 tag) on both the document definition
  and text properties. The document-level language is written to the
  PDF catalog (for accessibility). Fonts that provide language-specific
  typographic behavior (e.g. for Turkish or Serbian) will use the
  correct glyph forms for the specified language.

### Changed

- Replaced `pdf-lib` with `@ralfstx/pdf-core` as the underlying PDF
  generation library. This results in faster PDF generation and a
  smaller bundle size. It also opens up new possibilities for new
  features such as font shaping.

### Removed

- Support for font and image data as base64-encoded strings and
  `ArrayBuffer`. Data must now be provided as `Uint8Array`.

- The `images` property in the document definition. Images should be
  referred to by URL instead. The `ImagesDefinition` and
  `ImageDefinition` types have been removed.

- The `fonts` property in the document definition. Fonts must now be
  registered with `PdfMaker.registerFont()`. The `FontsDefinition` and
  `FontDefinition` types have been removed.

- The deprecated standalone `makePdf` function. Use
  `new PdfMaker().makePdf()` instead.

- The deprecated `Polyline` and `PolyLineOpts` types from the graphics
  API. Use `Path` instead.

- The deprecated `bold` and `italic` text properties. Use
  `fontWeight: 'bold'` and `fontStyle: 'italic'` instead.

- The deprecated type aliases `InfoAttrs`, `CustomInfoAttrs`,
  `LineOpts`, `RectOpts`, `CircleOpts`, `PathOpts`, `BlockAttrs`,
  and `TextAttrs`. Use their `*Props` counterparts instead.

### Breaking

- The text height is now correctly based on the OS/2 typographic metrics
  (`sTypoAscender` / `sTypoDescender` / `sTypoLineGap`) instead of the
  hhea table values.
- The default `lineHeight` multiplier has changed from `1.2` to `1`.
  Together with the switch from hhea to OS/2 typographic metrics, these
  changes make line spacing follow the font's own vertical metrics
  instead of applying a fixed CSS-style multiplier.

## [0.5.6] - 2025-01-19

### Added

- Support for embedded files via the `embeddedFiles` property in the
  document definition.

### Fixed

- A bug that caused errors when reusing fonts or images across multiple
  documents.

## [0.5.5] - 2024-12-18

The minimum EcmaScript version has been raised to ES2022.
Minimum build requirements have been raised to Node 20 and npm 10.

### Added

- The functions `line()`, `rect()`, `circle()`, and `path()` to create
  graphics shapes with less code and better tool support.

- The functions `text()`, `image()`, `rows()`, and `columns()` to create
  blocks with less code and better tool support.

- The function `span()` to create text spans with less code and better
  tool support.

- The functions `bold()` and `italic()` to conveniently create text
  spans with bold or italic styles.

- The `PdfMaker` class to render multiple documents with the same
  font configuration.

  ```ts
  const pdfMaker = new PdfMaker(config);
  pdfMaker.registerFont(await readFile('path/to/MyFont.ttf'));
  pdfMaker.registerFont(await readFile('path/to/MyFont-Bold.ttf'));
  const pdf1 = await pdfMaker.makePdf(doc1);
  const pdf2 = await pdfMaker.makePdf(doc2);
  ```

### Changed

- Fonts should now be registered with the `registerFont()` method on the
  `PdfMaker` class.

- The `image` property of an image block now supports `data:`, `file:`,
  and `http(s):` URLs. File names are relative to a resource root that
  must be set by the `setResourceRoot()` method on the `PdfMaker` class.

### Deprecated

- `TextAttrs` in favor of `TextProps`.
- `BlockAttrs` in favor of `BlockProps`.
- `InfoAttrs` in favor of `InfoProps`.
- `CustomInfoAttrs` in favor of `CustomInfoProps`.
- `Text` in favor of `TextSpan`.
- `LineOpts` in favor of `StrokeProps`.
- `RectOpts` in favor of `RectProps`.
- `CircleOpts` in favor of `CircleProps`.
- `PathOpts` in favor of `PathProps`.
- The `fonts` property in a document definition.
- The `images` property in a document definition.
- The `makePdf` function in favor of the `makePdf` method on the
  `PdfMaker` class.
- Using file paths as image sources in favor of `file:` URLs.

## [0.5.4] - 2024-02-25

### Added

- Text properties `fontStyle` and `fontWeight`.

### Changed

- The `image` property of an image block now supports a file name.
  When file names are used, the images don't need to be registered with
  the global `images` property anymore.

### Deprecated

- Text properties `bold` and `italic` in favor of `fontStyle: 'italic'`
  and `fontWeight: 'bold'`.

### Removed

- The optional `format` property of an image definition. The format is
  now auto-detected from the file content.

### Fixed

- Text in a text block will no longer break before the first row, which
  would result in an empty frame.

## [0.5.3] - 2023-09-28

### Fixed

- An edge case that could lead to a duplicated row after a page break
  has been fixed.

## [0.5.2] - 2023-07-06

### Added

- The `width` property of a `Block` now supports the value `auto` on
  all block types. When set to `auto`, the block will shrink to the
  width of its contents.

## [0.5.1] - 2023-06-30

### Added

- The property `margin` in a document definition now supports a
  function that returns the margin for a given page.

- Support for PNG images. A new, optional property `format` is added to
  image definitions. For PNG images, it must be set to `png` (defaults
  to `jpeg`).

### Fixed

- In the PDF metadata, the fields "Creator" and "Producer" are no longer
  set to default values.

- Consecutive newlines in texts are no longer collapsed. Blank lines are
  now rendered as expected.

- Images registered in the document definition are now only included in
  the PDF when they are used in the document.

## [0.5.0] - 2023-05-18

### Breaking changes

- When a graphics element has neither `lineColor` nor `fillColor` set,
  it is stroked by default. If a `lineWidth` but no `lineColor` is set
  on an element that also has a `fillColor`, the element is now stroked
  with a black line.

- Rows in a `RowsBlock` will now break and continue on the next page
  when they do not fit. To prevent this, set `breakInside` to `avoid`.

- Lines in a `TextBlock` will now break and continue on the next page
  when they do not fit. To prevent this, set `breakInside` to `avoid`.

- The `lineJoin` property is no longer supported by the graphics type
  `Circle`.

### Added

- Property `breakInside` to control page breaks inside a block on
  `TextBlock` and `RowsBlock`. The default is `auto`.

- Property `insertAfterBreak` on `RowsBlock` to insert an extra block
  after a page break.

- Properties `translate`, `scale`, `rotate`, `skew` and `matrix` on all
  graphics elements to apply transformations.

## [0.4.2] - 2023-04-29

### Added

- Text property `letterSpacing`.
- Support for SVG paths in `graphics` using `Path` elements.

## [0.4.1] - 2023-04-15 (not available)

Note: This npm package `pdfmkr@0.4.1` had to be unpublished because of
a build error. Do to npm's policy, the version number cannot be reused.

### Fixed

- Text rise is now reset properly and does not affect subsequent text
  elements anymore.

## [0.4.0] - 2023-03-27

### Breaking changes

- Page margins are now relative to the header and footer to let the
  contents adjust to a dynamic header and footer height.

### Added

- Text property `rise` for superscripts and subscripts.
- Block property `verticalAlign` for vertical alignment of columns.
- Property `lineDash` for graphics shapes.

## [0.3.3] - 2023-03-03

### Fixed

- An error was thrown when rendering a document definition that includes
  a `header` but no `footer`.

## [0.3.2] - 2022-10-12

### Added

- Property `customData` to include custom data in the PDF _document catalog_.

## [0.3.1] - 2022-08-25

### Fixed

- PDF now has a trailing newline
- Link annotations are now compatible with PDF/A
- The PDF trailer now has an ID (needed for PDF/A compatibility)

## [0.3.0] - 2022-07-28

### Breaking changes

- Renamed block types `Paragraph` to `TextBlock`, `Image` to `ImageBlock`,
  `Columns` to `ColumnsBlock`, and `Rows` to `RowsBlock`. Added `EmptyBlock` for blocks
  that don't have any content.

### Added

- Graphics shape type `circle`.
- Properties `lineOpacity` and `fillOpacity` on graphics shapes.
- Property `padding` on _all_ block types.
- Properties `breakBefore` and `breakAfter` on top-level blocks.
- Margins and paddings are highlighted when guides are enabled.

### Fixed

- Property `imageAlign` marked optional in type definition
- Copied text from a PDF document now includes headers and footers in correct order

## [0.2.0] - 2022-06-08

### Breaking changes

- Properties `strokeWidth`, `strokeColor` have been renamed to `lineWidth`, `lineColor`.
- Images are horizontally centered by default.
- Text is now vertically aligned in text rows.

### Added

- Properties `lineCap` and `lineJoin`.
- Support for functions in the `graphics` property.
- Property `imageAlign` for horizontal alignment.
- Property `pageSize` and `pageOrientation`.

### Fixed

- Position of anchors in PDF does not include the padding or paragraphs anymore.

## [0.1.0] - 2022-04-25

First public version.

[0.1.0]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.1.0
[0.2.0]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.2.0
[0.3.0]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.3.0
[0.3.0]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.3.0
[0.3.1]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.3.1
[0.3.2]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.3.2
[0.3.3]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.3.3
[0.4.0]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.4.0
[0.4.1]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.4.1
[0.4.2]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.4.2
[0.5.0]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.5.0
[0.5.1]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.5.1
[0.5.2]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.5.2
[0.5.3]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.5.3
[0.5.4]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.5.4
[0.5.5]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.5.5
[0.5.6]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.5.6
[0.6.0]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.6.0
[0.6.1]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.6.1
[0.6.2]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.6.2
[0.6.3]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.6.3
[0.7.0]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.7.0
[0.7.1]: https://github.com/eclipsesource/pdf-maker/releases/tag/v0.7.1
