import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Box } from '../box.ts';
import type { MakerCtx } from '../maker-ctx.ts';
import type { ImageBlock } from '../read/read-block.ts';
import { fakeImage, fakeSvgImage } from '../test/test-utils.ts';
import { layoutImageContent, measureImageContent } from './layout-image.ts';

const mockImageLoader = vi.fn((selector: string) => {
  const match = /^(img|svg)-(\d+)-(\d+)$/.exec(selector);
  if (match) {
    const [width, height] = [Number(match[2]), Number(match[3])];
    const image = match[1] === 'svg' ? fakeSvgImage(width, height) : fakeImage(width, height);
    return Promise.resolve(image);
  }
  throw new Error(`Unknown image: ${selector}`);
});

describe('layout-image', () => {
  let box: Box;
  let ctx: MakerCtx;

  beforeEach(() => {
    box = { x: 20, y: 30, width: 400, height: 700 };
    ctx = { imageLoader: mockImageLoader } as unknown as MakerCtx;
  });

  describe('layoutImageContent', () => {
    it('respects fixed width and height', async () => {
      // width=1 and height=1 only *indicate* fixed width and height, the value should be ignored
      const block: ImageBlock = { type: 'image', image: 'img-720-480', width: 1, height: 1 };
      box = { x: 20, y: 30, width: 200, height: 100 };

      const { frame } = await layoutImageContent(block, box, ctx);

      expect(frame).toEqual({
        objects: [
          expect.objectContaining({ x: 20 + (200 - 150) / 2, y: 30, width: 150, height: 100 }),
        ],
        width: 200,
        height: 100,
      });
    });

    it('calls imageLoader with the image URL', async () => {
      const block: ImageBlock = { type: 'image', image: 'img-720-480', width: 30, height: 40 };
      box = { x: 20, y: 30, width: 200, height: 100 };

      await layoutImageContent(block, box, ctx);

      expect(mockImageLoader).toHaveBeenCalledWith('img-720-480');
    });

    ['img-720-480', 'img-72-48', 'svg-720-480'].forEach((image) => {
      describe(`with ${image}`, () => {
        it('scales image to fixed width', async () => {
          const block: ImageBlock = { type: 'image', image, width: 1 };
          box = { x: 20, y: 30, width: 300, height: 500 };

          const { frame } = await layoutImageContent(block, box, ctx);

          expect(frame).toEqual({
            objects: [expect.objectContaining({ type: 'image', width: 300, height: 200 })],
            width: 300,
            height: 200,
          });
        });

        it('scales image to fixed height', async () => {
          const block: ImageBlock = { type: 'image', image, height: 1 };
          box = { x: 20, y: 30, width: 500, height: 200 };

          const { frame } = await layoutImageContent(block, box, ctx);

          expect(frame).toEqual({
            objects: [expect.objectContaining({ type: 'image', width: 300, height: 200 })],
            width: box.width,
            height: 200,
          });
        });

        it('scales image to fit into fixed width and height', async () => {
          const block: ImageBlock = { type: 'image', image, width: 1, height: 1 };
          box = { x: 20, y: 30, width: 300, height: 300 };

          const { frame } = await layoutImageContent(block, box, ctx);

          expect(frame.objects).toEqual([
            expect.objectContaining({ type: 'image', width: 300, height: 200 }),
          ]);
        });
      });
    });

    it('scales image down to fit into available width with fixed height', async () => {
      const block: ImageBlock = { type: 'image', image: 'img-720-480', height: 1 };
      box = { x: 20, y: 30, width: 300, height: 400 };

      const { frame } = await layoutImageContent(block, box, ctx);

      expect(frame).toEqual({
        objects: [expect.objectContaining({ type: 'image', width: 300, height: 200 })],
        width: 300,
        height: 400,
      });
    });

    it('centers image vertically in block with fixed height', async () => {
      const block: ImageBlock = { type: 'image', image: 'img-720-480', width: 1, height: 1 };
      box = { x: 20, y: 30, width: 300, height: 300 };

      const { frame } = await layoutImageContent(block, box, ctx);

      expect(frame).toEqual({
        objects: [expect.objectContaining({ x: 20, y: 30 + (300 - 200) / 2 })],
        width: 300,
        height: 300,
      });
    });

    it('does not scale image if no fixed bounds', async () => {
      const block: ImageBlock = { type: 'image', image: 'img-72-48' };

      const { frame } = await layoutImageContent(block, box, ctx);

      expect(frame).toEqual({
        objects: [expect.objectContaining({ type: 'image', width: 72, height: 48 })],
        width: box.width,
        height: 48,
      });
    });

    it('takes the available width but does not scale image with a fraction', async () => {
      const block: ImageBlock = { type: 'image', image: 'img-72-48', fraction: 2 };

      const { frame } = await layoutImageContent(block, box, ctx);

      expect(frame).toEqual({
        objects: [
          expect.objectContaining({ x: 20 + (400 - 72) / 2, y: 30, width: 72, height: 48 }),
        ],
        width: box.width,
        height: 48,
      });
    });

    it('scales image down to fit into available width if no fixed bounds', async () => {
      const block: ImageBlock = { type: 'image', image: 'img-720-480' };

      const { frame } = await layoutImageContent(block, box, ctx);

      expect(frame).toEqual({
        objects: [expect.objectContaining({ type: 'image', width: 400, height: (400 * 2) / 3 })],
        width: box.width,
        height: (400 * 2) / 3,
      });
    });

    it('center-aligns image by default', async () => {
      const block: ImageBlock = { type: 'image', image: 'img-72-48' };

      const { frame } = await layoutImageContent(block, box, ctx);

      expect(frame.objects).toEqual([
        expect.objectContaining({ type: 'image', x: 20 + (400 - 72) / 2, y: 30 }),
      ]);
    });

    it('left-aligns image', async () => {
      const block: ImageBlock = { type: 'image', image: 'img-72-48', imageAlign: 'left' };

      const { frame } = await layoutImageContent(block, box, ctx);

      expect(frame.objects).toEqual([expect.objectContaining({ type: 'image', x: 20, y: 30 })]);
    });

    it('right-aligns image', async () => {
      const block: ImageBlock = { type: 'image', image: 'img-72-48', imageAlign: 'right' };

      const { frame } = await layoutImageContent(block, box, ctx);

      expect(frame.objects).toEqual([
        expect.objectContaining({ type: 'image', x: 20 + 400 - 72, y: 30 }),
      ]);
    });

    it('does not scale SVG image up if no fixed bounds', async () => {
      const block: ImageBlock = { type: 'image', image: 'svg-72-48' };

      const { frame } = await layoutImageContent(block, box, ctx);

      expect(frame).toEqual({
        objects: [
          expect.objectContaining({
            type: 'image',
            image: expect.objectContaining({ width: 72, height: 48 }),
            width: 72,
            height: 48,
          }),
        ],
        width: box.width,
        height: 48,
      });
    });

    it('does not aligns image in block with auto width', async () => {
      const block: ImageBlock = {
        type: 'image',
        image: 'img-72-48',
        imageAlign: 'right',
        autoWidth: true,
      };

      const { frame } = await layoutImageContent(block, box, ctx);

      expect(frame.objects).toEqual([expect.objectContaining({ type: 'image', x: 20, y: 30 })]);
    });
  });

  describe('measureImageContent', () => {
    it('returns natural width', async () => {
      const block: ImageBlock = { type: 'image', image: 'img-300-200' };

      expect(await measureImageContent(block, ctx)).toEqual({ min: 0, max: 300 });
    });

    it('returns scaled width for fixed height', async () => {
      const padding = { left: 5, right: 5, top: 10, bottom: 10 };
      const block: ImageBlock = { type: 'image', image: 'img-300-200', height: 120, padding };

      expect(await measureImageContent(block, ctx)).toEqual({ min: 0, max: 150 });
    });
  });
});
