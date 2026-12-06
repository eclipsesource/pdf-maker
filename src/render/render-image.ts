import type { ImageOrientation } from '@ralfstx/pdf-core';

import type { Pos } from '../box.ts';
import type { ImageObject } from '../frame.ts';
import { isSvgImage } from '../image-loader.ts';
import type { Page } from '../page.ts';

export function renderImage(object: ImageObject, page: Page, base: Pos) {
  const x = base.x + object.x;
  const y = page.size.height - base.y - object.y - object.height;
  const { image, width, height } = object;

  const contentStream = page.pdfPage.contentStream;
  contentStream.saveGraphicsState().translate(x, y);
  if (isSvgImage(image)) {
    // A form XObject is drawn at its intrinsic size, unlike an image,
    // which is drawn into the unit square.
    contentStream.scale(width / image.width, height / image.height).drawXObject(image.xobject);
  } else {
    contentStream
      .applyTransformMatrix(...orientationMatrix(image.orientation, width, height))
      .drawImage(image.pdfImage);
  }
  contentStream.restoreGraphicsState();
}

type Matrix = [number, number, number, number, number, number];

/**
 * Returns the matrix that maps the unit square, into which an image is
 * drawn, onto a box of the given size, rotating or flipping the image
 * as required by its EXIF orientation.
 */
function orientationMatrix(orientation: ImageOrientation, w: number, h: number): Matrix {
  switch (orientation) {
    case 2: // flipped horizontally
      return [-w, 0, 0, h, w, 0];
    case 3: // rotated by 180 degrees
      return [-w, 0, 0, -h, w, h];
    case 4: // flipped vertically
      return [w, 0, 0, -h, 0, h];
    case 5: // flipped along the top-left to bottom-right diagonal
      return [0, -h, -w, 0, w, h];
    case 6: // rotated 90 degrees clockwise
      return [0, -h, w, 0, 0, h];
    case 7: // flipped along the top-right to bottom-left diagonal
      return [0, h, w, 0, 0, 0];
    case 8: // rotated 90 degrees counterclockwise
      return [0, h, -w, 0, w, 0];
    default:
      return [w, 0, 0, h, 0, 0];
  }
}
