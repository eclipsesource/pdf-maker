import type { Box } from '../box.ts';
import type { Frame } from '../frame.ts';
import type { MakerCtx } from '../maker-ctx.ts';
import type { Block, ColumnsBlock } from '../read/read-block.ts';
import type { LayoutContent, WidthRange } from './layout.ts';
import { layoutBlock, measureBlockWidth } from './layout.ts';

// Columns that get their smallest width get a bit more than that, so that rounding errors,
// e.g. from subtracting the padding, don't wrap a text that was measured to fit.
const epsilon = 1e-6;

const isFixed = (column: Block) => column.width != null;
// Columns of an auto width block are sized by their content, too. This matches the way the
// block is measured, so the columns get the width they need.
const isAuto = (column: Block, block: ColumnsBlock) =>
  !isFixed(column) && !!(column.autoWidth || block.autoWidth);
const isFlex = (column: Block, block: ColumnsBlock) => !isFixed(column) && !isAuto(column, block);

export async function layoutColumnsContent(
  block: ColumnsBlock,
  box: Box,
  ctx: MakerCtx,
): Promise<LayoutContent> {
  const children: Frame[] = [];

  const gap = block.gap ?? 0;
  let remainingWidth = box.width - getTotalGap(block);
  let maxColHeight = 0;

  /** Lays out a column in the given width, which does not include the margin. */
  const layoutColumn = async (column: Block, idx: number, width: number) => {
    const marginY = column.margin ? column.margin.top + column.margin.bottom : 0;
    const height = column.height ?? box.height;
    const colBox = { x: 0, y: 0, width, height };
    const colBlock = { ...column, autoWidth: isAuto(column, block) };
    const { frame } = await layoutBlock(colBlock, colBox, ctx, { keepTogether: true });
    children[idx] = frame;
    remainingWidth -= frame.width + getMarginX(column);
    maxColHeight = Math.max(maxColHeight, frame.height + marginY);
  };

  // layout fixed columns first
  for (const [idx, column] of block.columns.entries()) {
    if (isFixed(column)) {
      await layoutColumn(column, idx, column.width!);
    }
  }

  const autoColumns = [...block.columns.entries()].filter(([, column]) => isAuto(column, block));
  const flexColumns = [...block.columns.entries()].filter(([, column]) => isFlex(column, block));

  // The shares of these columns are strict, a long word does not widen a column. The only
  // limit is the margin and padding, since a smaller share would result in a negative width.
  const flexRanges = flexColumns.map(([, col]) => ({
    min: getMarginX(col) + getPaddingX(col),
    max: Infinity,
  }));
  const fractions = flexColumns.map(([, column]) => column.fraction ?? 1);

  // layout auto width columns, which share the width that the other columns don't need
  if (autoColumns.length) {
    const flexRange = await measureFlexColumns(
      flexColumns.map(([, col]) => col),
      ctx,
    );
    const reserved = flexRange.min + sum(autoColumns.map(([, col]) => getMarginX(col)));
    const ranges = await Promise.all(autoColumns.map(([, col]) => measureContentColumn(col, ctx)));
    const widths = shareWidth(ranges, remainingWidth - reserved);
    for (const [i, [idx, column]] of autoColumns.entries()) {
      await layoutColumn(column, idx, widths[i]);
    }
  }

  // divide the remaining width among the remaining columns and layout those
  const shares = shareWidth(flexRanges, remainingWidth, fractions);
  for (const [i, [idx, column]] of flexColumns.entries()) {
    await layoutColumn(column, idx, shares[i] - getMarginX(column));
  }

  // since we laid out columns out of order, we now need to set their correct x position
  let colX = box.x;
  block.columns.forEach((column, idx) => {
    const child = children[idx];
    colX += column.margin?.left ?? 0;
    child.x = colX;
    colX += child.width + (column.margin?.right ?? 0) + gap;
  });

  // set the y offset of each column and vertically align columns
  block.columns.forEach((column, idx) => {
    const child = children[idx];
    const marginY = column.margin ? column.margin.top + column.margin.bottom : 0;
    child.y = box.y + (column.margin?.top ?? 0);
    if (column.verticalAlign === 'middle') {
      child.y += (maxColHeight - child.height - marginY) / 2;
    } else if (column.verticalAlign === 'bottom') {
      child.y += maxColHeight - child.height - marginY;
    }
  });

  return {
    frame: {
      children,
      width: box.width,
      height: maxColHeight,
    },
  };
}

