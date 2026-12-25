import type { BlockInfo, DocumentDefinition, TextBlock, TextProps } from '../src/index.ts';
import { columns, line, PdfMaker, rect, rows, text } from '../src/index.ts';
import { registerFonts, writePdf } from './common/setup.ts';
import {
  bodyStyle,
  caption,
  code,
  colors,
  columnHeader,
  heading,
  labelStyle,
  pageFooter,
  pageHeader,
  pageMargin,
  paragraph,
  title,
} from './common/styles.ts';

// Graphics that make the bounds of a block visible
const filled = ({ width, height }: BlockInfo) => [
  rect(0, 0, width, height, { fillColor: '#f4f2ee', lineColor: '#c9c5bc', lineWidth: 0.5 }),
];
const dashed = ({ width, height }: BlockInfo) => [
  rect(0, 0, width, height, { lineColor: colors.muted, lineWidth: 0.5, lineDash: [2, 2] }),
];

// A text block with a visible area. The text names the properties that are passed in.
const box = (content: string, props?: Omit<TextBlock, 'type' | 'text'>) =>
  text(content, { ...labelStyle, padding: { x: 6, y: 4 }, graphics: filled, ...props });

// The data for the table
const hourlyRate = 95;
const items = [
  { task: 'Requirements workshop', hours: 75.5 },
  { task: 'Layout design', hours: 74 },
  { task: 'Implementation', hours: 73.5 },
  { task: 'Review and testing', hours: 56 },
];
const totalHours = items.reduce((sum, item) => sum + item.hours, 0);

const amountFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

// Lining figures of equal width, so that the digits line up in the number columns
const numberStyle: TextProps = { fontFeatureSettings: { lnum: true, tnum: true } };

const ruleBelow = ({ width, height }: BlockInfo) => [
  line(0, height, width, height, { lineColor: colors.rule, lineWidth: 0.5 }),
];
const ruleAbove = ({ width }: BlockInfo) => [line(0, 0, width, 0, { lineWidth: 0.75 })];

// All rows of the table use the same column widths, so that the columns line up. The
// column without a width takes the remaining space.
const hoursWidth = 60;
const amountWidth = 90;

const tableHeader = () =>
  columns(
    [
      columnHeader('Task'),
      columnHeader('Hours', { width: hoursWidth, textAlign: 'right' }),
      columnHeader('Amount', { width: amountWidth, textAlign: 'right' }),
    ],
    { padding: { y: 3 }, graphics: ruleBelow },
  );

const tableRow = ({ task, hours }: { task: string; hours: number }) =>
  columns(
    [
      text(task),
      text(hours.toFixed(1), { width: hoursWidth, textAlign: 'right' }),
      text(amountFormat.format(hours * hourlyRate), { width: amountWidth, textAlign: 'right' }),
    ],
    { ...numberStyle, padding: { y: 2 }, graphics: ruleBelow },
  );

const totalRow = () =>
  columns(
    [
      text('Total'),
      text(totalHours.toFixed(1), { width: hoursWidth, textAlign: 'right' }),
      text(amountFormat.format(totalHours * hourlyRate), {
        width: amountWidth,
        textAlign: 'right',
      }),
    ],
    { ...numberStyle, fontWeight: 'bold', padding: { y: 3 }, graphics: ruleAbove },
  );

