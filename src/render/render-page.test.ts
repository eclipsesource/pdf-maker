import type { PDFDocument, PDFFont } from '@ralfstx/pdf-core';
import { PDFPage } from '@ralfstx/pdf-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Size } from '../box.ts';
import type { Color } from '../colors.ts';
import { rgb } from '../colors.ts';
import type { Frame } from '../frame.ts';
import type { Page } from '../page.ts';
import { fakeFont, getContentStream } from '../test/test-utils.ts';
import { renderFrame, renderPage } from './render-page.ts';

describe('render-page', () => {
  let pdfPage: PDFPage;

  beforeEach(() => {
    pdfPage = new PDFPage(300, 400);
  });

  describe('renderPage', () => {
    let size: Size;
    let pdfDoc: PDFDocument;

    beforeEach(() => {
      size = { width: 300, height: 400 };
      pdfDoc = { addPage: vi.fn() } as unknown as PDFDocument;
    });

    it('renders content', () => {
      const content: Frame = {
        ...{ x: 50, y: 50, width: 280, height: 300 },
        objects: [
          { type: 'graphics', shapes: [{ type: 'rect', x: 0, y: 0, width: 280, height: 300 }] },
        ],
      };
      const page = { size, content, pdfPage };

      renderPage(page, pdfDoc);

      expect(getContentStream(page)).toEqual(
        ['q', '1 0 0 -1 50 350 cm', 'q', '0 0 280 300 re', 'S', 'Q', 'Q'].join('\n'),
      );
    });

    it('renders header', () => {
      const content = { x: 50, y: 50, width: 280, height: 300 };
      const header: Frame = {
        ...{ x: 50, y: 20, width: 280, height: 30 },
        objects: [
          { type: 'graphics', shapes: [{ type: 'rect', x: 0, y: 0, width: 280, height: 30 }] },
        ],
      };
      const page = { size, content, header, pdfPage };

      renderPage(page, pdfDoc);

      expect(getContentStream(page)).toEqual(
        ['q', '1 0 0 -1 50 380 cm', 'q', '0 0 280 30 re', 'S', 'Q', 'Q'].join('\n'),
      );
    });

    it('renders background below and foreground on top of everything else', () => {
      const rect = (width: number): Frame => ({
        ...{ x: 0, y: 0, width, height: 10 },
        objects: [{ type: 'graphics', shapes: [{ type: 'rect', x: 0, y: 0, width, height: 10 }] }],
      });
      const page = {
        size,
        pdfPage,
        // deliberately not in rendering order
        foreground: rect(5),
        footer: rect(4),
        content: rect(3),
        header: rect(2),
        background: rect(1),
      };

      renderPage(page, pdfDoc);

      const rects = getContentStream(page)
        .split('\n')
        .filter((line) => line.endsWith(' re'));
      expect(rects).toEqual([
        '0 0 1 10 re',
        '0 0 2 10 re',
        '0 0 3 10 re',
        '0 0 4 10 re',
        '0 0 5 10 re',
      ]);
    });

    it('renders footer', () => {
      const content = { x: 50, y: 50, width: 280, height: 300 };
      const footer: Frame = {
        ...{ x: 50, y: 350, width: 280, height: 30 },
        objects: [
          { type: 'graphics', shapes: [{ type: 'rect', x: 0, y: 0, width: 280, height: 30 }] },
        ],
      };
      const page = { size, content, footer, pdfPage };

      renderPage(page, pdfDoc);

      expect(getContentStream(page)).toEqual(
        ['q', '1 0 0 -1 50 50 cm', 'q', '0 0 280 30 re', 'S', 'Q', 'Q'].join('\n'),
      );
    });
  });

  describe('renderFrame', () => {
    let page: Page;
    let size: Size;
    let font: PDFFont;

    beforeEach(() => {
      size = { width: 500, height: 800 };
      page = { size, pdfPage } as Page;
      font = fakeFont('Test');
    });

    it('renders text objects', () => {
      const frame: Frame = {
        ...{ x: 10, y: 20, width: 200, height: 30 },
        objects: [
          {
            type: 'text',
            rows: [
              {
                x: 5,
                y: 10,
                width: 90,
                height: 14,
                baseline: 8,
                segments: [{ glyphs: font.shapeText('Test text'), fontSize: 12, font }],
              },
            ],
          },
        ],
      };

      renderFrame(frame, page);

      expect(getContentStream(page)).toEqual(
        [
          'BT',
          '1 0 0 1 15 762 Tm',
          '0 0 0 rg',
          '/Test-normal-400 12 Tf',
          '[<005400650073007400200074006500780074>] TJ',
          'ET',
        ].join('\n'),
      );
    });

    it('renders children relative to parent frame', () => {
      const frame: Frame = {
        ...{ x: 10, y: 20, width: 200, height: 100 },
        children: [
          {
            ...{ x: 10, y: 20, width: 80, height: 30 },
            objects: [
              {
                type: 'text',
                rows: [
                  {
                    x: 5,
                    y: 10,
                    width: 90,
                    height: 14,
                    baseline: 8,
                    segments: [{ glyphs: font.shapeText('Test text'), fontSize: 12, font }],
                  },
                ],
              },
            ],
          },
        ],
      };

      renderFrame(frame, page);

      // text rendered at (25, 750) + (10, 20)
      expect(getContentStream(page)).toEqual(
        [
          'BT',
          '1 0 0 1 25 742 Tm',
          '0 0 0 rg',
          '/Test-normal-400 12 Tf',
          '[<005400650073007400200074006500780074>] TJ',
          'ET',
        ].join('\n'),
      );
    });

    it('renders rotated frames in a rotated coordinate system', () => {
      const frame: Frame = {
        ...{ x: 10, y: 20, width: 100, height: 50 },
        rotate: { angle: 90, cx: 50, cy: 25 },
        objects: [
          { type: 'graphics', shapes: [{ type: 'rect', x: 0, y: 0, width: 100, height: 50 }] },
        ],
      };

      renderFrame(frame, page);

      expect(getContentStream(page)).toEqual(
        [
          'q',
          // rotates about [60, 800 - 45]
          '0 -1 1 0 -695 815 cm',
          ...['q', '1 0 0 -1 10 780 cm', 'q', '0 0 100 50 re', 'S', 'Q', 'Q'],
          'Q',
        ].join('\n'),
      );
    });

    it('rotates clockwise about the given point', () => {
      const frame: Frame = {
        ...{ x: 10, y: 20, width: 100, height: 50 },
        rotate: { angle: 30, cx: 40, cy: 10 },
      };

      renderFrame(frame, page);

      const [a, b, c, d, e, f] = getContentStream(page).split('\n')[1].split(' ').map(Number);
      const transform = (x: number, y: number) => [a * x + c * y + e, b * x + d * y + f];
      // the center of rotation in PDF coordinates, where the y axis points up
      const [cx, cy] = [10 + 40, 800 - (20 + 10)];
      const [x0, y0] = transform(cx, cy);
      expect(x0).toBeCloseTo(cx, 3);
      expect(y0).toBeCloseTo(cy, 3);
      // a point to the right of the center moves down
      const [x1, y1] = transform(cx + 10, cy);
      expect(x1).toBeCloseTo(cx + 10 * Math.cos(Math.PI / 6), 3);
      expect(y1).toBeCloseTo(cy - 10 * Math.sin(Math.PI / 6), 3);
    });

    it('rotates children of a rotated frame about a point relative to the parent', () => {
      const frame: Frame = {
        ...{ x: 10, y: 20, width: 100, height: 50 },
        children: [{ x: 30, y: 5, width: 20, height: 10, rotate: { angle: 180, cx: 10, cy: 5 } }],
      };

      renderFrame(frame, page);

      // rotates about [50, 800 - 30]
      expect(getContentStream(page)).toEqual(['q', '-1 0 0 -1 100 1540 cm', 'Q'].join('\n'));
    });

    it('restores the text state after a rotated frame', () => {
      const [black, red] = [rgb(0, 0, 0), rgb(1, 0, 0)];
      const frame: Frame = {
        ...{ x: 0, y: 0, width: 100, height: 60 },
        children: [
          textFrame(font, { color: black }),
          { ...textFrame(font, { color: red }), rotate: { angle: 90, cx: 0, cy: 0 } },
          // The color was reset to black when the rotated frame ended.
          textFrame(font, { color: red }),
          textFrame(font, { color: red }),
        ],
      };

      renderFrame(frame, page);

      const colors = getContentStream(page)
        .split('\n')
        .filter((line) => line.endsWith(' rg'));
      expect(colors).toEqual(['0 0 0 rg', '1 0 0 rg', '1 0 0 rg']);
    });

    it('does not forget the text state after a rotated frame', () => {
      const frame: Frame = {
        ...{ x: 0, y: 0, width: 100, height: 60 },
        children: [
          textFrame(font, { rise: 3 }),
          { ...textFrame(font, {}), rotate: { angle: 90, cx: 0, cy: 0 } },
          // The rise was reset to 3 when the rotated frame ended.
          textFrame(font, {}),
        ],
      };

      renderFrame(frame, page);

      const rises = getContentStream(page)
        .split('\n')
        .filter((line) => line.endsWith(' Ts'));
      expect(rises).toEqual(['3 Ts', '0 Ts', '0 Ts']);
    });

    it('renders named destinations (anchors)', () => {
      const frame: Frame = {
        ...{ x: 10, y: 20, width: 200, height: 30 },
        objects: [{ type: 'anchor', x: 1, y: 2, name: 'test-dest' }],
      };

      renderFrame(frame, page);

      expect([...page.pdfPage.destinations()]).toEqual([{ name: 'test-dest', x: 11, y: 778 }]);
    });

    it('renders link objects', () => {
      const frame: Frame = {
        ...{ x: 10, y: 20, width: 200, height: 30 },
        objects: [{ type: 'link', x: 1, y: 2, width: 80, height: 20, url: 'test-url' }],
      };

      renderFrame(frame, page);

      expect([...page.pdfPage.links()]).toEqual([
        {
          height: 20,
          type: 'url',
          url: 'test-url',
          width: 80,
          x: 11,
          y: 758,
        },
      ]);
    });

    it('percent-encodes non-ASCII characters in URLs', () => {
      const url = 'https://example.com/Łódź/ü%20😀?a=b&c#d';
      const frame: Frame = {
        ...{ x: 10, y: 20, width: 200, height: 30 },
        objects: [{ type: 'link', x: 1, y: 2, width: 80, height: 20, url }],
      };

      renderFrame(frame, page);

      expect([...page.pdfPage.links()]).toEqual([
        expect.objectContaining({
          url: 'https://example.com/%C5%81%C3%B3d%C5%BA/%C3%BC%20%F0%9F%98%80?a=b&c#d',
        }),
      ]);
    });

    it('encodes the names of anchors and internal links as UTF-8', () => {
      const frame: Frame = {
        ...{ x: 10, y: 20, width: 200, height: 30 },
        objects: [
          { type: 'anchor', x: 1, y: 2, name: 'Łü' },
          { type: 'link', x: 1, y: 2, width: 80, height: 20, url: '#Łü' },
        ],
      };

      renderFrame(frame, page);

      const name = '\xc5\x81\xc3\xbc';
      expect([...page.pdfPage.destinations()]).toEqual([expect.objectContaining({ name })]);
      expect([...page.pdfPage.links()]).toEqual([expect.objectContaining({ destination: name })]);
    });

    it('renders internal link objects', () => {
      const frame: Frame = {
        ...{ x: 10, y: 20, width: 200, height: 30 },
        objects: [{ type: 'link', x: 1, y: 2, width: 80, height: 20, url: '#test-id' }],
      };

      renderFrame(frame, page);

      expect([...page.pdfPage.links()]).toEqual([
        {
          type: 'destination',
          x: 11,
          y: 758,
          width: 80,
          height: 20,
          destination: 'test-id',
        },
      ]);
    });
  });
});

function textFrame(font: PDFFont, attrs: { color?: Color; rise?: number }): Frame {
  return {
    ...{ x: 0, y: 0, width: 100, height: 20 },
    objects: [
      {
        type: 'text',
        rows: [
          {
            ...{ x: 0, y: 0, width: 90, height: 14, baseline: 8 },
            segments: [{ glyphs: font.shapeText('a'), fontSize: 12, font, ...attrs }],
          },
        ],
      },
    ],
  };
}
