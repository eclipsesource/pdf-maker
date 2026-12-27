import { beforeEach, describe, expect, it } from 'vitest';

import { paperSizes } from '../api/sizes.ts';
import type { Box } from '../box.ts';
import { FontStore } from '../font-store.ts';
import type { Frame, LineObject, TextObject } from '../frame.ts';
import type { MakerCtx } from '../maker-ctx.ts';
import type {
  Block,
  ColumnsBlock,
  EmptyBlock,
  RowsBlock,
  TextAttrs,
  TextBlock,
  TextSpan,
} from '../read/read-block.ts';
import type { PageInfo } from '../read/read-document.ts';
import { readDocumentDefinition } from '../read/read-document.ts';
import { extractTextRows, fakeFont, p, range } from '../test/test-utils.ts';
import { getGlyphRunText } from '../text.ts';
import {
  avoidsBreakInside,
  getAlignOffsetY,
  isBreakPossible,
  layoutBlock,
  layoutPages,
  measureBlockWidth,
} from './layout.ts';

const defaultPageSize = paperSizes.A4;

describe('layout', () => {
  let ctx: MakerCtx;
  let box: Box;

  beforeEach(() => {
    const fontStore = new FontStore();
    fontStore._loadFont = () => Promise.resolve(fakeFont('Test'));
    ctx = { fontStore } as MakerCtx;
    box = { x: 20, y: 30, width: 400, height: 700 };
  });

  describe('layoutPages', () => {
    it('accepts empty content', async () => {
      await expect(layoutPages({ content: [] }, ctx)).resolves.toBeDefined();
    });

    it('includes defaultStyle in all blocks', async () => {
      const def = readDocumentDefinition({
        content: [{ text: [span('foo')] }, { text: [span('bar')] }],
        defaultStyle: { fontSize: 14 },
      });

      const pages = await layoutPages(def, ctx);

      expect(pages[0].content.children).toEqual([
        expect.objectContaining({ height: 14 }),
        expect.objectContaining({ height: 14 }),
      ]);
    });

    it('lays out content', async () => {
      const def = readDocumentDefinition({ content: [{ text: 'test' }], margin: 50 });
      const pageWidth = defaultPageSize.width;
      const pageHeight = defaultPageSize.height;

      const pages = await layoutPages(def, ctx);

      expect(pages).toEqual([
        expect.objectContaining({
          content: expect.objectContaining({
            x: 50,
            y: 50,
            width: pageWidth - 100,
            height: pageHeight - 100,
          }),
          size: { width: pageWidth, height: pageHeight },
        }),
      ]);
    });

    it('returns empty page frame for empty content', async () => {
      const def = readDocumentDefinition({ content: [], margin: 50 });

      const pages = await layoutPages(def, ctx);

      expect(pages).toEqual([
        {
          size: { width: 595.28, height: 841.89 },
          content: expect.objectContaining({ children: [] }),
          pdfPage: expect.anything(),
        },
      ]);
    });

    it('returns single page frame for single content block', async () => {
      const def = readDocumentDefinition({ content: [{ text: 'test' }], margin: 50 });

      const pages = await layoutPages(def, ctx);

      expect(pages).toEqual([
        {
          size: { width: 595.28, height: 841.89 },
          content: expect.objectContaining({ children: [expect.anything()] }),
          pdfPage: expect.anything(),
        },
      ]);
    });

    it('enforces page breaks even if all content blocks have breakAfter:avoid', async () => {
      const content = range(10).map((n) => ({
        text: `block ${n}`,
        height: 100,
        breakAfter: 'avoid',
      }));
      const def = readDocumentDefinition({ content, margin: 50 });

      const pages = await layoutPages(def, ctx);

      expect(pages).toHaveLength(2);
    });

    it('moves columns to next page if a text in a rows column does not fit', async () => {
      const lines = range(10).map((n) => `line ${n}`);
      const def = readDocumentDefinition({
        content: [
          { height: 680 },
          { columns: [{ rows: [{ text: lines.join('\n') }] }, { width: 50, height: 20 }] },
        ],
        margin: 50,
      });

      const pages = await layoutPages(def, ctx);

      expect(pages).toHaveLength(2);
      expect(collectText(pages[0].content)).toEqual([]);
      expect(collectText(pages[1].content)).toEqual(lines);
    });

    it('moves columns to next page if a text column does not fit', async () => {
      const lines = range(10).map((n) => `line ${n}`);
      const def = readDocumentDefinition({
        content: [{ height: 680 }, { columns: [{ text: lines.join('\n') }, { width: 50 }] }],
        margin: 50,
      });

      const pages = await layoutPages(def, ctx);

      expect(pages).toHaveLength(2);
      expect(collectText(pages[0].content)).toEqual([]);
      expect(collectText(pages[1].content)).toEqual(lines);
    });

    it('ignores forced breaks inside a rows column', async () => {
      const def = readDocumentDefinition({
        content: [
          {
            columns: [
              { rows: [{ text: 'line 0', breakAfter: 'always' }, { text: 'line 1' }] },
              { rows: [{ text: 'line 2' }, { text: 'line 3', breakBefore: 'always' }] },
            ],
          },
        ],
        margin: 50,
      });

      const pages = await layoutPages(def, ctx);

      expect(pages).toHaveLength(1);
      expect(collectText(pages[0].content)).toEqual(['line 0', 'line 1', 'line 2', 'line 3']);
    });

    it('keeps top margin of first block on first page', async () => {
      const def = readDocumentDefinition({
        content: [{ height: 50, margin: { top: 20 } }],
        margin: 50,
      });

      const pages = await layoutPages(def, ctx);

      expect(pages[0].content.children?.[0].y).toBe(20);
    });

    it('truncates top margin of first block after unforced page break', async () => {
      const def = readDocumentDefinition({
        content: [
          { height: 700 },
          { rows: [{ height: 100, margin: { top: 20 } }], breakInside: 'avoid' },
        ],
        margin: 50,
      });

      const pages = await layoutPages(def, ctx);

      expect(pages).toHaveLength(2);
      expect(pages[1].content.children?.[0]).toEqual(
        expect.objectContaining({ y: 0, height: 100 }),
      );
      expect(pages[1].content.children?.[0].children?.[0].y).toBe(0);
    });

    it('keeps top margin of first block after forced page break', async () => {
      const def = readDocumentDefinition({
        content: [{ height: 100 }, { height: 50, margin: { top: 20 }, breakBefore: 'always' }],
        margin: 50,
      });

      const pages = await layoutPages(def, ctx);

      expect(pages).toHaveLength(2);
      expect(pages[1].content.children?.[0].y).toBe(20);
    });

    it('truncates top margin of block inserted after unforced page break', async () => {
      const def = readDocumentDefinition({
        content: [
          {
            rows: range(10).map(() => ({ height: 100 })),
            insertAfterBreak: { height: 10, margin: { top: 20 } },
          },
        ],
        margin: 50,
      });

      const pages = await layoutPages(def, ctx);

      expect(pages).toHaveLength(2);
      const remainder = pages[1].content.children?.[0];
      expect(remainder?.y).toBe(0);
      expect(remainder?.children?.map((c) => c.y)).toEqual([0, 10, 110, 210]);
    });

    it('does not repeat inserted block endlessly before a block that does not fit any page', async () => {
      const def = readDocumentDefinition({
        content: [{ rows: [{ height: 100 }, { height: 2000 }], insertAfterBreak: { height: 10 } }],
        margin: 50,
      });

      const pages = await layoutPages(def, ctx);

      expect(pages).toHaveLength(2);
    });

    it('does not repeat inserted block endlessly before a forced break', async () => {
      const def = readDocumentDefinition({
        content: [
          {
            rows: [{ height: 100 }, { height: 100, breakBefore: 'always' }],
            insertAfterBreak: { height: 10 },
          },
        ],
        margin: 50,
      });

      const pages = await layoutPages(def, ctx);

      expect(pages).toHaveLength(2);
    });

    it('lays out header', async () => {
      const def = readDocumentDefinition({
        margin: 50,
        content: [{ text: 'content' }],
        header: { text: 'header', margin: 20, fontSize: 10 },
      });
      const pageWidth = defaultPageSize.width;

      const pages = await layoutPages(def, ctx);

      expect(pages[0].header).toEqual(
        expect.objectContaining({
          x: 20,
          y: 20,
          width: pageWidth - 40,
          height: 10,
        }),
      );
      expect(pages[0].footer).toBeUndefined();
    });

    it('lays out footer', async () => {
      const def = readDocumentDefinition({
        margin: 50,
        content: [{ text: 'content' }],
        footer: { text: 'footer', margin: 20, fontSize: 10 },
      });
      const pageWidth = defaultPageSize.width;
      const pageHeight = defaultPageSize.height;

      const pages = await layoutPages(def, ctx);

      expect(pages[0].header).toBeUndefined();
      expect(pages[0].footer).toEqual(
        expect.objectContaining({
          x: 20,
          y: pageHeight - 20 - 10,
          width: pageWidth - 40,
          height: 10,
        }),
      );
    });

    it('lays out header and footer', async () => {
      const def = readDocumentDefinition({
        margin: 50,
        content: [{ text: 'content' }],
        header: { text: 'header', margin: 20, fontSize: 10 },
        footer: { text: 'footer', margin: 20, fontSize: 10 },
      });
      const pageWidth = defaultPageSize.width;
      const pageHeight = defaultPageSize.height;

      const pages = await layoutPages(def, ctx);

      expect(pages[0].header).toEqual(
        expect.objectContaining({
          x: 20,
          y: 20,
          width: pageWidth - 40,
          height: 10,
        }),
      );
      expect(pages[0].footer).toEqual(
        expect.objectContaining({
          x: 20,
          y: pageHeight - 20 - 10,
          width: pageWidth - 40,
          height: 10,
        }),
      );
    });

    (['background', 'foreground'] as const).forEach((name) => {
      it(`lays out ${name} on the full page`, async () => {
        const def = readDocumentDefinition({
          margin: 50,
          content: [{ text: 'content' }],
          header: { text: 'header', margin: 20, fontSize: 10 },
          [name]: { text: name, fontSize: 10 },
        });

        const pages = await layoutPages(def, ctx);

        expect(pages[0][name]).toEqual(
          expect.objectContaining({ x: 0, y: 0, width: defaultPageSize.width, height: 10 }),
        );
      });

      it(`respects margin of ${name}`, async () => {
        const def = readDocumentDefinition({
          content: [{ text: 'content' }],
          [name]: { text: name, fontSize: 10, margin: 20 },
        });

        const pages = await layoutPages(def, ctx);

        expect(pages[0][name]).toEqual(
          expect.objectContaining({ x: 20, y: 20, width: defaultPageSize.width - 40, height: 10 }),
        );
      });

      it(`respects verticalAlign of ${name}`, async () => {
        const layoutWith = async (verticalAlign: string) => {
          const def = readDocumentDefinition({
            content: [{ text: 'content' }],
            [name]: { text: name, fontSize: 10, margin: 20, verticalAlign },
          });
          return (await layoutPages(def, ctx))[0][name];
        };
        const pageHeight = defaultPageSize.height;

        expect((await layoutWith('middle'))?.y).toBeCloseTo((pageHeight - 10) / 2);
        expect((await layoutWith('bottom'))?.y).toBeCloseTo(pageHeight - 20 - 10);
      });

      it(`supports dynamic ${name}`, async () => {
        const def = readDocumentDefinition({
          content: [{ text: 'content', breakAfter: 'always' }, { text: 'content' }],
          [name]: ({ pageCount, pageNumber }: PageInfo) => ({ text: `${pageNumber}/${pageCount}` }),
        });

        const pages = await layoutPages(def, ctx);

        expect(getGlyphRunText(findFirstTextSegment(pages[0][name]!)!.glyphs)).toEqual('1/2');
        expect(getGlyphRunText(findFirstTextSegment(pages[1][name]!)!.glyphs)).toEqual('2/2');
      });
    });

    (['header', 'footer', 'background', 'foreground'] as const).forEach((name) => {
      it(`leaves out ${name} on pages where the function returns undefined`, async () => {
        const def = readDocumentDefinition({
          content: [{ text: 'content', breakAfter: 'always' }, { text: 'content' }],
          [name]: ({ pageNumber }: PageInfo) => (pageNumber === 1 ? { text: name } : undefined),
        });

        const pages = await layoutPages(def, ctx);

        expect(pages[0][name]).toBeDefined();
        expect(pages[1][name]).toBeUndefined();
      });
    });

    it('does not reserve space for header and footer on pages without them', async () => {
      const block = ({ pageNumber }: PageInfo) =>
        pageNumber === 1 ? { text: 'text', fontSize: 10, margin: 20 } : undefined;
      const def = readDocumentDefinition({
        margin: 50,
        content: [{ text: 'content', breakAfter: 'always' }, { text: 'content' }],
        header: block,
        footer: block,
      });
      const pageHeight = defaultPageSize.height;

      const pages = await layoutPages(def, ctx);

      expect(pages[0].content).toEqual(
        expect.objectContaining({ y: 30 + 50, height: pageHeight - 2 * (30 + 50) }),
      );
      expect(pages[1].content).toEqual(
        expect.objectContaining({ y: 50, height: pageHeight - 2 * 50 }),
      );
    });

    it('does not include background and foreground by default', async () => {
      const def = readDocumentDefinition({ content: [{ text: 'content' }] });

      const pages = await layoutPages(def, ctx);

      expect(pages[0].background).toBeUndefined();
      expect(pages[0].foreground).toBeUndefined();
    });

    it('supports dynamic header and footer', async () => {
      const def = readDocumentDefinition({
        margin: 50,
        content: [
          { text: 'content', height: 500 },
          { text: 'content', height: 500 },
        ],
        header: ({ pageCount, pageNumber }: PageInfo) => ({ text: `${pageNumber}/${pageCount}` }),
        footer: ({ pageCount, pageNumber }: PageInfo) => ({ text: `${pageNumber}/${pageCount}` }),
      });

      const pages = await layoutPages(def, ctx);

      expect(getGlyphRunText(findFirstTextSegment(pages[0].header!)!.glyphs)).toEqual('1/2');
      expect(getGlyphRunText(findFirstTextSegment(pages[0].footer!)!.glyphs)).toEqual('1/2');
      expect(getGlyphRunText(findFirstTextSegment(pages[1].header!)!.glyphs)).toEqual('2/2');
      expect(getGlyphRunText(findFirstTextSegment(pages[1].footer!)!.glyphs)).toEqual('2/2');
    });
  });

  describe('layoutBlock', () => {
    it('creates frame with fixed width and height', async () => {
      const block: RowsBlock = { type: 'rows', rows: [], width: 200, height: 100 };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame).toEqual({
        x: box.x,
        y: box.y,
        width: 200,
        height: 100,
        children: [],
      });
    });

    it('does not split text that is too tall for a fixed height', async () => {
      const text = [span('foo\nbar\nbaz', { fontSize: 10 })];
      const block: TextBlock = { type: 'text', text, height: 15 };

      const { frame, remainder } = await layoutBlock(block, box, ctx);

      expect(frame.height).toBe(15);
      expect(extractTextRows(frame)).toEqual(['foo', 'bar', 'baz']);
      expect(remainder).toBeUndefined();
    });

    it('does not split rows that are too tall for a fixed height', async () => {
      const rows: Block[] = [
        { type: 'empty', height: 10 },
        { type: 'text', text: [span('foo\nbar', { fontSize: 10 })] },
        { type: 'empty', height: 10, breakBefore: 'always' },
      ];
      const block: RowsBlock = { type: 'rows', rows, height: 15 };

      const { frame, remainder } = await layoutBlock(block, box, ctx);

      expect(frame.height).toBe(15);
      expect(frame.children?.map(({ y, height }) => [y, height])).toEqual([
        [0, 10],
        [10, 20],
        [30, 10],
      ]);
      expect(remainder).toBeUndefined();
    });

    it('creates frame for empty block', async () => {
      const padding = { left: 5, right: 6, top: 7, bottom: 8 };
      const block: EmptyBlock = { type: 'empty', padding };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame).toEqual({ x: box.x, y: box.y, width: box.width, height: 7 + 8 });
    });

    it('lets a block with a fraction take the available width', async () => {
      const block: EmptyBlock = { type: 'empty', fraction: 2 };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame).toEqual({ x: box.x, y: box.y, width: box.width, height: 0 });
    });

    it('creates frame for empty block with auto width', async () => {
      const padding = { left: 5, right: 6, top: 7, bottom: 8 };
      const block: EmptyBlock = { type: 'empty', padding, autoWidth: true };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame).toEqual({ x: box.x, y: box.y, width: 5 + 6, height: 7 + 8 });
    });

    const attrs = { fontSize: 10 };

    it('sizes block with auto width by its content', async () => {
      const padding = { left: 5, right: 6, top: 7, bottom: 8 };
      const block: TextBlock = {
        type: 'text',
        text: [span('foo', attrs)],
        padding,
        autoWidth: true,
      };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame).toEqual(expect.objectContaining({ width: 5 + 30 + 6, height: 7 + 10 + 8 }));
    });

    it('does not wrap text in a block with auto width due to rounding errors', async () => {
      for (const x of [0.1, 0.2, 0.3, 0.7, 1.1, 2.3]) {
        const block: TextBlock = {
          type: 'text',
          text: [span('foo bar', attrs)],
          padding: { left: x, right: 2 * x, top: 0, bottom: 0 },
          autoWidth: true,
        };

        const { frame } = await layoutBlock(block, box, ctx);

        expect(frame.height).toBe(10);
      }
    });

    it('does not wrap text that is as wide as its block due to rounding errors', async () => {
      const block: TextBlock = {
        type: 'text',
        text: [span('foo bar', attrs)],
        // 70.6 - 0.2 - 0.4 is slightly less than the text width of 70
        width: 70.6,
        padding: { left: 0.2, right: 0.4, top: 0, bottom: 0 },
      };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame.height).toBe(10);
    });

    it('wraps text that is slightly wider than its block', async () => {
      const block: TextBlock = { type: 'text', text: [span('foo bar', attrs)], width: 69.999 };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame.height).toBe(20);
    });

    it('sizes block with auto width by its columns without rounding errors', async () => {
      const block: RowsBlock = {
        type: 'rows',
        rows: [
          {
            type: 'columns',
            columns: [
              { type: 'text', text: [span('foo', attrs)] },
              { type: 'text', text: [span('bar', attrs)] },
            ],
          },
        ],
        autoWidth: true,
      };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame.width).toBe(60);
    });

    it('does not make block with auto width wider than the available width', async () => {
      const longText = range(100)
        .map(() => 'foo')
        .join(' ');
      const block: TextBlock = { type: 'text', text: [span(longText, attrs)], autoWidth: true };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame.width).toEqual(box.width);
    });

    it('creates empty frame for block with auto width and no content', async () => {
      const block: RowsBlock = { type: 'rows', rows: [], autoWidth: true };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame).toEqual({ x: box.x, y: box.y, width: 0, height: 0, children: [] });
    });

    it('lets children fill a block with auto width', async () => {
      const block: RowsBlock = {
        type: 'rows',
        rows: [
          { type: 'text', text: [span('foo', attrs)], textAlign: 'right' },
          { type: 'text', text: [span('lorem ipsum', attrs)] },
          { type: 'empty', width: 50, height: 10 },
        ],
        autoWidth: true,
      };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame.width).toEqual(110);
      expect(frame.children).toEqual([
        expect.objectContaining({ width: expect.closeTo(110, 3) }),
        expect.objectContaining({ width: expect.closeTo(110, 3) }),
        expect.objectContaining({ width: 50 }), // keeps fixed width
      ]);
      const textRow = (frame.children![0].objects![0] as TextObject).rows[0];
      expect(textRow).toEqual(expect.objectContaining({ x: expect.closeTo(80, 3), width: 30 }));
    });

    it('lets children with a fraction fill a block with auto width', async () => {
      const block: RowsBlock = {
        type: 'rows',
        rows: [
          { type: 'text', text: [span('foo', attrs)], fraction: 2 },
          { type: 'text', text: [span('lorem ipsum', attrs)] },
        ],
        autoWidth: true,
      };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame.width).toEqual(110);
      expect(frame.children).toEqual([
        expect.objectContaining({ width: expect.closeTo(110, 3) }),
        expect.objectContaining({ width: expect.closeTo(110, 3) }),
      ]);
    });

    it('passes measured width to graphics of children in block with auto width', async () => {
      const widths: number[] = [];
      const graphics = (info: { width: number }) => {
        widths.push(info.width);
        return [];
      };
      const block: RowsBlock = {
        type: 'rows',
        rows: [
          { type: 'text', text: [span('foo', attrs)], graphics },
          { type: 'text', text: [span('lorem ipsum', attrs)] },
        ],
        autoWidth: true,
      };

      await layoutBlock(block, box, ctx);

      expect(widths).toEqual([expect.closeTo(110, 3)]);
    });

    it('sizes columns in block with auto width by their content', async () => {
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [
          { type: 'text', text: [span('foo', attrs)], width: 50 },
          { type: 'text', text: [span('lorem ipsum', attrs)] },
          { type: 'text', text: [span('bar', attrs)] },
        ],
        autoWidth: true,
      };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame.width).toEqual(50 + 110 + 30);
      expect(frame.children).toEqual([
        expect.objectContaining({ x: 0, width: 50 }),
        expect.objectContaining({ x: 50, width: 110, height: 10 }),
        expect.objectContaining({ x: 50 + 110, width: 30, height: 10 }),
      ]);
    });

    it('keeps the width of a block with auto width in the remainder', async () => {
      const block: RowsBlock = {
        type: 'rows',
        rows: [
          { type: 'text', text: [span('lorem ipsum', attrs)] },
          { type: 'text', text: [span('foo', attrs)] },
        ],
        autoWidth: true,
      };

      const { frame, remainder } = await layoutBlock(block, { ...box, height: 15 }, ctx);

      expect(frame.width).toEqual(110);
      expect(remainder).toEqual(expect.objectContaining({ width: 110, autoWidth: false }));
      expect((remainder as RowsBlock).rows).toHaveLength(1);
    });

    it('creates frame for empty block with fixed width and height', async () => {
      const padding = { left: 5, right: 6, top: 7, bottom: 8 };
      const block: EmptyBlock = { type: 'empty', padding, width: 100, height: 200 };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame).toEqual({ x: box.x, y: box.y, width: 100, height: 200 });
    });

    it('includes padding around children', async () => {
      const padding = { left: 5, right: 6, top: 7, bottom: 8 };
      const block: ColumnsBlock = {
        type: 'columns',
        columns: [{ type: 'empty', width: 100, height: 200 }],
        padding,
      };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame).toEqual({
        x: box.x,
        y: box.y,
        width: box.width,
        height: 7 + 200 + 8,
        children: [{ x: 5, y: 7, width: 100, height: 200 }],
      });
    });

    it('includes anchor object for id', async () => {
      const block: ColumnsBlock = { type: 'columns', columns: [], id: 'test' };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame).toEqual(
        expect.objectContaining({ objects: [{ type: 'anchor', name: 'test', x: 0, y: 0 }] }),
      );
    });

    it('includes graphics objects in child frame', async () => {
      const graphics = () => [
        { type: 'line', x1: 1, y1: 2, x2: 3, y2: 4 },
        { type: 'rect', x: 1, y: 2, width: 10, height: 20 },
        { type: 'polyline', points: [p(1, 2), p(3, 4)] },
      ];

      const { frame } = await layoutBlock({ type: 'empty', graphics } as Block, box, ctx);

      expect(frame).toEqual(expect.objectContaining({ width: 400, height: 0 }));
      expect(frame.objects).toEqual([
        {
          type: 'graphics',
          shapes: [
            { type: 'line', x1: 1, y1: 2, x2: 3, y2: 4 },
            { type: 'rect', x: 1, y: 2, width: 10, height: 20 },
            { type: 'polyline', points: [p(1, 2), p(3, 4)] },
          ],
        },
      ]);
    });

    it('does not apply padding to graphics objects', async () => {
      const graphics = () => [
        { type: 'line', x1: 1, y1: 2, x2: 3, y2: 4 },
        { type: 'rect', x: 1, y: 2, width: 10, height: 20 },
        { type: 'polyline', points: [p(1, 2), p(3, 4)] },
      ];
      const padding = { left: 5, right: 5, top: 5, bottom: 5 };

      const { frame } = await layoutBlock({ type: 'empty', graphics, padding } as Block, box, ctx);

      expect(frame).toEqual(expect.objectContaining({ width: 400, height: 10 }));
      expect(frame.objects).toEqual([
        {
          type: 'graphics',
          shapes: [
            { type: 'line', x1: 1, y1: 2, x2: 3, y2: 4 },
            { type: 'rect', x: 1, y: 2, width: 10, height: 20 },
            { type: 'polyline', points: [p(1, 2), p(3, 4)] },
          ],
        },
      ]);
    });
  });

  describe('layoutBlock with rotate', () => {
    it('rotates the frame about its center by default', async () => {
      const block: Block = { type: 'empty', width: 100, height: 40, rotate: { angle: 30 } };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame).toEqual({
        ...{ x: 20, y: 30, width: 100, height: 40 },
        rotate: { angle: 30, cx: 50, cy: 20 },
      });
    });

    it('rotates the frame about the given point', async () => {
      const block: Block = {
        ...{ type: 'empty', width: 100, height: 40 },
        rotate: { angle: 30, cx: 0, cy: 10 },
      };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame.rotate).toEqual({ angle: 30, cx: 0, cy: 10 });
    });

    it('does not rotate the frame for an angle of zero', async () => {
      const block: Block = { type: 'empty', width: 100, height: 40, rotate: { angle: 0 } };

      const { frame } = await layoutBlock(block, box, ctx);

      expect(frame.rotate).toBeUndefined();
    });
  });

  describe('split marks in guides', () => {
    const longText = range(200)
      .map(() => 'foo')
      .join(' ');

    it('marks the bottom edge of a split block and flags its remainder', async () => {
      const block: TextBlock = { type: 'text', text: [span(longText, { fontSize: 20 })] };
      box.height = 100;

      const { frame, remainder } = await layoutBlock(block, box, { ...ctx, guides: true });

      expect(splitLines(frame)).toEqual([{ y: frame.height }]);
      expect(remainder?.splitBefore).toBe(true);
    });

    it('marks the top edge of a remainder', async () => {
      const block: TextBlock = {
        type: 'text',
        text: [span('foo', { fontSize: 20 })],
        splitBefore: true,
      };

      const { frame } = await layoutBlock(block, box, { ...ctx, guides: true });

      expect(splitLines(frame)).toEqual([{ y: 0 }]);
    });

    it('does not mark the page content', async () => {
      const block: RowsBlock = {
        type: 'rows',
        rows: [{ type: 'text', text: [span(longText, { fontSize: 20 })] }],
        splitBefore: true,
      };
      box.height = 100;
      const opts = { breakAnywhere: true };

      const { frame } = await layoutBlock(block, box, { ...ctx, guides: true }, opts);

      expect(splitLines(frame)).toEqual([]);
    });
  });

  describe('getAlignOffsetY', () => {
    it('returns 0 by default and for top', () => {
      expect(getAlignOffsetY({ type: 'empty' }, 100)).toBe(0);
      expect(getAlignOffsetY({ type: 'empty', verticalAlign: 'top' }, 100)).toBe(0);
    });

    it('returns half of the free height for middle', () => {
      expect(getAlignOffsetY({ type: 'empty', verticalAlign: 'middle' }, 100)).toBe(50);
    });

    it('returns the free height for bottom', () => {
      expect(getAlignOffsetY({ type: 'empty', verticalAlign: 'bottom' }, 100)).toBe(100);
    });

    it('returns a negative offset if the block is taller than the box', () => {
      expect(getAlignOffsetY({ type: 'empty', verticalAlign: 'middle' }, -100)).toBe(-50);
      expect(getAlignOffsetY({ type: 'empty', verticalAlign: 'bottom' }, -100)).toBe(-100);
    });
  });

  describe('avoidsBreakInside', () => {
    it('returns false by default', () => {
      expect(avoidsBreakInside({ type: 'empty' })).toBe(false);
      expect(avoidsBreakInside({ type: 'empty', breakInside: 'auto' })).toBe(false);
    });

    it('returns true for breakInside = avoid', () => {
      expect(avoidsBreakInside({ type: 'empty', breakInside: 'avoid' })).toBe(true);
    });

    it('returns true for blocks kept together by the layout', () => {
      expect(avoidsBreakInside({ type: 'empty' }, { keepTogether: true })).toBe(true);
    });
  });

  describe('isBreakPossible', () => {
    it('returns false if block does not exist', () => {
      const blocks: Block[] = [];

      expect(isBreakPossible(blocks, 0)).toBe(false);
    });

    it('returns true if this block has breakAfter = auto', () => {
      const blocks: Block[] = [{ type: 'empty', breakAfter: 'auto' }, { type: 'empty' }];

      expect(isBreakPossible(blocks, 0)).toBe(true);
    });

    it('returns true if this block has breakAfter = always', () => {
      const blocks: Block[] = [{ type: 'empty', breakAfter: 'always' }, { type: 'empty' }];

      expect(isBreakPossible(blocks, 0)).toBe(true);
    });

    it('returns true if this block has breakAfter = always but it is the last block', () => {
      const blocks: Block[] = [{ type: 'empty', breakAfter: 'avoid' }];

      expect(isBreakPossible(blocks, 0)).toBe(true);
    });

    it('returns false if this block has breakAfter = avoid', () => {
      const blocks: Block[] = [{ type: 'empty', breakAfter: 'avoid' }, { type: 'empty' }];

      expect(isBreakPossible(blocks, 0)).toBe(false);
    });

    it('returns false if next block has breakBefore = avoid', () => {
      const blocks: Block[] = [{ type: 'empty' }, { type: 'empty', breakBefore: 'avoid' }];

      expect(isBreakPossible(blocks, 0)).toBe(false);
    });

    it('returns true if this block has breakAfter = always event if next block has breakBefore = avoid', () => {
      const blocks: Block[] = [
        { type: 'empty', breakAfter: 'always' },
        { type: 'empty', breakBefore: 'avoid' },
      ];

      expect(isBreakPossible(blocks, 0)).toBe(true);
    });

    it('returns true if next block has breakBefore = always even if this block has breakAfter = avoid', () => {
      const blocks: Block[] = [
        { type: 'empty', breakAfter: 'avoid' },
        { type: 'empty', breakBefore: 'always' },
      ];

      expect(isBreakPossible(blocks, 0)).toBe(true);
    });
  });

  describe('measureBlockWidth', () => {
    const padding = { left: 1, right: 2, top: 3, bottom: 4 };

    it('returns zero for empty block', async () => {
      expect(await measureBlockWidth({ type: 'empty' }, ctx)).toEqual({ min: 0, max: 0 });
    });

    it('returns fixed width, which includes the padding', async () => {
      const block: Block = { type: 'empty', width: 100, padding };

      expect(await measureBlockWidth(block, ctx)).toEqual({ min: 100, max: 100 });
    });

    it('adds padding to the width of the content', async () => {
      const rows: Block[] = [{ type: 'empty', width: 100 }];
      const block: Block = { type: 'rows', rows, padding };

      expect(await measureBlockWidth(block, ctx)).toEqual({ min: 103, max: 103 });
    });
  });
});

function span(text: string, attrs?: TextAttrs): TextSpan {
  return { text, attrs: { ...attrs } };
}

function collectText(frame: Frame): string[] {
  const rows = (frame.objects ?? []).flatMap((obj) => (obj.type === 'text' ? obj.rows : []));
  return [
    ...rows.map((row) => row.segments.map((seg) => getGlyphRunText(seg.glyphs)).join('')),
    ...(frame.children ?? []).flatMap((child) => collectText(child)),
  ];
}

// Returns the dashed lines that mark split edges in the guides of the given frame
function splitLines(frame: Frame) {
  const shapes = (frame.objects ?? []).flatMap((obj) =>
    obj.type === 'graphics' ? obj.shapes : [],
  );
  return shapes
    .filter((shape) => shape.type === 'line' && shape.lineDash?.length)
    .map((shape) => ({ y: (shape as LineObject).y1 }));
}

function findFirstTextSegment(frame: Frame) {
  return frame.objects?.find((o) => o.type === 'text')?.rows?.[0].segments?.[0];
}
