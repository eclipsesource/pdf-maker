import type { Box } from '../box.ts';
import type { Frame } from '../frame.ts';
import type { MakerCtx } from '../maker-ctx.ts';
import type { Block, ColumnsBlock } from '../read/read-block.ts';
import type { LayoutContent, WidthRange } from './layout.ts';
import { layoutBlock, measureBlockWidth } from './layout.ts';

// Columns that get their smallest width get a bit more than that, so that rounding errors,
// e.g. from subtracting the padding, don't wrap a text that was measured to fit.
const epsilon = 1e-6;

export async function layoutColumnsContent(
  block: ColumnsBlock,
  box: Box,
  ctx: MakerCtx,
): Promise<LayoutContent> {
  const children: Frame[] = [];

  const gap = block.gap ?? 0;
  let remainingWidth = box.width - getTotalGap(block);
  let maxColHeight = 0;

  const isFixed = (column: Block) => column.width != null;
  // Columns of an auto width block are sized by their content, too. This matches the way the
  // block is measured, so the columns get the width they need.
  const isAuto = (column: Block) => !isFixed(column) && !!(column.autoWidth || block.autoWidth);

  /** Lays out a column in the given width, which does not include the margin. */
  const layoutColumn = async (column: Block, idx: number, width: number) => {
    const marginY = column.margin ? column.margin.top + column.margin.bottom : 0;
    const height = column.height ?? box.height;
    const colBox = { x: 0, y: 0, width, height };
    const { frame } = await layoutBlock({ ...column, autoWidth: isAuto(column) }, colBox, ctx, {
      keepTogether: true,
    });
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

  const autoColumns = [...block.columns.entries()].filter(([, column]) => isAuto(column));
  const flexColumns = [...block.columns.entries()].filter(
    ([, column]) => !isFixed(column) && !isAuto(column),
  );

  // The shares of these columns are strict, a long word does not widen a column. The only
  // limit is the margin and padding, since a smaller share would result in a negative width.
  const flexRanges = flexColumns.map(([, col]) => ({
    min: getMarginX(col) + getPaddingX(col),
    max: Infinity,
  }));
  const fractions = flexColumns.map(([, column]) => column.fraction ?? 1);

  // layout auto width columns, which share the width that the other columns don't need
  if (autoColumns.length) {
    const reserved =
      (await measureFlexColumns(flexColumns, fractions, ctx)) +
      sum(autoColumns.map(([, col]) => getMarginX(col)));
    const ranges = await Promise.all(autoColumns.map(([, col]) => measureBlockWidth(col, ctx)));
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
 * Returns the smallest width that lets all the given columns fit their longest word when they
 * divide it by their fractions. The column that needs the most for its fraction decides.
 */
async function measureFlexColumns(
  columns: [number, Block][],
  fractions: number[],
  ctx: MakerCtx,
): Promise<number> {
  const total = sum(fractions);
  const widths = await Promise.all(
    columns.map(async ([, col], i) => {
      const range = await measureBlockWidth(col, ctx);
      // Multiply first, so that very small fractions don't overflow.
      return ((range.min + getMarginX(col) + epsilon) * total) / fractions[i];
    }),
  );
  return Math.max(0, ...widths);
}

/**
 * Measures the total width of all columns, including their margins and the gaps. All columns
 * are measured by their content, although columns without a fixed or auto width share the
 * width by their fractions in the layout.
 */
export async function measureColumnsContent(
  block: ColumnsBlock,
  ctx: MakerCtx,
): Promise<WidthRange> {
  let min = getTotalGap(block);
  let max = min;
  for (const column of block.columns) {
    const range = await measureBlockWidth(column, ctx);
    min += range.min + getMarginX(column);
    max += range.max + getMarginX(column);
  }
  return { min, max };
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
