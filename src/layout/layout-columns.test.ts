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

    it('returns frame with fixed width for block with auto width', async () => {
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [{ type: 'empty', width: 100, height: 50 }],
        autoWidth: true,
      };

      const { frame, remainder } = await layoutColumnsContent(block, box, ctx);

      expect(frame).toEqual(expect.objectContaining({ width: 100, height: 50 }));
      expect(remainder).toBeUndefined();
    });

    it("passes auto width down to children that don't have a fixed width", async () => {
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
      expect(frame.width).toEqual(30 + 50);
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
        expect.objectContaining({ x: 20, width: 170, height: 70 }),
        expect.objectContaining({ x: 20 + 170, width: 170, height: 70 }),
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
        expect.objectContaining({ x: 20 + 30, width: 350, height: 40 }),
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
        expect.objectContaining({ x: 20, width: 350 }),
        expect.objectContaining({ x: 20 + 350, width: expect.closeTo(60, 3), height: 20 }),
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
        expect.objectContaining({ x: 20 + 10, width: 170 }),
        expect.objectContaining({ x: 20 + 10 + 170 + 20, width: 170 }),
        expect.objectContaining({ x: 20 + 10 + 170 + 20 + 170 + 20, width: 60 }),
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

    it('gives each flexible column at least its longest word', async () => {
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
        expect.objectContaining({ x: 20 + 50, width: expect.closeTo(200, 3), height: 10 }),
        expect.objectContaining({
          x: expect.closeTo(20 + 50 + 200, 3),
          width: expect.closeTo(50, 3),
        }),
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
        expect.objectContaining({ x: 20, width: 240, height: 20 }),
        expect.objectContaining({ x: 20 + 240, width: expect.closeTo(250, 3) }),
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
        expect.objectContaining({ x: 20 + 100, width: 290 }),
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

    it('gives columns their smallest width if there is no width left', async () => {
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
        expect.objectContaining({ x: 20 + 100 + 30, width: expect.closeTo(30, 3), height: 10 }),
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
        expect.objectContaining({ x: 20 + 30, width: 350, height: 40 }),
      ]);
      expect(frame.width).toEqual(380);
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

    it('returns sum of columns, including margins', async () => {
      const margin = { left: 5, right: 6, top: 7, bottom: 8 };
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('foo bar')], margin },
          { type: 'text', text: [span('baz')], width: 100 },
        ],
      };

      expect(await measureColumnsContent(block, ctx)).toEqual({
        min: 30 + 11 + 100,
        max: 70 + 11 + 100,
      });
    });
  });
});