/**
 * Measures the total width of all columns, including their margins and the gaps. Columns that
 * share the width by their fractions count with the width they need for that, all others with
 * the width of their content.
 */
export async function measureColumnsContent(
  block: ColumnsBlock,
  ctx: MakerCtx,
): Promise<WidthRange> {
  const flexColumns = block.columns.filter((column) => isFlex(column, block));
  const flexRange = await measureFlexColumns(flexColumns, ctx);
  let min = getTotalGap(block) + flexRange.min;
  let max = getTotalGap(block) + flexRange.max;
  for (const column of block.columns) {
    if (isFlex(column, block)) continue;
    const range = await measureContentColumn(column, ctx);
    min += range.min + getMarginX(column);
    max += range.max + getMarginX(column);
  }
  return { min, max };
}

/**
 * Measures the width that the given columns need to fit their content, including their
 * margins, when they divide this width by their fractions. The column that needs the most for
 * its fraction decides.
 */
async function measureFlexColumns(columns: Block[], ctx: MakerCtx): Promise<WidthRange> {
  const fractions = columns.map((column) => column.fraction ?? 1);
  const total = sum(fractions);
  let min = 0;
  let max = 0;
  for (const [idx, column] of columns.entries()) {
    const range = await measureBlockWidth(column, ctx);
    // Multiply first, so that very small fractions don't overflow.
    const scale = (width: number) =>
      ((width + getMarginX(column) + epsilon) * total) / fractions[idx];
    min = Math.max(min, scale(range.min));
    max = Math.max(max, scale(range.max));
  }
  return { min, max };
}

/**
 * Measures a column that does not share the width by a fraction. Unless its width is fixed, it
 * is laid out as a block with auto width.
 */
async function measureContentColumn(column: Block, ctx: MakerCtx): Promise<WidthRange> {
  return await measureBlockWidth({ ...column, autoWidth: true }, ctx);
}

/**
 * Divides the given width among columns in proportion to their weights, equally by default,
 * but gives no column less than its smallest width or more than it needs. Columns that hit one
 * of these limits leave the difference to the others.
 */
function shareWidth(ranges: WidthRange[], width: number, weights = ranges.map(() => 1)): number[] {
  const widths: number[] = [];
  let rest = width;
  let open = ranges.map((_, idx) => idx);
  while (open.length) {
    const total = sum(open.map((idx) => weights[idx]));
    // Multiply first, so that very small weights don't overflow.
    const share = (idx: number) => (rest * weights[idx]) / total;
    const tooSmall = open.filter((idx) => ranges[idx].min > share(idx));
    const tooLarge = open.filter((idx) => ranges[idx].max < share(idx));
    if (!tooSmall.length && !tooLarge.length) {
      open.forEach((idx) => (widths[idx] = share(idx)));
      break;
    }
    // Settle only the limits that are off by more in total, as in CSS flexbox. Settling
    // both at once could fix a column to a limit that it would not hit in the end.
    const missing = sum(tooSmall.map((idx) => ranges[idx].min - share(idx)));
    const spare = sum(tooLarge.map((idx) => share(idx) - ranges[idx].max));
    const settled = missing >= spare ? tooSmall : tooLarge;
    for (const idx of settled) {
      widths[idx] = missing >= spare ? ranges[idx].min : ranges[idx].max;
      rest -= widths[idx];
    }
    open = open.filter((idx) => !settled.includes(idx));
  }
  return widths;
}

function getTotalGap(block: ColumnsBlock): number {
  return (block.gap ?? 0) * Math.max(0, block.columns.length - 1);
}

function getMarginX(block: Block): number {
  return block.margin ? block.margin.left + block.margin.right : 0;
}

function getPaddingX(block: Block): number {
  return block.padding ? block.padding.left + block.padding.right : 0;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
