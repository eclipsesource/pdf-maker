import type { Block, BlockInfo, DocumentDefinition, ImageBlock, TextSpan } from '../src/index.ts';
import { columns, image, PdfMaker, rect, rows, text } from '../src/index.ts';
import { exampleDir, registerFonts, writePdf } from './common/setup.ts';
import {
  bodyStyle,
  caption,
  code,
  colors,
  heading,
  pageFooter,
  pageHeader,
  pageMargin,
  paragraph,
  title,
} from './common/styles.ts';

// A dashed frame that shows the bounds of a block
const dashedFrame = ({ width, height }: BlockInfo) => [
  rect(0, 0, width, height, { lineColor: colors.rule, lineDash: [2, 2] }),
];

// A panel with a caption and a short description above the image
const panel = (img: ImageBlock, name: string, description: string | TextSpan) =>
  rows([caption(name), text(description, { fontSize: 10, margin: { top: 1, bottom: 6 } }), img], {
    margin: { x: 12 },
  });

const panelRow = (...items: Block[]) => columns(items, { margin: { x: -12, y: 8 } });

const document: DocumentDefinition = {
  margin: pageMargin,
  defaultStyle: bodyStyle,
  header: pageHeader('Images'),
  footer: pageFooter,
  content: [
    title('Images'),
    paragraph([
      'Image blocks are used to place images on the page. ',
      'The image can be loaded from a ',
      code('file:'),
      ', ',
      code('data:'),
      ', or ',
      code('http(s):'),
      ' URL. ',
      'Paths in file URLs are resolved against the resource root. ',
      'An image that is used in several places is embedded in the PDF only once.',
    ]),

    heading('Formats'),
    panelRow(
      panel(
        image('file:/images/liberty.jpg', { height: 60, imageAlign: 'left' }),
        'JPEG',
        'JPEG images are embedded without recompression, so their quality is preserved.',
      ),
      // The background shows through the transparent parts of the image
      panel(
        image('file:/images/torus.png', {
          height: 60,
          graphics: ({ width, height }) => [rect(0, 0, width, height, { fillColor: colors.paper })],
        }),
        'PNG',
        'Transparency on PNG images is preserved. Interlaced images are not supported.',
      ),
      panel(
        image('file:/images/chart.svg', { height: 60, imageAlign: 'left' }),
        'SVG',
        'SVG images are rendered as vector graphics, so they stay sharp. Most SVG features are supported.',
      ),
    ),

    heading('Scaling'),
    paragraph(
      'Images keep their aspect ratio. Without a width or height, an image keeps its ' +
        'natural size, given by the resolution stored in the file, unless it is too wide. ' +
        'The dashed frames show the bounds of each block.',
    ),
    panelRow(
      panel(
        image('file:/images/liberty.jpg', { graphics: dashedFrame }),
        'Natural size',
        'The size follows the resolution: 160\u00a0×\u00a0240 pixels at 300\u00a0dpi.',
      ),
      panel(
        image('file:/images/torus.png', { width: 68, graphics: dashedFrame }),
        'Width only',
        'When only the width is given, the height follows the image.',
      ),
      panel(
        image('file:/images/torus.png', { height: 40, graphics: dashedFrame }),
        'Height only',
        'When only the height is given, the block keeps the full width.',
      ),
      panel(
        image('file:/images/torus.png', { width: 40, height: 51, graphics: dashedFrame }),
        'Width and height',
        'When both are given, the image fits into the block.',
      ),
    ),

    heading('Alignment'),
    paragraph('Within its block, an image can be aligned to the left, center, or right.'),
    panelRow(
      ...(
        [
          ['Left', 'left'],
          ['Centered', 'center'],
          ['Right', 'right'],
        ] as const
      ).map(([name, imageAlign]) =>
        panel(
          image('file:/images/liberty.jpg', { height: 60, imageAlign, graphics: dashedFrame }),
          name,
          code(`imageAlign: '${imageAlign}'`),
        ),
      ),
    ),
  ],
};

const pdfMaker = new PdfMaker();
await registerFonts(pdfMaker);
pdfMaker.setResourceRoot(exampleDir);
await writePdf('images', await pdfMaker.makePdf(document));
