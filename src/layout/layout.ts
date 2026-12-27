import { PDFPage } from '@ralfstx/pdf-core';

import { paperSizes } from '../api/sizes.ts';
import type { Box, Size } from '../box.ts';
import { parseEdges, subtractEdges, ZERO_EDGES } from '../box.ts';
import type { AnchorObject, Frame } from '../frame.ts';
import { createFrameGuides } from '../guides.ts';
import type { MakerCtx } from '../maker-ctx.ts';
import type { Page } from '../page.ts';
import type { Block, RowsBlock } from '../read/read-block.ts';
import type { DocumentDefinition } from '../read/read-document.ts';
import { applyOrientation } from '../read/read-page-size.ts';
import { pickDefined } from '../util/types.ts';
import { layoutColumnsContent, measureColumnsContent } from './layout-columns.ts';
import { layoutImageContent, measureImageContent } from './layout-image.ts';
import { layoutRowsContent, measureRowsContent } from './layout-rows.ts';
import { layoutTextContent, measureTextContent } from './layout-text.ts';

const defaultPageMargin = parseEdges('2cm');

// Layout principles
// =================
//
// 1. The document content consists of *blocks*.
// 2. The layout process creates a render *frame* for each block. This
//    frame contains the position and size of the block on screen, and
//    *objects* that describe the contents to render.
// 3. To layout a block, the function `layoutBlock()` is called with a
//    block and the box it needs to fit in. This function subtracts the
//    padding from this box and calls `layoutBlockContent()` to layout
//    the *content* of the block inside the resulting content box.
// 4. When the `width` of a block is set to a fixed value, the frame
//    should take this exact width and the horizontal padding should be
//    included in this width. When the width is set to 'auto', the frame
//    should take the width needed to display its content plus the
//    horizontal padding, but not more than the available width. This
//    width is measured before the layout, so that the children of the
//    block are laid out in a known width, like those of a block with a
//    fixed width. When the width is neither set to a fixed value nor
//    'auto', the frame should take the full width of the content box.
// 6. When the `height` of a block is set to a fixed value, the frame
//    should take this exact height and the vertical padding should be
//    included in this height. Otherwise, the frame should take the
//    height needed to display its content plus the vertical padding.
//    A block with a fixed height is never split. Like in CSS, content
//    that is too tall for it overflows its bottom edge.
// 7. The individual content layout functions for text, images, columns,
//    etc. must not use the `width` and `height` properties of the block
//    to layout the contents for a block with fixed width or height.
//    Instead, they must use the width and height of the content box
//    that is passed to them which already has the padding subtracted.

/**
 * Result of the layout of a block.
 */
export type LayoutResult = {
  frame: Frame;
  remainder?: Block;
  /** Whether the break before the remainder was forced by `breakBefore` or `breakAfter`. */
  forcedBreak?: boolean;
};

/**
 * Options that the caller sets for the layout of a block.
 */
export type LayoutOptions = {
  /** Ignore the top margin of the first row, it has been collapsed or truncated by the caller. */
  skipTopMargin?: boolean;
  /** Ignore the bottom margin of the last row, it has been collapsed by the caller. */
  skipBottomMargin?: boolean;
  /**
   * Do not break inside the block. Set for columns, headers, footers, and the rows of a block
   * that avoids breaks. Kept apart from `breakInside`, which is what users set.
   */
  keepTogether?: boolean;
  /** Break even without a break opportunity. Set for the page content. */
  breakAnywhere?: boolean;
};

/**
 * Result of laying out the *content* of a block.
 * The position is fixed to the top left edge of the padding.
 */
export type LayoutContent = {
  frame: Omit<Frame, 'x' | 'y'>;
  remainder?: Block;
  forcedBreak?: boolean;
};

/**
 * The widths a block can take when it is sized by its content.
 */
export type WidthRange = {
  /** The smallest width that does not overflow, e.g. the longest word of a text. */
  min: number;
  /** The width needed to show the content without wrapping. */
  max: number;
};

