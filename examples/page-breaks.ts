import type { BlockInfo, DocumentDefinition, TextProps } from '../src/index.ts';
import { columns, line, PdfMaker, rows, text } from '../src/index.ts';
import { registerFonts, writePdf } from './common/setup.ts';
import {
  bodyStyle,
  code,
  colors,
  columnHeader,
  heading,
  pageFooter,
  pageHeader,
  pageMargin,
  paragraph,
  title,
} from './common/styles.ts';

// The data for the table: one entry per working day over nine weeks
type Entry = { date: Date; task: string; hours: number };

const tasks = ['Requirements workshop', 'Layout design', 'Implementation', 'Review and testing'];
const hoursPerDay = [6, 7.5, 8, 4, 5.5];
const hourlyRate = 95;

const entries: Entry[] = Array.from({ length: 45 }, (_, i) => ({
  // Skip the weekends, starting on Monday, March 2
  date: new Date(Date.UTC(2026, 2, 2 + i + 2 * Math.floor(i / 5))),
  task: tasks[Math.floor(i / 12)],
  hours: hoursPerDay[i % 5],
}));
const totalHours = entries.reduce((sum, entry) => sum + entry.hours, 0);

const dateFormat = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const amountFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

// Lining figures of equal width, so that the digits line up in the number columns
const numberStyle: TextProps = { fontFeatureSettings: { lnum: true, tnum: true } };

const ruleBelow = ({ width, height }: BlockInfo) => [
  line(0, height, width, height, { lineColor: colors.rule, lineWidth: 0.5 }),
];
const ruleAbove = ({ width }: BlockInfo) => [line(0, 0, width, 0, { lineWidth: 0.75 })];

// The table is built like the one in layout.ts, which explains the details
const dateWidth = 90;
const hoursWidth = 50;
const amountWidth = 80;

const tableHeader = () =>
  columns(
    [
      columnHeader('Date', { width: dateWidth }),
      columnHeader('Task'),
      columnHeader('Hours', { width: hoursWidth, textAlign: 'right' }),
      columnHeader('Amount', { width: amountWidth, textAlign: 'right' }),
    ],
    { padding: { y: 3 }, graphics: ruleBelow },
  );

const tableRow = ({ date, task, hours }: Entry) =>
  columns(
    [
      text(dateFormat.format(date), { width: dateWidth }),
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
    {
      ...numberStyle,
      fontWeight: 'bold',
      padding: { y: 3 },
      graphics: ruleAbove,
      // Keep the total on the same page as the last row
      breakBefore: 'avoid',
    },
  );

const document: DocumentDefinition = {
  margin: pageMargin,
  defaultStyle: bodyStyle,
  header: pageHeader('Page Breaks'),
  footer: pageFooter,
  content: [
    title('Page Breaks'),
    paragraph(
      'Content that does not fit on a page continues on the next one. A text block can break ' +
        'between its lines, a rows block between its rows. A columns block is never split.',
    ),

    heading('Tables that span pages'),
    paragraph([
      'This table is a rows block with a columns block for each row, as shown in the layout ' +
        'example. When a rows block breaks, the block given as ',
      code('insertAfterBreak'),
      ' is added at the top of the next page. Here, it repeats the column headers.',
    ]),
    rows([tableHeader(), ...entries.map(tableRow), totalRow()], {
      // A function creates a new header for each page
      insertAfterBreak: tableHeader,
      margin: { y: 8 },
    }),

    // A forced page break. The heading helper also sets breakAfter to 'avoid', which keeps
    // every heading on the same page as the block that follows it.
    heading('Forced page breaks', { breakBefore: 'always' }),
    paragraph([
      'This section starts on a new page, because its heading has ',
      code('breakBefore'),
      ' set to ',
      code('always'),
      '. In the same way, ',
      code('breakAfter'),
      ' ends the page after a block.',
    ]),

    heading('Keeping blocks together'),
    paragraph([
      'Setting ',
      code('breakBefore'),
      ' or ',
      code('breakAfter'),
      ' to ',
      code('avoid'),
      ' asks the layout not to break the page between a block and its neighbor. The ' +
        'headings in this document use it to stay with the paragraph that follows them, and ' +
        'the total of the table to stay with the last row.',
    ]),
    paragraph([
      'Setting ',
      code('breakInside'),
      ' to ',
      code('avoid'),
      ' asks the layout not to break the page between the lines of a text block, or the ' +
        'rows of a rows block. If there is not enough space left, the whole block moves to ' +
        'the next page.',
    ]),

    heading('Margins at page breaks'),
    paragraph(
      'The margins of a block are dropped next to a page break, so that the content always ' +
        'starts at the top of the page. Only the top margin after a forced break is kept.',
    ),
  ],
};

const pdfMaker = new PdfMaker();
await registerFonts(pdfMaker);
await writePdf('page-breaks', await pdfMaker.makePdf(document));
