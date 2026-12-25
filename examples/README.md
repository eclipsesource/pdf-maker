# Examples

Each example is a script that creates a PDF document. Run it with Node.js
from the root of the repository:

```sh
node examples/hello-world.ts
```

The PDF is written to `examples/out/`. To run all examples, use
`npm run examples`.

## Overview

Start with `hello-world.ts`, which shows all steps from registering a
font to writing the PDF file. The other examples focus on the document
definition, in a suggested reading order:

| Example                          | Shows                                                       |
| -------------------------------- | ----------------------------------------------------------- |
| [hello-world.ts](hello-world.ts) | The complete flow in a single file, without any helpers     |
| [text.ts](text.ts)               | Text spans, line breaking, alignment, OpenType features     |
| [layout.ts](layout.ts)           | Columns and rows, widths, margin, padding, a simple table   |
| [graphics.ts](graphics.ts)       | Lines, shapes, paths, opacity, transformations              |
| [images.ts](images.ts)           | JPEG, PNG, and SVG images, scaling, alignment               |
| [page-setup.ts](page-setup.ts)   | Page size, margins, headers, footers, backgrounds, metadata |
| [page-breaks.ts](page-breaks.ts) | A table that spans pages, control over page breaks          |
| [anchors.ts](anchors.ts)         | Links to other places in the document                       |
| [guides.ts](guides.ts)           | Guides that help to debug a layout                          |

## Shared code

To keep the examples short and consistent, they share two modules in the
`common` directory:

- [styles.ts](common/styles.ts) defines the look of the examples: colors,
  text styles, and helpers such as `heading()` that create a text block
  in one of these styles. It also includes the header and footer of the
  pages.
- [setup.ts](common/setup.ts) registers the fonts and writes the PDF
  file.

Both modules only use the public API. A real project would define its
own styles and helpers in the same way.

The examples import the library from the source code in `../src`. In
your own project, import from `pdfmkr` instead:

```ts
import { PdfMaker, text } from 'pdfmkr';
```

## Fonts and images

The examples use [EB Garamond](https://github.com/octaviopardo/EBGaramond12)
for body text and [Source Sans 3](https://github.com/adobe-fonts/source-sans)
for headings. Both are included in the `fonts` directory under the SIL Open
Font License (see the `*-OFL.txt` files).

The sample images in the `images` directory are in the public domain. See
[images/LICENSE.md](images/LICENSE.md) for their sources.