export async function layoutPages(def: DocumentDefinition, ctx: MakerCtx): Promise<Page[]> {
  const pages: Page[] = [];
  let remainingBlocks = def.content;
  let pageNumber = 1;
  // CSS truncates margins after unforced breaks but preserves them after forced breaks
  let skipTopMargin = false;

  const pageSize = applyOrientation(def.pageSize ?? paperSizes.A4, def.pageOrientation);

  const makePage = async () => {
    const pageInfo = { pageNumber: pageNumber++, pageSize };
    const pageMargin = def.margin?.(pageInfo) ?? defaultPageMargin;
    const header = await layoutHeader(def.header?.(pageInfo), pageSize, ctx);
    const footer = await layoutFooter(def.footer?.(pageInfo), pageSize, ctx);

    const x = 0;
    const y = (header?.y ?? 0) + (header?.height ?? 0);
    const width = pageSize.width;
    const height = (footer?.y ?? pageSize.height) - y;
    const contentBox = subtractEdges({ x, y, width, height }, pageMargin);

    const { frame, remainder, forcedBreak } = await layoutPageContent(
      remainingBlocks,
      contentBox,
      ctx,
      skipTopMargin,
    );
    skipTopMargin = !forcedBreak;
    if (ctx.guides) {
      frame.objects = [
        createFrameGuides(frame, { type: 'empty', margin: pageMargin, isPage: true }),
      ];
    }
    remainingBlocks = remainder;
    pages.push({
      size: pageSize,
      content: frame,
      header,
      footer,
      pdfPage: new PDFPage(pageInfo.pageSize.width, pageInfo.pageSize.height),
    });
  };

  while (remainingBlocks?.length) {
    await makePage();
  }
  // If there are no content blocks, insert an empty block to create a single page.
  if (pages.length === 0) {
    await makePage();
  }

  // Re-layout headers and footers to provide them with the final page count. Backgrounds and
  // foregrounds don't affect the content, so they are only laid out here.
  for (const [idx, page] of pages.entries()) {
    const pageInfo = { pageCount: pages.length, pageNumber: idx + 1, pageSize };
    page.header = await layoutHeader(def.header?.(pageInfo), pageSize, ctx);
    page.footer = await layoutFooter(def.footer?.(pageInfo), pageSize, ctx);
    page.background = await layoutPageLayer(def.background?.(pageInfo), pageSize, ctx);
    page.foreground = await layoutPageLayer(def.foreground?.(pageInfo), pageSize, ctx);
  }
  return pages.map(pickDefined);
}

async function layoutHeader(header: Block | undefined, pageSize: Size, ctx: MakerCtx) {
  if (!header) return undefined;
  const box = subtractEdges({ x: 0, y: 0, ...pageSize }, header.margin);
  const { frame } = await layoutBlock(header, box, ctx, { keepTogether: true });
  return frame;
}

async function layoutFooter(footer: Block | undefined, pageSize: Size, ctx: MakerCtx) {
  if (!footer) return undefined;
  const box = subtractEdges({ x: 0, y: 0, ...pageSize }, footer.margin);
  const { frame } = await layoutBlock(footer, box, ctx, { keepTogether: true });
  frame.y = pageSize.height - frame.height - (footer.margin?.bottom ?? 0);
  return frame;
}

/**
 * Lays out a background or foreground block on the full page.
 */
async function layoutPageLayer(block: Block | undefined, pageSize: Size, ctx: MakerCtx) {
  if (!block) return undefined;
  const box = subtractEdges({ x: 0, y: 0, ...pageSize }, block.margin);
  const { frame } = await layoutBlock(block, box, ctx, { keepTogether: true });
  frame.y += getAlignOffsetY(block, box.height - frame.height);
  return frame;
}

async function layoutPageContent(blocks: Block[], box: Box, ctx: MakerCtx, skipTopMargin: boolean) {
  // We create a dummy rows block and enforce a page break if the content does not fit
  const block = { type: 'rows' as const, rows: blocks };
  // The bottom margin of the last block does not need to fit on the page
  const opts = { skipTopMargin, skipBottomMargin: true, breakAnywhere: true };
  const { frame, remainder, forcedBreak } = await layoutBlock(block, box, ctx, opts);
  return {
    frame: { ...frame, ...box },
    remainder: (remainder as RowsBlock)?.rows ?? [],
    forcedBreak,
  };
}

export async function layoutBlock(
  block: Block,
  box: Box,
  ctx: MakerCtx,
  opts?: LayoutOptions,
): Promise<LayoutResult> {
  const padding = block.padding ?? ZERO_EDGES;
  const autoWidth = await getAutoWidth(block, box, ctx);
  const width = block.width ?? autoWidth;
  // Subtract the padding from the box to get the content box.
  const contentBox = subtractEdges(
    { x: 0, y: 0, width: width ?? box.width, height: block.height ?? box.height },
    padding,
  );
  // Layout the *content* of the block, i.e. what's inside the padding.
  const result = await layoutBlockContent(block, contentBox, ctx, opts);
  // Finally, add the padding back to the frame size.
  // When the width/height is fixed, the padding must not be added.
  const frame = {
    ...result.frame,
    x: box.x,
    y: box.y,
    width: width ?? result.frame.width + padding.left + padding.right,
    height: block.height ?? result.frame.height + padding.top + padding.bottom,
  };
  addRotation(frame, block);
  addAnchor(frame, block);
  addGraphics(frame, block);
  if (ctx.guides) addGuides(frame, block, !!result.remainder, opts);
  const remainder = result.remainder && {
    ...result.remainder,
    splitBefore: true,
    // Like in CSS, all parts of a split block have the same width.
    ...(autoWidth != null ? { width: autoWidth, autoWidth: false } : undefined),
  };
  return { frame, remainder, forcedBreak: result.forcedBreak };
}