const document: DocumentDefinition = {
  margin: pageMargin,
  defaultStyle: bodyStyle,
  header: pageHeader('Layout'),
  footer: pageFooter,
  content: [
    title('Layout'),
    paragraph(
      'A document is made of blocks. A block is a rectangular area on the page that holds ' +
        'a piece of content, such as a paragraph or an image. The layout decides where each ' +
        'block goes and how much space it gets. By default, blocks are placed from top to ' +
        'bottom, and each one takes the full width. Two types of blocks arrange other ' +
        'blocks instead of holding content of their own.',
    ),

    heading('Rows and columns'),
    paragraph(
      'A columns block places its blocks side by side. A rows block stacks them, just like ' +
        'the content of the document. It is used to group blocks, for example to put ' +
        'several of them into a single column.',
    ),
    columns(
      [
        rows([
          caption('columns', { margin: { bottom: 3 } }),
          columns([box('first'), box('second'), box('third')]),
        ]),
        rows([
          caption('rows', { margin: { bottom: 3 } }),
          rows([box('first'), box('second'), box('third')]),
        ]),
      ],
      { gap: 12, margin: { y: 6 } },
    ),

    heading('Column widths'),
    paragraph([
      'A column with a fixed width takes exactly this width. A column with the width ',
      code('auto'),
      ' shrinks to its content. All other columns share the remaining space. A fraction ' +
        'such as ',
      code('2fr'),
      ' sets the share of a column. A column without a width is the same as a column with ',
      code('1fr'),
      '.',
    ]),
    columns(
      [
        box('width: 100', { width: 100 }),
        box("width: '3cm'", { width: '3cm' }),
        box("width: 'auto'", { width: 'auto' }),
        box('no width'),
        box('no width'),
      ],
      { margin: { y: 6 } },
    ),
    columns(
      [
        box("width: '1fr'", { width: '1fr' }),
        box("width: '2fr'", { width: '2fr' }),
        box("width: '3fr'", { width: '3fr' }),
      ],
      { margin: { y: 6 } },
    ),
    paragraph([
      'The property ',
      code('gap'),
      ' of a columns block sets the space between its columns.',
    ]),
    columns(
      [
        box("width: '1fr'", { width: '1fr' }),
        box("width: '2fr'", { width: '2fr' }),
        box("width: '3fr'", { width: '3fr' }),
      ],
      { gap: 12, margin: { y: 6 } },
    ),

    heading('Auto width'),
    paragraph([
      'Any block can have the width ',
      code('auto'),
      ', not only a column. The block is then as wide as its content, and the blocks inside ' +
        'fill this width. When the columns with the width ',
      code('auto'),
      ' do not all fit, they share the available width, but no column gets more than it needs.',
    ]),
    rows([box('a row with a longer text'), box("textAlign: 'right'", { textAlign: 'right' })], {
      width: 'auto',
      padding: 4,
      margin: { y: 6 },
      graphics: dashed,
    }),
    columns(
      [
        box("width: 'auto'", { width: 'auto' }),
        box("width: 'auto', with a text that is too long to fit into a single line", {
          width: 'auto',
        }),
        box(
          "width: 'auto', with a text that is even longer and so does not fit into a single " +
            'line either',
          { width: 'auto' },
        ),
      ],
      { margin: { y: 6 } },
    ),

    heading('Nesting'),
    paragraph(
      'A column can hold a rows block, and a row can hold a columns block. A block is as high ' +
        'as its content unless it has a fixed height.',
      // Keep the sample on the same page as its introduction
      { breakAfter: 'avoid', breakInside: 'avoid' },
    ),
    columns(
      [
        box('width: 90, height: 66', { width: 90, height: 66 }),
        rows([
          box('first row'),
          columns([box('left column'), box('right column'), box('width: 60', { width: 60 })]),
          box('last row', { height: 22 }),
        ]),
      ],
      { margin: { y: 6 } },
    ),

    heading('Margin and padding'),
    paragraph(
      'The margin is the space around a block, the padding is the space between its edges ' +
        'and its content. Graphics cover the padding, but not the margin. The vertical ' +
        'margins of adjacent blocks collapse, so the gap in the second sample is 12\u00a0pt, ' +
        'not 20\u00a0pt. The dashed frame shows the surrounding block.',
    ),
    columns(
      [
        rows(
          [
            box('margin: { x: 12, y: 10 }', { margin: { x: 12, y: 10 } }),
            box('margin: { left: 30 }', { margin: { left: 30 } }),
          ],
          { graphics: dashed },
        ),
        rows(
          [
            box('margin: { bottom: 12 }', { margin: { bottom: 12 } }),
            box('margin: { top: 8 }', { margin: { top: 8 } }),
          ],
          { margin: { x: 12 } },
        ),
        rows([
          box('padding: 12', { padding: 12 }),
          box('padding: { left: 30, y: 2 }', { padding: { left: 30, y: 2 } }),
        ]),
      ],
      { margin: { y: 6 } },
    ),

    heading('Vertical alignment'),
    paragraph('Columns that are shorter than their neighbors can be aligned vertically.'),
    columns(
      [
        box('This column has\nthree lines\nof text.'),
        box("verticalAlign: 'top'", { verticalAlign: 'top' }),
        box("verticalAlign: 'middle'", { verticalAlign: 'middle' }),
        box("verticalAlign: 'bottom'", { verticalAlign: 'bottom' }),
      ],
      { margin: { y: 6 } },
    ),

    // Keep the section together so that the table is not separated from its heading
    rows(
      [
        heading('Tables'),
        paragraph(
          'A table is a rows block with a columns block for each row. The columns line up ' +
            'because they have the same fixed widths in every row. The rules are graphics ' +
            'of the rows. Blocks are plain objects, so each row is created from the data ' +
            'by a function.',
        ),
        rows([tableHeader(), ...items.map(tableRow), totalRow()], { margin: { y: 8 } }),
      ],
      { breakInside: 'avoid' },
    ),
  ],
};

const pdfMaker = new PdfMaker();
await registerFonts(pdfMaker);
await writePdf('layout', await pdfMaker.makePdf(document));
