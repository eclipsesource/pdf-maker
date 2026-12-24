import { beforeEach, describe, expect, it } from 'vitest';

import type { Box } from '../box.ts';
import { FontStore } from '../font-store.ts';
import type { Frame } from '../frame.ts';
import type { MakerCtx } from '../maker-ctx.ts';
import type { Block, RowsBlock, ShapedTextBlock } from '../read/read-block.ts';
import { extractTextRows, fakeFont, range, span } from '../test/test-utils.ts';
import { getGlyphRunText } from '../text.ts';
import { layoutRowsContent, measureRowsContent } from './layout-rows.ts';

describe('layout-rows', () => {
  let ctx: MakerCtx;
  let box: Box;

  beforeEach(() => {
    const fontStore = new FontStore();
    fontStore.selectFont = () => Promise.resolve(fakeFont('Test'));
    ctx = { fontStore } as MakerCtx;
    box = { x: 20, y: 30, width: 400, height: 700 };
  });

  describe('layoutRowsContent', () => {
    it('creates empty frame for empty rows array', async () => {
      const block: RowsBlock = { type: 'rows', rows: [] };

      const { frame, remainder } = await layoutRowsContent(block, box, ctx);

      expect(frame).toEqual({ children: [], width: box.width, height: 0 });
      expect(remainder).toBeUndefined();
    });

    it('creates empty frame for empty rows array with auto width', async () => {
      const block: RowsBlock = { type: 'rows', rows: [], autoWidth: true };

      const { frame } = await layoutRowsContent(block, box, ctx);

      expect(frame).toEqual({ children: [], width: 0, height: 0 });
    });

    it('creates child for row with fixed width and height', async () => {
      const block: RowsBlock = { type: 'rows', rows: [{ type: 'empty', width: 100, height: 50 }] };

      const { frame, remainder } = await layoutRowsContent(block, box, ctx);

      expect(frame).toEqual({
        children: [{ x: 20, y: 30, width: 100, height: 50 }],
        width: box.width,
        height: 50,
      });
      expect(remainder).toBeUndefined();
    });

    it('does not include block padding in height of frame', async () => {
      const padding = { left: 1, right: 2, top: 3, bottom: 4 };
      const block: RowsBlock = {
        type: 'rows',
        rows: [{ type: 'empty', width: 100, height: 50 }],
        padding,
      };

      const { frame, remainder } = await layoutRowsContent(block, box, ctx);

      expect(frame.height).toEqual(50);
      expect(remainder).toBeUndefined();
    });

    it('returns frame with fixed width for block with auto width', async () => {
      const block: RowsBlock = {
        type: 'rows',
        rows: [{ type: 'empty', width: 100, height: 50 }],
        autoWidth: true,
      };

      const { frame, remainder } = await layoutRowsContent(block, box, ctx);

      expect(frame).toEqual(expect.objectContaining({ width: 100, height: 50 }));
      expect(remainder).toBeUndefined();
    });

    it("passes auto width down to children that don't have a fixed width", async () => {
      const block: RowsBlock = {
        type: 'rows',
        rows: [
          { type: 'text', text: [span('foo')] },
          { type: 'text', text: [span('bar')], width: 50 },
        ],
        autoWidth: true,
      };

      const { frame, remainder } = await layoutRowsContent(block, box, ctx);

      expect(frame.children).toEqual([
        expect.objectContaining({ width: 30 }), // intrinsic width
        expect.objectContaining({ width: 50 }), // keeps fixed width
      ]);
      expect(frame.width).toEqual(50); // max width of children
      expect(remainder).toBeUndefined();
    });

    it('respects row margin', async () => {
      const margin = { left: 5, right: 6, top: 7, bottom: 8 };
      const block: RowsBlock = {
        type: 'rows',
        rows: [{ type: 'empty', width: 100, height: 50, margin }],
      };

      const { frame, remainder } = await layoutRowsContent(block, box, ctx);

      expect(frame).toEqual({
        children: [{ x: 20 + 5, y: 30 + 7, width: 100, height: 50 }],
        width: box.width,
        height: 50 + 7 + 8,
      });
      expect(remainder).toBeUndefined();
    });

    it('creates children for multiple rows with fixed size and margin', async () => {
      const margin = { left: 5, right: 6, top: 7, bottom: 8 };
      const rows: Block[] = [
        { type: 'empty', width: 100, height: 50, margin },
        { type: 'empty', width: 100, height: 50, margin },
      ];
      const block: RowsBlock = { type: 'rows', rows };

      const { frame, remainder } = await layoutRowsContent(block, box, ctx);

      expect(frame).toEqual({
        children: [
          { x: 20 + 5, y: 30 + 7, width: 100, height: 50 },
          { x: 20 + 5, y: 30 + 7 + 50 + 8, width: 100, height: 50 },
        ],
        width: box.width,
        height: 7 + 50 + 8 + 50 + 8,
      });
      expect(remainder).toBeUndefined();
    });

    describe('margin collapsing', () => {
      const margin = (top: number, bottom: number) => ({ left: 0, right: 0, top, bottom });

      it('collapses top margin of first nested row with previous margin', async () => {
        const rows: Block[] = [
          { type: 'empty', height: 50, margin: margin(0, 6) },
          { type: 'rows', rows: [{ type: 'empty', height: 20, margin: margin(14, 0) }] },
        ];

        const { frame } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(frame.children?.[1]).toEqual(
          expect.objectContaining({
            y: 30 + 50 + 14,
            height: 20,
            children: [{ x: 0, y: 0, width: 400, height: 20 }],
          }),
        );
        expect(frame.height).toBe(50 + 14 + 20);
      });

      it('collapses bottom margin of last nested row with next margin', async () => {
        const rows: Block[] = [
          { type: 'rows', rows: [{ type: 'empty', height: 20, margin: margin(0, 14) }] },
          { type: 'empty', height: 50, margin: margin(6, 0) },
        ];

        const { frame } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(frame.children?.[0]).toEqual(expect.objectContaining({ y: 30, height: 20 }));
        expect(frame.children?.[1]).toEqual(expect.objectContaining({ y: 30 + 20 + 14 }));
      });

      it('collapses margins through multiple levels', async () => {
        const rows: Block[] = [
          { type: 'empty', height: 50, margin: margin(0, 6) },
          {
            type: 'rows',
            rows: [
              {
                type: 'rows',
                rows: [{ type: 'empty', height: 20, margin: margin(14, 3) }],
                margin: margin(8, 0),
              },
            ],
            margin: margin(10, 12),
          },
          { type: 'empty', height: 50, margin: margin(4, 0) },
        ];

        const { frame } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(frame.children?.map((c) => c.y)).toEqual([30, 30 + 50 + 14, 30 + 50 + 14 + 20 + 12]);
        expect(frame.children?.[1].height).toBe(20);
      });

      it('does not collapse margins through padding', async () => {
        const rows: Block[] = [
          { type: 'empty', height: 50, margin: margin(0, 6) },
          {
            type: 'rows',
            rows: [{ type: 'empty', height: 20, margin: margin(14, 14) }],
            padding: margin(2, 2),
          },
          { type: 'empty', height: 50 },
        ];

        const { frame } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(frame.children?.[1]).toEqual(
          expect.objectContaining({ y: 30 + 50 + 6, height: 2 + 14 + 20 + 14 + 2 }),
        );
        expect(frame.children?.[2].y).toBe(30 + 50 + 6 + 52);
      });

      it('collapses margins on the side without padding', async () => {
        const rows: Block[] = [
          { type: 'empty', height: 50, margin: margin(0, 6) },
          {
            type: 'rows',
            rows: [{ type: 'empty', height: 20, margin: margin(14, 14) }],
            padding: margin(0, 2),
          },
        ];

        const { frame } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(frame.children?.[1]).toEqual(
          expect.objectContaining({ y: 30 + 50 + 14, height: 20 + 14 + 2 }),
        );
      });

      it('does not collapse margins of blocks with graphics', async () => {
        const rows: Block[] = [
          { type: 'empty', height: 50, margin: margin(0, 6) },
          {
            type: 'rows',
            rows: [{ type: 'empty', height: 20, margin: margin(14, 14) }],
            graphics: () => [],
          },
        ];

        const { frame } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(frame.children?.[1]).toEqual(
          expect.objectContaining({ y: 30 + 50 + 6, height: 14 + 20 + 14 }),
        );
      });

      it('does not collapse margins of blocks with fixed height', async () => {
        const rows: Block[] = [
          { type: 'empty', height: 50, margin: margin(0, 6) },
          {
            type: 'rows',
            rows: [{ type: 'empty', height: 20, margin: margin(14, 14) }],
            height: 60,
          },
        ];

        const { frame } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(frame.children?.[1]).toEqual(
          expect.objectContaining({ y: 30 + 50 + 6, height: 60 }),
        );
        expect(frame.children?.[1].children?.[0].y).toBe(14);
      });

      it('does not collapse margins of columns', async () => {
        const rows: Block[] = [
          { type: 'empty', height: 50, margin: margin(0, 6) },
          { type: 'columns', columns: [{ type: 'empty', height: 20, margin: margin(14, 0) }] },
        ];

        const { frame } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(frame.children?.[1]).toEqual(
          expect.objectContaining({ y: 30 + 50 + 6, height: 14 + 20 }),
        );
      });

      it('skips top margin of first row if requested', async () => {
        const rows: Block[] = [
          {
            type: 'rows',
            rows: [{ type: 'empty', height: 20, margin: margin(14, 0) }],
            margin: margin(8, 0),
          },
        ];

        const { frame } = await layoutRowsContent({ type: 'rows', rows }, box, ctx, {
          skipTopMargin: true,
        });

        expect(frame.children?.[0]).toEqual(expect.objectContaining({ y: 30, height: 20 }));
        expect(frame.children?.[0].children?.[0].y).toBe(0);
        expect(frame.height).toBe(20);
      });

      it('skips bottom margin of last row if requested', async () => {
        const rows: Block[] = [{ type: 'empty', height: 20, margin: margin(0, 14) }];

        const { frame } = await layoutRowsContent({ type: 'rows', rows }, box, ctx, {
          skipBottomMargin: true,
        });

        expect(frame.height).toBe(20);
      });
    });

    describe('page breaks', () => {
      const makeBlocks = (n: number, idPrefix?: string) => {
        return range(n).map((n): Block => ({
          type: 'empty',
          id: idPrefix ? `${idPrefix}.${n}` : `${n}`,
          height: 100,
        }));
      };
      const renderedIds = (frame?: Pick<Frame, 'children'>) =>
        frame?.children?.map((c) => c.objects?.find((o) => o.type === 'anchor')?.name);
      const box = { x: 20, y: 30, width: 400, height: 700 };

      it('creates page break after last fitting block', async () => {
        const rows = makeBlocks(10);

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(renderedIds(frame)).toEqual(range(7).map(String));
        expect(remainder).toEqual({ type: 'rows', rows: rows.slice(7) });
      });

      it('includes extra block after page break', async () => {
        const rows = makeBlocks(10);
        const insertAfterBreak = (): Block => ({
          type: 'text',
          text: [{ text: 'contd', attrs: {} }],
          id: 'extra',
        });

        const { frame, remainder } = await layoutRowsContent(
          { type: 'rows', rows, insertAfterBreak },
          box,
          ctx,
        );

        expect(renderedIds(frame)).toEqual(range(7).map(String));
        expect(remainder).toEqual({
          type: 'rows',
          rows: [insertAfterBreak(), ...rows.slice(7)],
          insertAfterBreak,
          continued: true,
        });
      });

      it('does not break after inserted block if next row does not fit', async () => {
        const rows: Block[] = [
          { type: 'empty', height: 10, id: 'extra' },
          { type: 'empty', height: 800, id: 'large' },
          ...makeBlocks(2),
        ];
        const insertAfterBreak = (): Block => ({ type: 'empty', height: 10, id: 'extra' });

        const { frame, remainder } = await layoutRowsContent(
          { type: 'rows', rows, insertAfterBreak, continued: true },
          box,
          ctx,
        );

        expect(renderedIds(frame)).toEqual(['extra', 'large']);
        expect(remainder).toEqual({
          type: 'rows',
          rows: [{ type: 'empty', height: 10, id: 'extra' }, ...rows.slice(2)],
          insertAfterBreak,
          continued: true,
        });
      });

      it('does not split inserted block that does not fit', async () => {
        const largeText = range(10).map(String).join('\n');
        const extra: Block = {
          type: 'text',
          text: [span(largeText, { fontSize: 100 })],
          id: 'extra',
        };
        const rows: Block[] = [extra, { type: 'empty', height: 10, id: '0' }];
        const insertAfterBreak = (): Block => extra;

        const { frame, remainder } = await layoutRowsContent(
          { type: 'rows', rows, insertAfterBreak, continued: true },
          box,
          ctx,
        );

        expect(renderedIds(frame)).toEqual(['extra', '0']);
        expect(remainder).toBeUndefined();
      });

      it('ignores forced break after inserted block', async () => {
        const rows: Block[] = [
          { type: 'empty', height: 10, id: 'extra' },
          { type: 'empty', height: 100, id: '0', breakBefore: 'always' as const },
        ];
        const insertAfterBreak = (): Block => ({ type: 'empty', height: 10, id: 'extra' });

        const { frame, remainder } = await layoutRowsContent(
          { type: 'rows', rows, insertAfterBreak, continued: true },
          box,
          ctx,
        );

        expect(renderedIds(frame)).toEqual(['extra', '0']);
        expect(remainder).toBeUndefined();
      });

      it('supports nested rows blocks', async () => {
        const nestedRows = makeBlocks(5, 'nested');
        const rows: Block[] = [...makeBlocks(5), { type: 'rows', rows: nestedRows, id: 'nested' }];

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(renderedIds(frame)).toEqual(['0', '1', '2', '3', '4', 'nested']);
        expect(renderedIds(frame.children?.[5])).toEqual(['nested.0', 'nested.1']);
        expect(remainder).toEqual({
          type: 'rows',
          rows: [{ type: 'rows', rows: nestedRows.slice(2), splitBefore: true }],
        });
      });

      it('respects breakBefore = always', async () => {
        const rows = makeBlocks(10);
        rows[3].breakBefore = 'always';

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(renderedIds(frame)).toEqual(range(3).map(String));
        expect(remainder).toEqual({ type: 'rows', rows: rows.slice(3) });
      });

      it('ignores breakBefore = always on first block', async () => {
        const rows = makeBlocks(10);
        rows[0].breakBefore = 'always';

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(renderedIds(frame)).toEqual(range(7).map(String));
        expect(remainder).toEqual({ type: 'rows', rows: rows.slice(7) });
      });

      it('respects breakAfter = always', async () => {
        const rows = makeBlocks(10);
        rows[3].breakAfter = 'always';

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(renderedIds(frame)).toEqual(range(4).map(String));
        expect(remainder).toEqual({ type: 'rows', rows: rows.slice(4) });
      });

      it('ignores breakAfter = always on last block', async () => {
        const rows = makeBlocks(7);
        rows[6].breakAfter = 'always';

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(renderedIds(frame)).toEqual(range(7).map(String));
        expect(remainder).toBeUndefined();
      });

      it('respects breakBefore = avoid', async () => {
        const rows = makeBlocks(10);
        rows[7].breakBefore = 'avoid';

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(renderedIds(frame)).toEqual(range(6).map(String));
        expect(remainder).toEqual({ type: 'rows', rows: rows.slice(6) });
      });

      it('respects breakBefore = avoid on subsequent blocks', async () => {
        const rows = makeBlocks(10);
        rows[6].breakBefore = 'avoid';
        rows[7].breakBefore = 'avoid';

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(renderedIds(frame)).toEqual(range(5).map(String));
        expect(remainder).toEqual({ type: 'rows', rows: rows.slice(5) });
      });

      it('ignores breakBefore = avoid on first block', async () => {
        const rows = makeBlocks(10);
        rows[0].breakBefore = 'avoid';

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(renderedIds(frame)).toEqual(range(7).map(String));
        expect(remainder).toEqual({ type: 'rows', rows: rows.slice(7) });
      });

      it('ignores breakBefore = avoid if previous has breakAfter = always', async () => {
        const rows = makeBlocks(10);
        rows[3].breakAfter = 'always';
        rows[4].breakBefore = 'avoid';

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(renderedIds(frame)).toEqual(range(4).map(String));
        expect(remainder).toEqual({ type: 'rows', rows: rows.slice(4) });
      });

      it('respects breakAfter = avoid', async () => {
        const rows = makeBlocks(10);
        rows[6].breakAfter = 'avoid';

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(renderedIds(frame)).toEqual(range(6).map(String));
        expect(remainder).toEqual({ type: 'rows', rows: rows.slice(6) });
      });

      it('respects breakAfter = avoid on subsequent blocks', async () => {
        const rows = makeBlocks(10);
        rows[5].breakAfter = 'avoid';
        rows[6].breakAfter = 'avoid';

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(renderedIds(frame)).toEqual(range(5).map(String));
        expect(remainder).toEqual({ type: 'rows', rows: rows.slice(5) });
      });

      it('ignores breakAfter = avoid on last blocks', async () => {
        const rows = makeBlocks(7);
        rows[6].breakAfter = 'avoid';

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(renderedIds(frame)).toEqual(range(7).map(String));
        expect(remainder).toBeUndefined();
      });

      it('ignores breakAfter = avoid if next has breakBefore = always', async () => {
        const rows = makeBlocks(10);
        rows[3].breakAfter = 'avoid';
        rows[4].breakBefore = 'always';

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(renderedIds(frame)).toEqual(range(4).map(String));
        expect(remainder).toEqual({ type: 'rows', rows: rows.slice(4) });
      });

      it('ignores breakBefore = avoid if there is no previous break point and breakAnywhere is set', async () => {
        const rows = makeBlocks(10);
        rows.forEach((b) => (b.breakBefore = 'avoid'));

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx, {
          breakAnywhere: true,
        });

        expect(renderedIds(frame)).toEqual(range(7).map(String));
        expect(remainder).toEqual({ type: 'rows', rows: rows.slice(7) });
      });

      it('ignores breakAfter = avoid if there is no previous break point and breakAnywhere is set', async () => {
        const rows = makeBlocks(10);
        rows.forEach((b) => (b.breakAfter = 'avoid'));

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx, {
          breakAnywhere: true,
        });

        expect(renderedIds(frame)).toEqual(range(7).map(String));
        expect(remainder).toEqual({ type: 'rows', rows: rows.slice(7) });
      });

      it('does not require bottom margin of last fitting block to fit', async () => {
        const rows = makeBlocks(10).map((b) => ({
          ...b,
          margin: { left: 0, right: 0, top: 0, bottom: 10 },
        }));
        // the 7th block ends at 760 and only fits without its bottom margin
        const box = { x: 20, y: 30, width: 400, height: 765 };

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(renderedIds(frame)).toEqual(range(7).map(String));
        expect(frame.height).toBe(6 * 110 + 100);
        expect(remainder).toEqual({ type: 'rows', rows: rows.slice(7) });
      });

      it('requires kept bottom margin of last row to fit', async () => {
        const rows: Block[] = [
          {
            type: 'rows',
            rows: [
              { type: 'empty', id: 'a', height: 50 },
              {
                type: 'empty',
                id: 'b',
                height: 40,
                margin: { left: 0, right: 0, top: 0, bottom: 20 },
              },
            ],
            graphics: () => [],
          },
        ];
        const box = { x: 20, y: 30, width: 400, height: 100 };

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(renderedIds(frame.children?.[0])).toEqual(['a']);
        expect(frame.height).toBe(50);
        expect(remainder).toEqual({
          type: 'rows',
          rows: [
            {
              type: 'rows',
              rows: [(rows[0] as RowsBlock).rows[1]],
              graphics: rows[0].graphics,
              splitBefore: true,
            },
          ],
        });
      });

      it('removes top margin from remainder', async () => {
        const margin = { left: 0, right: 0, top: 10, bottom: 0 };
        const rows: Block[] = [{ type: 'rows', rows: makeBlocks(10, 'nested'), margin }];

        const { remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect((remainder as RowsBlock).rows[0].margin).toEqual({ ...margin, top: 0 });
      });

      it('reports forced breaks', async () => {
        const rows = makeBlocks(10);
        rows[3].breakAfter = 'always';

        const result = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(result.forcedBreak).toBe(true);
      });

      it('reports forced breaks in nested blocks', async () => {
        const nestedRows = makeBlocks(3, 'nested');
        nestedRows[0].breakAfter = 'always';
        const rows: Block[] = [...makeBlocks(2), { type: 'rows', rows: nestedRows }];

        const result = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(result.forcedBreak).toBe(true);
      });

      it('does not report unforced breaks', async () => {
        const rows = makeBlocks(10);

        const result = await layoutRowsContent({ type: 'rows', rows }, box, ctx);

        expect(result.forcedBreak).toBeUndefined();
      });

      it('includes partial remainder', async () => {
        const rows = makeBlocks(6);
        rows.push({ type: 'empty', id: '6', height: 70 }); // leave just enough space for a single line of text
        rows.push({ type: 'text', id: 'extra', text: [{ text: 'line1\nline2', attrs: {} }] });

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx, {
          breakAnywhere: true,
        });

        expect(renderedIds(frame)).toEqual(['0', '1', '2', '3', '4', '5', '6', 'extra']);
        expect(extractTextRows(frame)).toEqual(['line1']);
        expect(remainder).toEqual({
          type: 'rows',
          rows: [expect.objectContaining({ type: 'text', shapedText: expect.any(Array) })],
        });
        const remainingBlock = (remainder as RowsBlock).rows[0] as ShapedTextBlock;
        expect(remainingBlock.shapedText.map((seg) => getGlyphRunText(seg.glyphs))).toEqual([
          'line2',
        ]);
      });

      it('skips remainder if frame empty', async () => {
        const rows = makeBlocks(6);
        rows.push({ type: 'empty', id: '6', height: 90 }); // leave some space, but not enough for a line of text
        rows.push({
          type: 'text',
          id: 'extra',
          text: [{ text: 'line1\nline2', attrs: {} }],
          margin: { top: 10, left: 0, right: 0, bottom: 10 },
        });

        const { frame, remainder } = await layoutRowsContent({ type: 'rows', rows }, box, ctx, {
          breakAnywhere: true,
        });

        expect(renderedIds(frame)).toEqual(['0', '1', '2', '3', '4', '5', '6']);
        expect(extractTextRows(frame)).toEqual([]);
        expect(remainder).toEqual({ type: 'rows', rows: rows.slice(-1) });
      });
    });
  });

  describe('measureRowsContent', () => {
    it('returns zero for empty rows', async () => {
      const block: RowsBlock = { type: 'rows', rows: [] };

      expect(await measureRowsContent(block, ctx)).toEqual({ min: 0, max: 0 });
    });

    it('returns widest row, including margins', async () => {
      const margin = { left: 5, right: 6, top: 7, bottom: 8 };
      const block: RowsBlock = {
        type: 'rows',
        rows: [
          { type: 'text', text: [span('foo bar')], margin },
          { type: 'text', text: [span('barbaz')] },
        ],
      };

      expect(await measureRowsContent(block, ctx)).toEqual({ min: 60, max: 70 + 11 });
    });
  });
});
