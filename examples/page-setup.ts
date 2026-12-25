import type { BoxLengths, DocumentDefinition } from '../src/index.ts';
import { line, PdfMaker, rect, text } from '../src/index.ts';
import { registerFonts, writePdf } from './common/setup.ts';
import {
  bodyStyle,
  code,
  colors,
  footerStyle,
  headerStyle,
  heading,
  headingStyle,
  paragraph,
  title,
} from './common/styles.ts';

// Mirrored margins as in a book: the inner margin, where the pages are bound, is wider.
// Odd pages are on the right-hand side, so their inner margin is on the left.
const sideMargins = (pageNumber: number): BoxLengths =>
  pageNumber % 2 === 1 ? { left: '25mm', right: '15mm' } : { left: '15mm', right: '25mm' };

const outerSide = (pageNumber: number) => (pageNumber % 2 === 1 ? 'right' : 'left');

// The stamp on the first page has a fixed width, so it can be placed by its left margin.
const stampWidth = 96;
const mm = 72 / 25.4;

const document: DocumentDefinition = {
  // Named page sizes are in portrait format. The orientation swaps width and height.
  pageSize: 'A5',
  pageOrientation: 'landscape',

  // The margin is the space around the content. It can be a fixed value, or a function
  // that returns the margin for each page. The top and bottom margins are the distances
  // to the header and footer.
  margin: ({ pageNumber }) => ({ ...sideMargins(pageNumber), top: '6mm', bottom: '6mm' }),

  // The header can be a block, or a function that returns the block for each page.
  // Headers start at the edge of the page, so they need a margin of their own.
  header: ({ pageNumber }) =>
    text('Page Setup', {
      ...headerStyle,
      textAlign: outerSide(pageNumber),
      margin: { ...sideMargins(pageNumber), top: '10mm' },
      padding: { bottom: 4 },
      graphics: ({ width, height }) => [
        line(0, height, width, height, { lineColor: colors.rule, lineWidth: 0.5 }),
      ],
    }),

  // The total number of pages is only known when all pages are laid out. The footer is
  // created again with the final page count then.
  footer: ({ pageNumber, pageCount }) =>
    text(`Page ${pageNumber} of ${pageCount ?? '?'}`, {
      ...footerStyle,
      textAlign: outerSide(pageNumber),
      margin: { ...sideMargins(pageNumber), bottom: '10mm' },
    }),

  // The background is drawn behind all other content. It is laid out on the full page,
  // regardless of the margins, the header, and the footer. This one is placed in the
  // middle of the page and rotated about its center to run along the page diagonal.
  background: ({ pageSize }) =>
    text('DRAFT', {
      fontSize: 96,
      color: '#eeeeee',
      textAlign: 'center',
      verticalAlign: 'middle',
      // The angle of the page diagonal in degrees, negative to turn counterclockwise
      rotate: { angle: -Math.atan(pageSize.height / pageSize.width) * (180 / Math.PI) },
    }),

  // The foreground is drawn on top of all other content. Like the header and the footer,
  // it can be a function. When the function returns nothing, the page has no foreground.
  // Here, only the first page gets a stamp. The margin moves it to the top right corner,
  // and the rotation tilts it a little.
  foreground: ({ pageNumber, pageSize }) =>
    pageNumber === 1
      ? text('APPROVED', {
          ...headingStyle,
          fontSize: 11,
          letterSpacing: 1.5,
          color: colors.stamp,
          textAlign: 'center',
          width: stampWidth,
          padding: { x: 6, y: 4 },
          margin: { left: pageSize.width - stampWidth - 15 * mm, top: 22 * mm },
          rotate: { angle: -6 },
          graphics: ({ width, height }) => [
            rect(0, 0, width, height, { lineColor: colors.stamp, lineWidth: 1.5 }),
          ],
        })
      : undefined,

  // Text properties that apply to the entire document
  defaultStyle: bodyStyle,
  language: 'en',

  // Metadata that PDF viewers show in the document properties
  info: {
    title: 'Page Setup',
    author: 'PDF Maker',
    subject: 'An example for page size, margins, headers, and footers',
    keywords: ['pdf-maker', 'example'],
  },

  content: [
    title('Page Setup'),
    paragraph(
      'Next to the content, a document definition includes the properties that apply to ' +
        'all pages: the page size, the margins, the header and footer, and the default ' +
        'text style.',
    ),

    heading('Page size and orientation'),
    paragraph(
      'This document is set on A5 paper in landscape orientation. The page size can be one ' +
        'of the common paper sizes, such as A4 or Letter, or a custom width and height. ' +
        'The default is A4 in portrait orientation.',
    ),

    heading('Margins'),
    paragraph([
      'The page margin is the space around the content. It can be a single length or a ' +
        'separate length for each side. A length is a number in points or a string with a ' +
        'unit, such as ',
      code('15mm'),
      ', ',
      code('1cm'),
      ', or ',
      code('0.5in'),
      '.',
    ]),
    paragraph(
      'The margin can also be a function that receives the page number. This document uses ' +
        'it for mirrored margins, as in a book. The inner margin, where the pages are ' +
        'bound, is wider than the outer one. It is on the left on odd pages and on the ' +
        'right on even pages.',
    ),

    heading('Headers and footers'),
    paragraph(
      'The header and the footer are blocks that are repeated on every page. When they are ' +
        'given as functions, they receive the page number, the total number of pages, and ' +
        'the size of the page. Here, the functions align the header and the page number ' +
        'to the outer side of each page.',
    ),
    paragraph(
      'The total number of pages is only known once all pages are laid out. Until then, it ' +
        'is undefined. The header and the footer are created again when it is known.',
    ),
    paragraph(
      'The page margin does not apply to the header and the footer. They start at the ' +
        'edges of the page and need margins of their own. The top margin of the page is ' +
        'the distance between the header and the content, and the bottom margin is the ' +
        'distance between the content and the footer.',
    ),

    heading('Backgrounds and foregrounds'),
    paragraph(
      'The background and the foreground are blocks that are drawn on every page, behind ' +
        'or on top of all other content. They are laid out on the full page, regardless of ' +
        'the margins, the header, and the footer. The watermark in this document is a ' +
        'background that is placed in the middle of the page and rotated.',
    ),
    paragraph(
      'Like the header and the footer, they can be functions. A function that returns ' +
        'nothing leaves out the block on that page. The stamp on the first page is a ' +
        'foreground that is only returned for page 1.',
    ),

    heading('Document properties'),
    paragraph(
      'The title, author, subject, and keywords of the document are stored in the PDF. ' +
        'PDF viewers show them in the document properties. The language of the document ' +
        'is stored as well, where screen readers use it.',
    ),
  ],
};

const pdfMaker = new PdfMaker();
await registerFonts(pdfMaker);
await writePdf('page-setup', await pdfMaker.makePdf(document));
