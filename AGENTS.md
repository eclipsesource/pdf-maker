# AGENTS.md

## Overview

**pdf-maker** (`pdfmkr` on npm) is a TypeScript library for generating PDF
documents from plain JavaScript/TypeScript objects. Users describe a document
as a definition object and the library produces a `Uint8Array` containing a
valid PDF.

The only runtime dependency is `@ralfstx/pdf-core`, which provides low-level
PDF primitives (fonts, images, pages, content streams). Everything else --
layout, line breaking, graphics, SVG -- is implemented in this library.

## Architecture

The library follows a three-phase pipeline:

```
DocumentDefinition (user input)
        |
   1. READ   -- validate & normalize      src/read/
        |
   Internal types (Block, TextSpan, Shape, ...)
        |
   2. LAYOUT -- measure & position        src/layout/
        |
   Frame tree with RenderObjects
        |
   3. RENDER -- emit PDF operators         src/render/
        |
   Uint8Array (PDF bytes)
```

### Source Directories

- `src/api/` -- Public API: the types and helper functions exported to
  users. They are separate from the internal types used by the phases;
  the read phase bridges between them.
- `src/read/` -- Phase 1: input validation and normalization.
- `src/layout/` -- Phase 2: layout engine.
- `src/render/` -- Phase 3: PDF generation.
- `src/svg/` -- SVG support: parsers and the compiler that turns an SVG
  document into a form XObject. Used for SVG images and for the `path`
  shape of the graphics API.
- `src/util/` -- Small helpers (type validation, base64, etc.).
- `src/*.ts` -- Internal types and modules shared across phases (frames,
  pages, fonts, text processing, colors, image loading).

### Core Concepts

- A **Block** is a content element (text, image, columns, rows, or
  empty). Users define blocks with the public types in `src/api/`. The
  read phase turns them into internal block types, which are the input to
  layout.
- A **Box** is a rectangle that represents the space available for layout.
- A **Frame** is a positioned rectangle that holds **RenderObjects** (text
  rows, images, graphics, links, anchors) and child frames. Frames are the
  output of layout.

### Phase 1: Read

Validates every field of the input and turns it into strict internal
types. Every invalid value produces a `TypeError` with a path-based
message like `Invalid value for "content/0/fontSize": ...`.

- Text attributes like `fontFamily`, `fontSize` and `color` cascade from
  `defaultStyle` and parent blocks down to child blocks and text spans.
- Nested text is flattened into a list of spans, each with its own
  resolved attributes.
- Properties that accept a value or a function (e.g. `margin`, `header`,
  `footer`) are always functions internally.
- Lengths are converted to points (`pt`).

### Phase 2: Layout

Turns blocks into a tree of frames. Layout uses a top-left origin.

- **Pages**: Each page is filled with as many blocks as fit; the rest
  starts the next page. Headers and footers are laid out again at the
  end, when the page count is known (for "page X of Y").
- **Width**: A block with a fixed width takes exactly that width, one
  with `auto` width takes the width of its content, any other block fills
  the available width.
- **Text**: Spans are cut into segments at the line break opportunities
  (UAX #14) and shaped once. Lines are then filled with segments.
- **Rows**: Stack blocks vertically, collapse the margins between them
  like CSS does, and decide where the block can break across pages.
- **Columns**: Arrange blocks horizontally. Fixed columns are sized
  first, then `auto` columns, then the others share the rest by their
  fractions.
- **Images**: JPEG, PNG and SVG images all carry a natural size in pt,
  which is all that layout needs.

### Phase 3: Render

Walks the frame tree and emits PDF operators via `@ralfstx/pdf-core`. It
flips the coordinates to PDF's bottom-left origin and only emits text
state (font, size, color, ...) when it changes.

### Fonts

Font selection follows the CSS algorithm: family first, then style, then
weight. Font instances collect the glyphs to embed, so they must not be
shared between documents.

## Rules

- The library must run in browsers. Node-specific APIs are only allowed
  behind a dynamic import.
- Run `npm run verify` before handing over a change.

## Design Decisions

These choices are deliberate. Do not change them without discussion.

- **Unknown properties are ignored.** Rejecting them would break existing
  documents.
- **`type` stays optional.** The type of a block can always be inferred
  from its content property.
- **A fraction is a value of `width`**, not a separate property or a list
  on the parent, so that a single property decides the width of a block.
  It is a share of the width that is left in the parent, which makes it
  valid on every block.
- **A fixed `width` or `height` includes the padding**, like
  `box-sizing: border-box` in CSS.
