import { ZERO_EDGES } from './box.ts';
import { rgb } from './colors.ts';
import type {
  Frame,
  GraphicsObject,
  LineObject,
  PathObject,
  RectObject,
  Shape,
  TextRowObject,
} from './frame.ts';
import type { Block } from './read/read-block.ts';
import { parseSvgPath } from './svg/svg-paths.ts';
import { compact } from './util/utils.ts';

/** Edges of a frame where its block was split across pages, so its content continues. */
export type SplitEdges = { top?: boolean; bottom?: boolean };

export function createFrameGuides(
  frame: Frame,
  block: Block & { isPage?: boolean },
  split?: SplitEdges,
): GraphicsObject {
  const { width: w, height: h } = frame;
  const { left: ml, right: mr, top: mt, bottom: mb } = block.margin ?? ZERO_EDGES;
  const { left: pl, right: pr, top: pt, bottom: pb } = block.padding ?? ZERO_EDGES;
  const { isPage: page } = block;
  const stroke = { lineColor: rgb(0, 0, 0), lineWidth: 0.5, lineOpacity: 0.25 };
  const mFill = { fillColor: rgb(0.9, 0.8, 0.3), fillOpacity: 0.15 };
  const pFill = { fillColor: rgb(0.2, 0.2, 0.7), fillOpacity: 0.15 };
  const shapes = compact([
    ...createFrameOutline(w, h, stroke, split),
    // margin
    !!mt && rect({ x: -ml, y: -mt, width: w + ml + mr, height: mt, ...mFill }),
    !!ml && rect({ x: -ml, y: 0, width: ml, height: h, ...mFill }),
    !!mr && rect({ x: w, y: 0, width: mr, height: h, ...mFill }),
    !!mb && rect({ x: -ml, y: h, width: w + ml + mr, height: mb, ...mFill }),
    // padding
    !!pt && rect({ x: 0, y: 0, width: w, height: pt, ...pFill }),
    !!pl && rect({ x: 0, y: pt, width: pl, height: h - pt - pb, ...pFill }),
    !!pr && rect({ x: w - pr, y: pt, width: pr, height: h - pt - pb, ...pFill }),
    !!pb && rect({ x: 0, y: h - pb, width: w, height: pb, ...pFill }),
    ...createBreakMarks(w, h, block),
    // for pages, separator lines for header and footer
    page && line({ x1: -ml, y1: -mt, x2: w + mr + ml, y2: -mt, ...stroke }),
    page && line({ x1: -ml, y1: h + mb, x2: w + mr + ml, y2: h + mb, ...stroke }),
  ]);
  return { type: 'graphics', shapes };
}

export function createRowGuides({ x, y, width, height, baseline }: TextRowObject): GraphicsObject {
  const stroke = { lineColor: rgb(0, 0.5, 0), lineWidth: 0.5, lineOpacity: 0.25 };
  const by = y + baseline;
  const shapes = [
    rect({ x, y, width, height, ...stroke }),
    line({ x1: x, y1: by, x2: x + width, y2: by, ...stroke }),
  ];
  return { type: 'graphics', shapes };
}

/**
 * Creates the outline of a frame. Edges where the block was split are dashed, showing that
 * the content continues elsewhere.
 */
function createFrameOutline(
  w: number,
  h: number,
  stroke: Omit<LineObject, 'type' | 'x1' | 'y1' | 'x2' | 'y2'>,
  split?: SplitEdges,
): Shape[] {
  if (!split?.top && !split?.bottom) return [rect({ x: 0, y: 0, width: w, height: h, ...stroke })];
  const edge = (open?: boolean) => (open ? { ...stroke, lineDash: [3, 2] } : stroke);
  return [
    line({ x1: 0, y1: 0, x2: w, y2: 0, ...edge(split.top) }),
    line({ x1: w, y1: 0, x2: w, y2: h, ...stroke }),
    line({ x1: 0, y1: h, x2: w, y2: h, ...edge(split.bottom) }),
    line({ x1: 0, y1: 0, x2: 0, y2: h, ...stroke }),
  ];
}

const markColor = rgb(0.85, 0.51, 0.17);
// Distance of the marks from the right edge of the frame, and their size
const markOffset = 5;
const markSize = 3;

/**
 * Creates the marks for page break settings. They sit just outside the right edge of the
 * frame, so they never cover its content. A half circle with its flat side on the edge
 * attracts the neighbor (`avoid`), a wedge pointing at the neighbor repels it (`always`), and
 * a bracket holds the block together (`breakInside: 'avoid'`).
 */
function createBreakMarks(w: number, h: number, block: Block): Shape[] {
  const x = w + markOffset;
  const r = markSize;
  const fill = { fillColor: markColor };
  const stroke = { lineColor: markColor, lineWidth: 0.8, lineCap: 'round' as const };
  const halfCircle = (y: number, sweep: 0 | 1) =>
    path(`M${x - r},${y} A${r},${r} 0 0 ${sweep} ${x + r},${y} Z`, fill);
  const wedge = (y: number, tip: number) =>
    path(`M${x - r},${y} L${x + r},${y} L${x},${tip} Z`, fill);
  const c = Math.min(3, h / 2);
  return compact([
    block.breakInside === 'avoid' &&
      path(`M${x - c},0 Q${x},0 ${x},${c} L${x},${h - c} Q${x},${h} ${x - c},${h}`, stroke),
    block.breakBefore === 'avoid' && halfCircle(0, 0),
    block.breakAfter === 'avoid' && halfCircle(h, 1),
    block.breakBefore === 'always' && wedge(0, -r - 1),
    block.breakAfter === 'always' && wedge(h, h + r + 1),
  ]);
}

function path(d: string, attrs: Omit<PathObject, 'type' | 'commands'>): PathObject {
  return { type: 'path', commands: parseSvgPath(d), ...attrs };
}

function rect(args: Omit<RectObject, 'type'>): RectObject {
  return { type: 'rect', ...args };
}

function line(args: Omit<LineObject, 'type'>): LineObject {
  return { type: 'line', ...args };
}
