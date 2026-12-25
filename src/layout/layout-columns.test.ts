import { beforeEach, describe, expect, it } from 'vitest';

import type { Box } from '../box.ts';
import { FontStore } from '../font-store.ts';
import type { MakerCtx } from '../maker-ctx.ts';
import type { Block, ColumnsBlock } from '../read/read-block.ts';
import { extractTextRows, fakeFont, fakeImage, range, span } from '../test/test-utils.ts';
import { layoutColumnsContent, measureColumnsContent } from './layout-columns.ts';

describe('layout-columns', () => {
  let ctx: MakerCtx;
  let box: Box;

  beforeEach(() => {
    const fontStore = new FontStore();
    fontStore.selectFont = () => {
      return Promise.resolve(fakeFont('Test'));
    };
    ctx = { fontStore } as MakerCtx;
    box = { x: 20, y: 30, width: 400, height: 700 };
  });

  describe('layoutColumnsContent', () => {
    it('creates empty frame for empty columns array', async () => {
      const block: ColumnsBlock = { type: 'columns', columns: [] };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame).toEqual({ children: [], width: box.width, height: 0 });
    });

    it('creates child for column with fixed width and height', async () => {
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [{ type: 'empty', width: 100, height: 50 }],
      };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame).toEqual({
        children: [{ x: 20, y: 30, width: 100, height: 50 }],
        width: box.width,
        height: 50,
      });
    });

    it('does not include block padding in height of frame', async () => {
      const padding = { left: 1, right: 2, top: 3, bottom: 4 };
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [{ type: 'empty', width: 100, height: 50 }],
        padding,
      };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.height).toEqual(50);
    });

    it('keeps the fixed width of columns in auto width block', async () => {
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('foo')], width: 50 }, // column with fixed width
          { type: 'text', text: [span('bar')] }, // flexible column
        ],
        autoWidth: true,
      };

      const { frame, remainder } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ width: 50 }), // keeps fixed width
        expect.objectContaining({ width: 30 }), // intrinsic width
      ]);
      expect(remainder).toBeUndefined();
    });

    it('gives auto width columns the width they need if they fit', async () => {
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('foo bar')], autoWidth: true },
          { type: 'text', text: [span('lorem ipsum dolor')], autoWidth: true },
          { type: 'text', text: [span('baz')] },
        ],
      };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 70, height: 10 }),
        expect.objectContaining({ x: 20 + 70, width: 170, height: 10 }),
        expect.objectContaining({ x: 20 + 70 + 170, width: 400 - 70 - 170, height: 10 }),
      ]);
    });

    it("shares the width among auto width columns that don't fit", async () => {
      const longText = range(20)
        .map(() => 'lorem')
        .join(' ');
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span(longText)], autoWidth: true },
          { type: 'text', text: [span(longText)], autoWidth: true },
        ],
      };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      // each column may use 200, which fits 3 words in a line
      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 200, height: 70 }),
        expect.objectContaining({ x: 20 + 200, width: 200, height: 70 }),
      ]);
    });

    it('does not give an auto width column more than it needs', async () => {
      const longText = range(20)
        .map(() => 'lorem')
        .join(' ');
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('foo')], autoWidth: true },
          { type: 'text', text: [span(longText)], autoWidth: true },
        ],
      };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      // the second column may use 370, which fits 6 words in a line
      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 30, height: 10 }),
        expect.objectContaining({ x: 20 + 30, width: 370, height: 40 }),
      ]);
    });

    it('leaves room for the longest word of flexible columns', async () => {
      const longText = range(20)
        .map(() => 'lorem')
        .join(' ');
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span(longText)], autoWidth: true },
          { type: 'text', text: [span('foo barbaz')] },
        ],
      };
      box.width = 410;

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: expect.closeTo(350, 3) }),
        expect.objectContaining({
          x: expect.closeTo(20 + 350, 3),
          width: expect.closeTo(60, 3),
          height: 20,
        }),
      ]);
    });

    it('leaves room for the margins of all columns', async () => {
      const longText = range(20)
        .map(() => 'lorem')
        .join(' ');
      const margin = { left: 10, right: 10, top: 0, bottom: 0 };
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span(longText)], autoWidth: true, margin },
          { type: 'text', text: [span(longText)], autoWidth: true, margin },
          { type: 'empty', margin },
        ],
      };
      box.width = 460; // 400 without margins

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20 + 10, width: expect.closeTo(200, 3) }),
        expect.objectContaining({
          x: expect.closeTo(20 + 10 + 200 + 20, 3),
          width: expect.closeTo(200, 3),
        }),
        expect.objectContaining({
          x: expect.closeTo(20 + 10 + 200 + 20 + 200 + 20, 3),
          width: expect.closeTo(0, 3),
        }),
      ]);
    });

    it("gives auto width columns their smallest width if that doesn't fit", async () => {
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('lorem ipsum')], autoWidth: true },
          { type: 'text', text: [span('foo bar')], autoWidth: true },
        ],
      };
      box.width = 60;

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 50, height: 20 }),
        expect.objectContaining({ x: 20 + 50, width: 30, height: 20 }),
      ]);
    });

    it('leaves room for flexible columns to fit their longest word at equal shares', async () => {
      const longText = range(20)
        .map(() => 'lorem')
        .join(' ');
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span(longText)], autoWidth: true },
          { type: 'text', text: [span('w'.repeat(10))] },
          { type: 'text', text: [span('a')] },
        ],
      };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: expect.closeTo(200, 3) }),
        expect.objectContaining({ x: expect.closeTo(20 + 200, 3), width: expect.closeTo(100, 3) }),
        expect.objectContaining({ x: expect.closeTo(20 + 300, 3), width: expect.closeTo(100, 3) }),
      ]);
    });

    it('leaves room for the padding of flexible columns', async () => {
      const longText = range(20)
        .map(() => 'lorem')
        .join(' ');
      const padding = { left: 15, right: 15, top: 0, bottom: 0 };
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span(longText)], autoWidth: true },
          { type: 'text', text: [span('w'.repeat(10))], padding },
          { type: 'text', text: [span('a')] },
        ],
      };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: expect.closeTo(140, 3) }),
        expect.objectContaining({ x: expect.closeTo(20 + 140, 3), width: expect.closeTo(130, 3) }),
        expect.objectContaining({ x: expect.closeTo(20 + 270, 3), width: expect.closeTo(130, 3) }),
      ]);
    });

    it('leaves less room for flexible columns with a negative margin', async () => {
      const longText = range(20)
        .map(() => 'lorem')
        .join(' ');
      const margin = { left: -20, right: -20, top: 0, bottom: 0 };
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span(longText)], autoWidth: true },
          { type: 'text', text: [span('w'.repeat(10))], margin },
          { type: 'text', text: [span('a')] },
        ],
      };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: expect.closeTo(280, 3) }),
        expect.objectContaining({ x: expect.closeTo(20 + 260, 3), width: expect.closeTo(100, 3) }),
        expect.objectContaining({ x: expect.closeTo(20 + 340, 3), width: expect.closeTo(60, 3) }),
      ]);
    });

    it("shares the width equally if the longest word of a flexible column doesn't fit", async () => {
      const longText = range(20)
        .map(() => 'lorem')
        .join(' ');
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span(longText)], autoWidth: true },
          { type: 'text', text: [span('w'.repeat(20))] },
          { type: 'text', text: [span('a')] },
        ],
      };
      box.width = 300;

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 50 }),
        expect.objectContaining({ x: 20 + 50, width: 125 }),
        expect.objectContaining({ x: 20 + 50 + 125, width: 125 }),
      ]);
    });

    it('does not let a large image take the width from auto width columns', async () => {
      ctx.imageLoader = () => Promise.resolve(fakeImage(2000, 1000));
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          {
            type: 'text',
            text: [span('aaaa bbbb cccc dddd eeee ffff gggg hhhh')],
            autoWidth: true,
          },
          { type: 'image', image: 'img', autoWidth: true },
        ],
      };
      box.width = 500;

      const { frame } = await layoutColumnsContent(block, box, ctx);

      // each column may use 250, which fits 5 words in a line
      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 250, height: 20 }),
        expect.objectContaining({ x: 20 + 250, width: expect.closeTo(250, 3) }),
      ]);
    });

    it('does not shrink a small image next to a long text', async () => {
      ctx.imageLoader = () => Promise.resolve(fakeImage(100, 50));
      const longText = range(20)
        .map(() => 'lorem')
        .join(' ');
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'image', image: 'img', autoWidth: true },
          { type: 'text', text: [span(longText)], autoWidth: true },
        ],
      };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 100, height: 50 }),
        expect.objectContaining({ x: 20 + 100, width: 300 }),
      ]);
    });

    it('shares the width among nested blocks with auto width', async () => {
      const longText = range(20)
        .map(() => 'lorem')
        .join(' ');
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          {
            type: 'rows',
            rows: [
              { type: 'text', text: [span('lorem ipsum dolor')] },
              { type: 'text', text: [span('foo')] },
            ],
            autoWidth: true,
          },
          { type: 'text', text: [span(longText)], autoWidth: true },
        ],
      };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      // the rows need 170, which leaves 230 for the text
      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 170, height: 20 }),
        expect.objectContaining({ x: 20 + 170, width: 230, height: 50 }),
      ]);
    });

    it('gives auto width columns their smallest width if there is no width left', async () => {
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'empty', width: 100 },
          { type: 'text', text: [span('foo bar')], autoWidth: true },
          { type: 'text', text: [span('baz')] },
        ],
      };
      box.width = 50;

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 100 }),
        expect.objectContaining({ x: 20 + 100, width: 30, height: 20 }),
        expect.objectContaining({ x: 20 + 100 + 30, width: 0 }),
      ]);
    });

    it('breaks at a soft hyphen in a padded column at its smallest width', async () => {
      // with these numbers, subtracting the padding yields a width just below the measured one
      const padding = { left: 0.84, right: 0.51, top: 0, bottom: 0 };
      const attrs = { fontSize: 7.7 };
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('eeeeeeeeee\u00addddddd', attrs)], autoWidth: true, padding },
          { type: 'text', text: [span('xxxxxxxxxx yyyyyyyyyy', attrs)], autoWidth: true },
        ],
      };
      box.width = 150;

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(extractTextRows(frame.children![0])).toEqual(['eeeeeeeeee-', 'dddddd']);
    });

    it('breaks at a soft hyphen in a padded flexible column at its smallest width', async () => {
      ctx.imageLoader = () => Promise.resolve(fakeImage(2000, 1000));
      const padding = { left: 0.37, right: 1.23, top: 0, bottom: 0 };
      const text = [span('Donaudampf\u00adschiff', { fontSize: 7.7 })];
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'image', image: 'img', autoWidth: true },
          { type: 'text', text, padding },
        ],
      };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(extractTextRows(frame.children![1])).toEqual(['Donaudampf-', 'schiff']);
    });

    it('sizes columns of auto width block by their content', async () => {
      const longText = range(20)
        .map(() => 'lorem')
        .join(' ');
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('foo')] },
          { type: 'text', text: [span(longText)] },
        ],
        autoWidth: true,
      };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 30, height: 10 }),
        expect.objectContaining({ x: 20 + 30, width: 370, height: 40 }),
      ]);
    });

    it('respects column margin', async () => {
      const margin = { left: 5, right: 6, top: 7, bottom: 8 };
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [{ type: 'empty', width: 100, height: 50, margin }],
      };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame).toEqual({
        children: [{ x: 20 + 5, y: 30 + 7, width: 100, height: 50 }],
        width: box.width,
        height: 50 + 7 + 8,
      });
    });

    it('creates children for multiple columns with fixed size and margins', async () => {
      const margin = { left: 5, right: 6, top: 7, bottom: 8 };
      const columns: Block[] = [
        { type: 'empty', width: 100, height: 50, margin },
        { type: 'empty', width: 100, height: 50, margin },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame).toEqual({
        children: [
          { x: 20 + 5, y: 30 + 7, width: 100, height: 50 },
          { x: 20 + 5 + 100 + 6 + 5, y: 30 + 7, width: 100, height: 50 },
        ],
        width: box.width,
        height: 50 + 7 + 8,
      });
    });

    it('distributes space evenly across flexible columns', async () => {
      const margin = { left: 5, right: 6, top: 7, bottom: 8 };
      const columns: Block[] = [
        { type: 'text', text: [span('Column One')], margin },
        { type: 'text', text: [span('Column Two')], margin },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame).toEqual({
        children: [
          expect.objectContaining({ x: 20 + 5, y: 30 + 7, width: 200 - 5 - 6, height: 10 }),
          expect.objectContaining({ x: 20 + 200 + 5, y: 30 + 7, width: 200 - 5 - 6, height: 10 }),
        ],
        width: box.width,
        height: 10 + 7 + 8,
      });
    });

    it('distributes remaining space across flexible columns', async () => {
      const margin = { left: 5, right: 6, top: 7, bottom: 8 };
      const columns: Block[] = [
        { type: 'empty', width: 89, height: 25, margin }, // 89 + 5 + 6 amounts to a column width of 100
        { type: 'text', text: [span('Column One')], margin },
        { type: 'text', text: [span('Column Two')], margin },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame).toEqual({
        children: [
          expect.objectContaining({ x: 20 + 5, y: 30 + 7, width: 89, height: 25 }),
          expect.objectContaining({ x: 20 + 100 + 5, y: 30 + 7, width: 150 - 5 - 6, height: 10 }),
          expect.objectContaining({ x: 20 + 250 + 5, y: 30 + 7, width: 150 - 5 - 6, height: 10 }),
        ],
        width: box.width,
        height: 25 + 7 + 8,
      });
    });

    it('divides the width by the fractions of columns', async () => {
      const columns: Block[] = [
        { type: 'text', text: [span('Column One')], fraction: 1 },
        { type: 'text', text: [span('Column Two')], fraction: 3 },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 100 }),
        expect.objectContaining({ x: 20 + 100, width: 300 }),
      ]);
    });

    it('treats columns without a width like a fraction of 1', async () => {
      const columns: Block[] = [
        { type: 'text', text: [span('Column One')] },
        { type: 'text', text: [span('Column Two')], fraction: 3 },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 100 }),
        expect.objectContaining({ x: 20 + 100, width: 300 }),
      ]);
    });

    it('divides the width that is left by fixed and auto width columns', async () => {
      const columns: Block[] = [
        { type: 'empty', width: 70 },
        { type: 'text', text: [span('foo')], autoWidth: true },
        { type: 'text', text: [span('Column One')], fraction: 2 },
        { type: 'text', text: [span('Column Two')], fraction: 1 },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 70 }),
        expect.objectContaining({ x: 20 + 70, width: expect.closeTo(30, 3) }),
        expect.objectContaining({ x: expect.closeTo(20 + 100, 3), width: expect.closeTo(200, 3) }),
        expect.objectContaining({ x: expect.closeTo(20 + 300, 3), width: expect.closeTo(100, 3) }),
      ]);
    });

    it('includes the margin in the share of a column with a fraction', async () => {
      const margin = { left: 5, right: 6, top: 7, bottom: 8 };
      const columns: Block[] = [
        { type: 'text', text: [span('Column One')], fraction: 1, margin },
        { type: 'text', text: [span('Column Two')], fraction: 3, margin },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20 + 5, width: 100 - 5 - 6 }),
        expect.objectContaining({ x: 20 + 100 + 5, width: 300 - 5 - 6 }),
      ]);
    });

    it('does not give a column with a fraction less than its margin', async () => {
      const margin = { left: 30, right: 30, top: 0, bottom: 0 };
      const columns: Block[] = [
        { type: 'text', text: [span('Column One')], fraction: 1, margin },
        { type: 'text', text: [span('Column Two')], fraction: 9 },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20 + 30, width: 0 }),
        expect.objectContaining({ x: 20 + 60, width: 340 }),
      ]);
    });

    it('does not give a column with a fraction less than its margin and padding', async () => {
      const margin = { left: 30, right: 30, top: 0, bottom: 0 };
      const padding = { left: 10, right: 10, top: 0, bottom: 0 };
      const columns: Block[] = [
        { type: 'text', text: [span('Column One')], fraction: 1, margin, padding },
        { type: 'text', text: [span('Column Two')], fraction: 9 },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20 + 30, width: 20 }),
        expect.objectContaining({ x: 20 + 80, width: 320 }),
      ]);
    });

    it('widens a column with a fraction by its one-sided negative margin', async () => {
      const margin = { left: -50, right: 0, top: 0, bottom: 0 };
      const columns: Block[] = [
        { type: 'text', text: [span('Column One')], fraction: 1, margin },
        { type: 'text', text: [span('Column Two')], fraction: 1 },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20 - 50, width: 200 + 50 }),
        expect.objectContaining({ x: 20 + 200, width: 200 }),
      ]);
    });

    it('gives columns with a fraction no width if fixed columns take it all', async () => {
      const columns: Block[] = [
        { type: 'empty', width: 500 },
        { type: 'text', text: [span('Column Two')], fraction: 1 },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 500 }),
        expect.objectContaining({ x: 20 + 500, width: 0 }),
      ]);
    });

    it('widens a column with a fraction by its negative margin', async () => {
      const margin = { left: -10, right: -10, top: 0, bottom: 0 };
      const columns: Block[] = [
        { type: 'text', text: [span('Column One')], fraction: 1, margin },
        { type: 'text', text: [span('Column Two')], fraction: 1 },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20 - 10, width: 200 + 20 }),
        expect.objectContaining({ x: 20 + 200, width: 200 }),
      ]);
    });

    it('does not widen a column with a fraction for a long word', async () => {
      const columns: Block[] = [
        { type: 'text', text: [span('w'.repeat(20))], fraction: 1 },
        { type: 'text', text: [span('a')], fraction: 3 },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 100 }),
        expect.objectContaining({ x: 20 + 100, width: 300 }),
      ]);
    });

    it('divides the width by very small fractions', async () => {
      const columns: Block[] = [
        { type: 'text', text: [span('Column One')], fraction: 1e-322 },
        { type: 'text', text: [span('Column Two')], fraction: 1e-322 },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 200 }),
        expect.objectContaining({ x: 20 + 200, width: 200 }),
      ]);
    });

    it('divides the width by the fractions next to an auto width column', async () => {
      const columns: Block[] = [
        { type: 'text', text: [span('foo')], autoWidth: true },
        { type: 'text', text: [span('w'.repeat(20))], fraction: 1 },
        { type: 'text', text: [span('a')], fraction: 3 },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 30 }),
        expect.objectContaining({ x: 20 + 30, width: 92.5 }),
        expect.objectContaining({ x: 20 + 30 + 92.5, width: 277.5 }),
      ]);
    });

    it('leaves room for the longest word of a column at its fraction', async () => {
      const longText = range(20)
        .map(() => 'lorem')
        .join(' ');
      const columns: Block[] = [
        { type: 'text', text: [span(longText)], autoWidth: true },
        { type: 'text', text: [span('w'.repeat(5))], fraction: 1 },
        { type: 'text', text: [span('a')], fraction: 3 },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: expect.closeTo(200, 3) }),
        expect.objectContaining({ x: expect.closeTo(20 + 200, 3), width: expect.closeTo(50, 3) }),
        expect.objectContaining({ x: expect.closeTo(20 + 250, 3), width: expect.closeTo(150, 3) }),
      ]);
    });

    it('sizes columns with a fraction by their content in auto width block', async () => {
      const columns: Block[] = [
        { type: 'text', text: [span('foo')], fraction: 3 },
        { type: 'text', text: [span('foobar')], fraction: 1 },
      ];
      const block: ColumnsBlock = { type: 'columns', columns, autoWidth: true };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: expect.closeTo(30, 3) }),
        expect.objectContaining({ x: expect.closeTo(20 + 30, 3), width: expect.closeTo(60, 3) }),
      ]);
    });

    it('leaves room for the fractions of a nested columns block', async () => {
      const longText = range(20)
        .map(() => 'lorem')
        .join(' ');
      const nested: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('w'.repeat(5))], fraction: 1 },
          { type: 'text', text: [span('a')], fraction: 3 },
        ],
      };
      const columns: Block[] = [{ type: 'text', text: [span(longText)], autoWidth: true }, nested];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: expect.closeTo(200, 3) }),
        expect.objectContaining({
          x: expect.closeTo(20 + 200, 3),
          width: expect.closeTo(200, 3),
          children: [
            expect.objectContaining({ x: 0, width: expect.closeTo(50, 3), height: 10 }),
            expect.objectContaining({ x: expect.closeTo(50, 3), width: expect.closeTo(150, 3) }),
          ],
        }),
      ]);
    });

    it('sizes an auto width column by the fractions of a columns block inside', async () => {
      const nested: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('aaaa')] },
          { type: 'text', text: [span('a')] },
        ],
      };
      const columns: Block[] = [{ type: 'rows', rows: [nested], autoWidth: true }];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: expect.closeTo(80, 3), height: 10 }),
      ]);
    });

    it('gives auto width columns their smallest width if nested fractions need more', async () => {
      const nested: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('Total')], fraction: 1 },
          { type: 'text', text: [span('12.50')], fraction: 9 },
        ],
      };
      const columns: Block[] = [
        { type: 'text', text: [span('short label')], autoWidth: true },
        nested,
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 50, height: 20 }),
        expect.objectContaining({ x: 20 + 50, width: 350 }),
      ]);
    });

    it('puts the gap between columns', async () => {
      const columns: Block[] = [
        { type: 'empty', width: 100 },
        { type: 'empty', width: 50 },
        { type: 'empty', width: 30 },
      ];
      const block: ColumnsBlock = { type: 'columns', columns, gap: 10 };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 100 }),
        expect.objectContaining({ x: 20 + 100 + 10, width: 50 }),
        expect.objectContaining({ x: 20 + 100 + 10 + 50 + 10, width: 30 }),
      ]);
      expect(frame.width).toEqual(box.width);
    });

    it('takes the gaps off the width before dividing it by the fractions', async () => {
      const columns: Block[] = [
        { type: 'text', text: [span('Column One')], fraction: 1 },
        { type: 'text', text: [span('Column Two')], fraction: 2 },
        { type: 'text', text: [span('Column Three')] },
      ];
      const block: ColumnsBlock = { type: 'columns', columns, gap: 20 };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 90 }),
        expect.objectContaining({ x: 20 + 90 + 20, width: 180 }),
        expect.objectContaining({ x: 20 + 90 + 20 + 180 + 20, width: 90 }),
      ]);
    });

    it('adds the gap to the margins of columns', async () => {
      const margin = { left: 5, right: 6, top: 0, bottom: 0 };
      const columns: Block[] = [
        { type: 'text', text: [span('Column One')], margin },
        { type: 'text', text: [span('Column Two')], margin },
      ];
      const block: ColumnsBlock = { type: 'columns', columns, gap: 20 };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20 + 5, width: 190 - 5 - 6 }),
        expect.objectContaining({ x: 20 + 190 + 20 + 5, width: 190 - 5 - 6 }),
      ]);
    });

    it('leaves room for the gaps next to auto width columns', async () => {
      const longText = range(20)
        .map(() => 'lorem')
        .join(' ');
      const columns: Block[] = [
        { type: 'text', text: [span(longText)], autoWidth: true },
        { type: 'text', text: [span('w'.repeat(10))] },
        { type: 'text', text: [span('a')] },
      ];
      const block: ColumnsBlock = { type: 'columns', columns, gap: 20 };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: expect.closeTo(160, 3) }),
        expect.objectContaining({ x: expect.closeTo(20 + 180, 3), width: expect.closeTo(100, 3) }),
        expect.objectContaining({ x: expect.closeTo(20 + 300, 3), width: expect.closeTo(100, 3) }),
      ]);
    });

    it('puts the gap between the columns of an auto width block', async () => {
      const columns: Block[] = [
        { type: 'text', text: [span('foo')] },
        { type: 'text', text: [span('foobar')] },
      ];
      const block: ColumnsBlock = { type: 'columns', columns, gap: 10, autoWidth: true };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: expect.closeTo(30, 3) }),
        expect.objectContaining({
          x: expect.closeTo(20 + 30 + 10, 3),
          width: expect.closeTo(60, 3),
        }),
      ]);
    });

    it('gives columns no width if the gaps take it all', async () => {
      const columns: Block[] = [
        { type: 'text', text: [span('Column One')] },
        { type: 'text', text: [span('Column Two')] },
        { type: 'text', text: [span('Column Three')] },
      ];
      const block: ColumnsBlock = { type: 'columns', columns, gap: 250 };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ x: 20, width: 0 }),
        expect.objectContaining({ x: 20 + 250, width: 0 }),
        expect.objectContaining({ x: 20 + 250 + 250, width: 0 }),
      ]);
    });

    it('ignores the gap for an empty columns array', async () => {
      const block: ColumnsBlock = { type: 'columns', columns: [], gap: 20 };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame).toEqual({ children: [], width: box.width, height: 0 });
    });

    it('ignores the gap for a single column', async () => {
      const columns: Block[] = [{ type: 'text', text: [span('Column One')] }];
      const block: ColumnsBlock = { type: 'columns', columns, gap: 20 };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame.children).toEqual([expect.objectContaining({ x: 20, width: 400 })]);
    });

    it('fits columns into given width', async () => {
      const margin = { left: 5, right: 6, top: 7, bottom: 8 };
      const columns: Block[] = [
        { type: 'text', text: [span('Column One')], margin },
        { type: 'text', text: [span('Column Two')], margin },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame).toEqual({
        children: [
          expect.objectContaining({ x: 20 + 5, y: 30 + 7, width: 200 - 5 - 6, height: 10 }),
          expect.objectContaining({ x: 20 + 200 + 5, y: 30 + 7, width: 200 - 5 - 6, height: 10 }),
        ],
        width: box.width,
        height: 25,
      });
    });

    it('respects vertical alignment', async () => {
      const columns: Block[] = [
        { type: 'text', text: [span('Column One')], height: 100 },
        { type: 'text', text: [span('Column Two')], verticalAlign: 'middle' },
        { type: 'text', text: [span('Column Three')], verticalAlign: 'bottom' },
      ];
      const block: ColumnsBlock = { type: 'columns', columns };

      const { frame } = await layoutColumnsContent(block, box, ctx);

      expect(frame).toEqual({
        children: [
          expect.objectContaining({ y: box.y, height: 100 }),
          expect.objectContaining({ y: box.y + (100 - 10) / 2, height: 10 }),
          expect.objectContaining({ y: box.y + 100 - 10, height: 10 }),
        ],
        width: box.width,
        height: 100,
      });
    });
  });

  describe('measureColumnsContent', () => {
    it('returns zero for empty columns', async () => {
      const block: ColumnsBlock = { type: 'columns', columns: [] };

      expect(await measureColumnsContent(block, ctx)).toEqual({ min: 0, max: 0 });
    });

    it('returns sum of columns, including margins, for auto width block', async () => {
      const margin = { left: 5, right: 6, top: 7, bottom: 8 };
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('foo bar')], margin },
          { type: 'text', text: [span('baz')], width: 100 },
        ],
        autoWidth: true,
      };

      expect(await measureColumnsContent(block, ctx)).toEqual({
        min: 30 + 11 + 100,
        max: 70 + 11 + 100,
      });
    });

    it('includes the gaps between columns', async () => {
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('foo bar')] },
          { type: 'text', text: [span('baz')] },
          { type: 'empty', width: 100 },
        ],
        gap: 10,
        autoWidth: true,
      };

      expect(await measureColumnsContent(block, ctx)).toEqual({
        min: 30 + 10 + 30 + 10 + 100,
        max: 70 + 10 + 30 + 10 + 100,
      });
    });

    it('returns the width that columns need to fit at their fractions', async () => {
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('foo bar')], fraction: 1 },
          { type: 'text', text: [span('a')], fraction: 3 },
        ],
      };

      expect(await measureColumnsContent(block, ctx)).toEqual({
        min: expect.closeTo(30 * 4, 3),
        max: expect.closeTo(70 * 4, 3),
      });
    });

    it('treats columns without a width like a fraction of 1', async () => {
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('foo bar')] },
          { type: 'text', text: [span('a')] },
        ],
      };

      expect(await measureColumnsContent(block, ctx)).toEqual({
        min: expect.closeTo(30 * 2, 3),
        max: expect.closeTo(70 * 2, 3),
      });
    });

    it('includes the margin in the share of a column with a fraction', async () => {
      const margin = { left: 5, right: 6, top: 7, bottom: 8 };
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('foo')], margin },
          { type: 'text', text: [span('a')] },
        ],
      };

      expect(await measureColumnsContent(block, ctx)).toEqual({
        min: expect.closeTo((30 + 11) * 2, 3),
        max: expect.closeTo((30 + 11) * 2, 3),
      });
    });

    it('includes the padding in the share of a column with a fraction', async () => {
      const padding = { left: 5, right: 6, top: 7, bottom: 8 };
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('foo')], padding },
          { type: 'text', text: [span('a')] },
        ],
      };

      expect(await measureColumnsContent(block, ctx)).toEqual({
        min: expect.closeTo((30 + 11) * 2, 3),
        max: expect.closeTo((30 + 11) * 2, 3),
      });
    });

    it('ignores a column with a fraction that needs no width for its negative margin', async () => {
      const margin = { left: -20, right: -20, top: 0, bottom: 0 };
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('foo')], margin },
          { type: 'text', text: [span('a')] },
        ],
      };

      expect(await measureColumnsContent(block, ctx)).toEqual({
        min: expect.closeTo(10 * 2, 3),
        max: expect.closeTo(10 * 2, 3),
      });
    });

    it('multiplies the fractions of nested columns blocks', async () => {
      const nested: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('foo bar')], fraction: 1 },
          { type: 'text', text: [span('a')], fraction: 3 },
        ],
        fraction: 1,
      };
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [nested, { type: 'text', text: [span('a')], fraction: 2 }],
      };

      expect(await measureColumnsContent(block, ctx)).toEqual({
        min: expect.closeTo(30 * 4 * 3, 3),
        max: expect.closeTo(70 * 4 * 3, 3),
      });
    });

    it('adds fixed and auto width columns to the width of columns with a fraction', async () => {
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'empty', width: 100 },
          { type: 'text', text: [span('foo bar')], autoWidth: true },
          { type: 'text', text: [span('foo')] },
          { type: 'text', text: [span('a')] },
        ],
        gap: 10,
      };

      expect(await measureColumnsContent(block, ctx)).toEqual({
        min: expect.closeTo(100 + 30 + 30 * 2 + 30, 3),
        max: expect.closeTo(100 + 70 + 30 * 2 + 30, 3),
      });
    });
  });
});