/**
 * Returns the width of a block with `auto` width, which is the width of its content, but not
 * more than the available width. Images are left out, they take the size of the scaled image.
 */
async function getAutoWidth(block: Block, box: Box, ctx: MakerCtx): Promise<number | undefined> {
  if (!block.autoWidth || block.width != null || block.type === 'image') return undefined;
  const range = await measureBlockWidth(block, ctx);
  return Math.min(range.max, box.width);
}

async function layoutBlockContent(
  block: Block,
  box: Box,
  ctx: MakerCtx,
  opts?: LayoutOptions,
): Promise<LayoutContent> {
  switch (block.type) {
    case 'text':
      return await layoutTextContent(block, box, ctx, opts);
    case 'image':
      return await layoutImageContent(block, box, ctx);
    case 'columns':
      return await layoutColumnsContent(block, box, ctx);
    case 'rows':
      return await layoutRowsContent(block, box, ctx, opts);
    case 'empty':
      return {
        frame: {
          height: block.height ?? 0,
          width: box.width,
        },
      };
  }
}

/**
 * Measures the width range of a block, including its padding but not its margin. Columns with
 * a fraction inside the block count with the width they need to fit their content at their
 * share.
 */
export async function measureBlockWidth(block: Block, ctx: MakerCtx): Promise<WidthRange> {
  if (block.width != null) return { min: block.width, max: block.width };
  const content = await measureBlockContent(block, ctx);
  const paddingX = block.padding ? block.padding.left + block.padding.right : 0;
  return { min: content.min + paddingX, max: content.max + paddingX };
}

async function measureBlockContent(block: Block, ctx: MakerCtx): Promise<WidthRange> {
  switch (block.type) {
    case 'text':
      return await measureTextContent(block, ctx);
    case 'image':
      return await measureImageContent(block, ctx);
    case 'columns':
      return await measureColumnsContent(block, ctx);
    case 'rows':
      return await measureRowsContent(block, ctx);
    case 'empty':
      return { min: 0, max: 0 };
  }
}

function addRotation(frame: Frame, block: Block) {
  if (block.rotate?.angle) {
    const { angle, cx = frame.width / 2, cy = frame.height / 2 } = block.rotate;
    frame.rotate = { angle, cx, cy };
  }
}

function addAnchor(frame: Frame, block: Block) {
  if (block.id) {
    (frame.objects ??= []).push(createAnchorObject(block.id));
  }
}

function createAnchorObject(name: string): AnchorObject {
  return { type: 'anchor', name, x: 0, y: 0 };
}

function addGraphics(frame: Frame, block: Block) {
  if (block.graphics) {
    const info = { width: frame.width, height: frame.height, padding: (block as any).padding };
    const shapes = block.graphics(info);
    if (shapes?.length) {
      // Insert graphics as first element to ensure they are rendered below text and images
      (frame.objects ??= []).unshift({ type: 'graphics', shapes });
    }
  }
}

function addGuides(frame: Frame, block: Block, splitAfter: boolean, opts?: LayoutOptions) {
  // The page content always continues on the next page, so it shows no split marks
  const split = opts?.breakAnywhere ? undefined : { top: block.splitBefore, bottom: splitAfter };
  const guides = createFrameGuides(frame, block, split);
  (frame.objects ??= []).push(guides);
}

/**
 * Returns the distance to move a block down in a box that has `freeHeight` left over, to
 * respect the block's vertical alignment. Negative when the block is taller than the box.
 */
export function getAlignOffsetY(block: Block, freeHeight: number): number {
  if (block.verticalAlign === 'middle') return freeHeight / 2;
  if (block.verticalAlign === 'bottom') return freeHeight;
  return 0;
}

/**
 * Whether a break inside the given block must be avoided, either because the user set
 * `breakInside: 'avoid'`, because the block has a fixed height, or because the layout keeps
 * the block together. The parts of a split block would each take the full fixed height.
 */
export function avoidsBreakInside(block: Block, opts?: LayoutOptions): boolean {
  return block.breakInside === 'avoid' || block.height != null || opts?.keepTogether === true;
}

export function isBreakPossible(blocks: Block[], idx: number) {
  if (!blocks[idx]) return false;
  // Allow break after the last block
  if (idx === blocks.length - 1) return true;
  // Ignore `avoid` where it is in conflict with `always` on the next/previous block.
  if (
    (blocks[idx]?.breakAfter === 'avoid' && blocks[idx + 1].breakBefore !== 'always') ||
    (blocks[idx + 1].breakBefore === 'avoid' && blocks[idx].breakAfter !== 'always')
  ) {
    return false;
  }
  return true;
}

/**
 * Returns the given remainder of a split block without its top margin, since margins
 * adjoining a break are truncated.
 */
export function withoutTopMargin<T extends Block>(block: T): T {
  return block.margin ? { ...block, margin: { ...block.margin, top: 0 } } : block;
}
