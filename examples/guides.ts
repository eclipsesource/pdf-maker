import type { DocumentDefinition } from '../src/index.ts';
import { columns, PdfMaker, rows, text } from '../src/index.ts';
import { registerFonts, writePdf } from './common/setup.ts';
import {
  bodyStyle,
  caption,
  code,
  heading,
  pageFooter,
  pageHeader,
  pageMargin,
  paragraph,
  title,
} from './common/styles.ts';

const document: DocumentDefinition = {
  // Enable guides to render indicators for blocks, padding, and margins
  dev: { guides: true },
  margin: pageMargin,
  defaultStyle: bodyStyle,
  header: pageHeader('Guides'),
  footer: pageFooter,
  content: [
    title('Guides'),
    paragraph([
      'Guides help to find problems in a layout. When they are enabled with ',
      code('dev: { guides: true }'),
      ', every element on the page shows its bounds, margins, and padding, drawn ' +
        'semi-transparently on top of the content. This page has guides enabled, so all of ' +
        'its elements show them.',
    ]),

    heading('Blocks'),
    paragraph(
      'A thin gray frame shows the bounds of every block, including the header, the footer, ' +
        'and the content area of the page. Lines above and below the content area separate ' +
        'it from the header and footer. Where a block is split across pages, its frame is ' +
        'dashed at the cut.',
    ),

    heading('Margins and padding'),
    paragraph(
      'Margins are shaded yellow, padding is shaded blue. Where the margins of two blocks ' +
        'overlap, the yellow gets darker.',
    ),
    columns(
      [
        text('A block with a margin of 10 and a padding of 8.', { margin: 10, padding: 8 }),
        rows([
          text('Two blocks with a margin of 10,', { margin: 10 }),
          text('stacked so that their margins overlap.', { margin: 10 }),
        ]),
      ],
      { margin: { y: 6 } },
    ),

    heading('Text lines'),
    paragraph(
      'Each line of text gets a thin green frame, and a green line marks its baseline. The ' +
        'text below has a larger line height, so the space between the lines is easy to see.',
    ),
    text('The quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs.', {
      fontSize: 15,
      lineHeight: 1.3,
      margin: { y: 6 },
    }),

    heading('Page breaks'),
    paragraph([
      'Orange marks just outside the right edge show the page break settings of a block. ' +
        'A half circle stands for ',
      code('avoid'),
      ', a wedge pointing at the neighbor for ',
      code('always'),
      ', and a bracket along the edge for ',
      code('breakInside: avoid'),
      '. The headings on this page show a half circle, as they avoid a page break after them.',
    ]),
    // Each sample is a rows block, so that its caption and text share the page break marks
    rows(
      [caption('breakAfter: avoid'), text('No page break after this block, if it can be avoided.')],
      { breakAfter: 'avoid', margin: { top: 6 } },
    ),
    rows(
      [
        caption('breakBefore: avoid'),
        text('No page break before this block, if it can be avoided.'),
      ],
      { breakBefore: 'avoid', margin: { top: 10 } },
    ),
    rows(
      [
        caption('breakInside: avoid'),
        text('No page break inside this block, if it can be avoided.'),
      ],
      { breakInside: 'avoid', margin: { top: 10 } },
    ),
    rows([caption('breakAfter: always'), text('Always a page break after this block.')], {
      breakAfter: 'always',
      margin: { top: 10 },
    }),
    rows([caption('breakBefore: always'), text('Always a page break before this block.')], {
      breakBefore: 'always',
    }),
  ],
};

const pdfMaker = new PdfMaker();
await registerFonts(pdfMaker);
await writePdf('guides', await pdfMaker.makePdf(document));
