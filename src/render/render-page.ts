import type { PDFDocument } from '@ralfstx/pdf-core';

import type { Pos } from '../box.ts';
import type { AnchorObject, Frame, LinkObject } from '../frame.ts';
import type { Page } from '../page.ts';
import { round } from '../util/utils.ts';
import { renderGraphics } from './render-graphics.ts';
import { renderImage } from './render-image.ts';
import { renderText } from './render-text.ts';

export function renderPage(page: Page, pdfDoc: PDFDocument) {
  pdfDoc.addPage(page.pdfPage);
  if (page.background) renderFrame(page.background, page);
  if (page.header) renderFrame(page.header, page);
  renderFrame(page.content, page);
  if (page.footer) renderFrame(page.footer, page);
  if (page.foreground) renderFrame(page.foreground, page);
}

export function renderFrame(frame: Frame, page: Page, base?: Pos) {
  if (!frame.rotate) return renderFrameContent(frame, page, base);
  const cs = page.pdfPage.contentStream;
  // Text attributes set inside are undone when the graphics state is restored.
  const textState = page.textState && { ...page.textState };
  cs.saveGraphicsState();
  applyRotation(frame, page, base);
  renderFrameContent(frame, page, base);
  cs.restoreGraphicsState();
  page.textState = textState;
}

function applyRotation(frame: Frame, page: Page, base?: Pos) {
  const { angle, cx, cy } = frame.rotate!;
  // the center of rotation in PDF coordinates
  const x = frame.x + (base?.x ?? 0) + cx;
  const y = page.size.height - (frame.y + (base?.y ?? 0) + cy);
  // In PDF, the y axis points up, so a clockwise rotation has a negative angle.
  const cos = Math.cos(-angle * (Math.PI / 180));
  const sin = Math.sin(-angle * (Math.PI / 180));
  const dx = x - x * cos + y * sin;
  const dy = y - x * sin - y * cos;
  page.pdfPage.contentStream.applyTransformMatrix(
    round(cos),
    round(sin),
    round(-sin),
    round(cos),
    round(dx),
    round(dy),
  );
}

function renderFrameContent(frame: Frame, page: Page, base?: Pos) {
  const topLeft = { x: frame.x + (base?.x ?? 0), y: frame.y + (base?.y ?? 0) };
  frame.objects?.forEach((object) => {
    if (object.type === 'graphics') {
      renderGraphics(object, page, topLeft);
    }
    if (object.type === 'text') {
      renderText(object, page, topLeft);
    }
    if (object.type === 'anchor') {
      renderAnchor(object, page, topLeft);
    }
    if (object.type === 'link') {
      renderLink(object, page, topLeft);
    }
    if (object.type === 'image') {
      renderImage(object, page, topLeft);
    }
  });
  frame.children?.forEach((frame) => {
    renderFrame(frame, page, topLeft);
  });
}

function renderAnchor(obj: AnchorObject, page: Page, base: Pos) {
  const name = obj.name;
  const x = base.x + obj.x;
  const y = page.size.height - base.y - obj.y;
  page.pdfPage.addDestination({ name: toUtf8String(name), x, y });
}

function renderLink(obj: LinkObject, page: Page, base: Pos) {
  const { width, height, url } = obj;
  const x = base.x + obj.x;
  const y = page.size.height - base.y - obj.y - height;
  if (url.startsWith('#')) {
    // Internal link
    const destination = toUtf8String(url.slice(1));
    page.pdfPage.addLink({ type: 'destination', x, y, width, height, destination });
  } else {
    // External link
    page.pdfPage.addLink({ type: 'url', x, y, width, height, url: encodeUrl(url) });
  }
}

/**
 * Encodes a text as UTF-8, with one character per byte. Used for the
 * names of destinations, which are byte strings in a PDF.
 */
function toUtf8String(name: string): string {
  return Array.from(new TextEncoder().encode(name), (byte) => String.fromCharCode(byte)).join('');
}

/**
 * Percent-encodes all non-ASCII characters, since URLs in a PDF must be
 * ASCII. Everything else is kept, as the URL may already be encoded.
 */
function encodeUrl(url: string): string {
  return toUtf8String(url).replace(
    /[\x80-\xff]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}
