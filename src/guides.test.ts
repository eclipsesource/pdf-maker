import { describe, expect, it } from 'vitest';

import { rgb } from './colors.ts';
import type { Frame, LineObject, PathObject, Shape } from './frame.ts';
import type { SplitEdges } from './guides.ts';
import { createFrameGuides } from './guides.ts';
import type { Block } from './read/read-block.ts';

const frame: Frame = { x: 0, y: 0, width: 100, height: 50 };
const markColor = rgb(0.85, 0.51, 0.17);

describe('createFrameGuides', () => {
  it('draws no break marks for a block without break settings', () => {
    expect(breakMarks({ type: 'empty' })).toEqual([]);
  });

  it('draws a half circle on the top edge for breakBefore = avoid', () => {
    const [mark] = breakMarks({ type: 'empty', breakBefore: 'avoid' }) as PathObject[];

    // Starts right of the frame at the top edge, the arc bulges down into the block
    expect(mark.commands[0]).toEqual({ op: 'M', params: [102, 0] });
    expect(mark.commands[1]).toEqual({ op: 'A', params: [3, 3, 0, 0, 0, 108, 0] });
    expect(mark.fillColor).toEqual(markColor);
  });

  it('draws a half circle on the bottom edge for breakAfter = avoid', () => {
    const [mark] = breakMarks({ type: 'empty', breakAfter: 'avoid' }) as PathObject[];

    // Starts right of the frame at the bottom edge, the arc bulges up into the block
    expect(mark.commands[0]).toEqual({ op: 'M', params: [102, 50] });
    expect(mark.commands[1]).toEqual({ op: 'A', params: [3, 3, 0, 0, 1, 108, 50] });
  });

  it('draws a wedge above the top edge for breakBefore = always', () => {
    const [mark] = breakMarks({ type: 'empty', breakBefore: 'always' }) as PathObject[];

    expect(mark.commands.slice(0, 3)).toEqual([
      { op: 'M', params: [102, 0] },
      { op: 'L', params: [108, 0] },
      { op: 'L', params: [105, -4] },
    ]);
  });

  it('draws a wedge below the bottom edge for breakAfter = always', () => {
    const [mark] = breakMarks({ type: 'empty', breakAfter: 'always' }) as PathObject[];

    expect(mark.commands.slice(0, 3)).toEqual([
      { op: 'M', params: [102, 50] },
      { op: 'L', params: [108, 50] },
      { op: 'L', params: [105, 54] },
    ]);
  });

  it('draws a bracket along the right edge for breakInside = avoid', () => {
    const [mark] = breakMarks({ type: 'empty', breakInside: 'avoid' }) as PathObject[];

    expect(mark.commands[0]).toEqual({ op: 'M', params: [102, 0] });
    expect(mark.commands.at(-1)).toEqual({ op: 'Q', params: [105, 50, 102, 50] });
    expect(mark.lineColor).toEqual(markColor);
    expect(mark.fillColor).toBeUndefined();
  });

  it('draws all marks of a block together', () => {
    const block: Block = {
      type: 'empty',
      breakBefore: 'avoid',
      breakAfter: 'always',
      breakInside: 'avoid',
    };

    expect(breakMarks(block)).toHaveLength(3);
  });

  it('draws the frame as a rectangle if the block was not split', () => {
    const { shapes } = createFrameGuides(frame, { type: 'empty' });

    expect(shapes[0]).toEqual(expect.objectContaining({ type: 'rect', width: 100, height: 50 }));
  });

  it('draws split edges of the frame dashed', () => {
    const { shapes } = createFrameGuides(frame, { type: 'empty' }, { top: true, bottom: true });

    const edges = shapes.slice(0, 4) as LineObject[];
    expect(edges.map(({ x1, y1, x2, y2 }) => [x1, y1, x2, y2])).toEqual([
      [0, 0, 100, 0],
      [100, 0, 100, 50],
      [0, 50, 100, 50],
      [0, 0, 0, 50],
    ]);
    expect(edges.map((edge) => !!edge.lineDash)).toEqual([true, false, true, false]);
  });

  it('does not draw break marks for split edges', () => {
    expect(breakMarks({ type: 'empty' }, { top: true, bottom: true })).toEqual([]);
  });
});

function breakMarks(block: Block, split?: SplitEdges): Shape[] {
  const { shapes } = createFrameGuides(frame, block, split);
  return shapes.filter(
    (shape) =>
      ('lineColor' in shape && isMarkColor(shape.lineColor)) ||
      ('fillColor' in shape && isMarkColor(shape.fillColor)),
  );
}

function isMarkColor(color: unknown): boolean {
  return JSON.stringify(color) === JSON.stringify(markColor);
}
