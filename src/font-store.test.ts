import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { FontStyle } from './api/text.ts';
import { FontStore } from './font-store.ts';
import type { FontDef } from './fonts.ts';
import { mkData } from './test/test-utils.ts';

vi.mock('@ralfstx/pdf-core', async (importOriginal) => {
  // eslint-disable-next-line @typescript-eslint/consistent-type-imports
  const original = await importOriginal<typeof import('@ralfstx/pdf-core')>();
  return {
    ...original,
    PDFEmbeddedFont: class {
      fontName: string;
      constructor(data: Uint8Array) {
        this.fontName = 'MockFont:' + String.fromCharCode(...data);
      }
    },
  };
});

describe('FontStore', () => {
  describe('selectFont', () => {
    let store: FontStore;

    beforeEach(() => {
      store = createTestStore();
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('rejects when no fonts defined', async () => {
      const store = new FontStore();

      await expect(store.selectFont({ fontFamily: 'Foo' })).rejects.toThrow(
        new Error("Could not load font for 'Foo', style=normal, weight=normal", {
          cause: new Error('No fonts defined'),
        }),
      );
    });

    it('rejects for unknown font name', async () => {
      await expect(store.selectFont({ fontFamily: 'Unknown' })).rejects.toThrow(
        new Error("Could not load font for 'Unknown', style=normal, weight=normal", {
          cause: new Error(
            "No matching font found for family 'Unknown'. Registered families are: 'Test', 'Other'.",
          ),
        }),
      );
    });

    it('rejects when no matching font style can be found', async () => {
      const store = new FontStore([fakeFontDef('Test'), fakeFontDef('Test', { weight: 700 })]);

      await expect(store.selectFont({ fontFamily: 'Test', fontStyle: 'italic' })).rejects.toThrow(
        new Error("Could not load font for 'Test', style=italic, weight=normal", {
          cause: new Error("No matching font found for 'Test', style=italic"),
        }),
      );
    });

    it('selects different font variants', async () => {
      const fontFamily = 'Test';

      const font1 = await store.selectFont({ fontFamily });
      const font2 = await store.selectFont({ fontFamily, fontWeight: 'bold' });
      const font3 = await store.selectFont({ fontFamily, fontStyle: 'italic' });
      const font4 = await store.selectFont({ fontFamily, fontStyle: 'italic', fontWeight: 'bold' });

      expect(font1.fontName).toBe('MockFont:Test:normal:400');
      expect(font2.fontName).toBe('MockFont:Test:normal:700');
      expect(font3.fontName).toBe('MockFont:Test:italic:400');
      expect(font4.fontName).toBe('MockFont:Test:italic:700');
    });

    it('selects first matching font if no family specified', async () => {
      const font1 = await store.selectFont({});
      expect(font1.fontName).toBe('MockFont:Test:normal:400');

      const font2 = await store.selectFont({ fontWeight: 'bold' });
      expect(font2.fontName).toBe('MockFont:Test:normal:700');

      const font3 = await store.selectFont({ fontStyle: 'italic' });
      expect(font3.fontName).toBe('MockFont:Test:italic:400');

      const font4 = await store.selectFont({ fontStyle: 'italic', fontWeight: 'bold' });
      expect(font4.fontName).toBe('MockFont:Test:italic:700');
    });

    it('selects font with matching font family', async () => {
      await expect(store.selectFont({ fontFamily: 'Other' })).resolves.toEqual(
        expect.objectContaining({ fontName: 'MockFont:Other:normal:400' }),
      );
    });

    it('falls back to oblique when no italic font can be found', async () => {
      const store = new FontStore([
        fakeFontDef('Test'),
        fakeFontDef('Test', { style: 'oblique' }),
        fakeFontDef('Test', { weight: 700 }),
        fakeFontDef('Test', { style: 'oblique', weight: 700 }),
      ]);

      await expect(store.selectFont({ fontFamily: 'Test', fontStyle: 'italic' })).resolves.toEqual(
        expect.objectContaining({ fontName: 'MockFont:Test:oblique:400' }),
      );
    });

    it('falls back to italic when no oblique font can be found', async () => {
      const store = new FontStore([
        fakeFontDef('Test'),
        fakeFontDef('Test', { style: 'italic' }),
        fakeFontDef('Test', { weight: 700 }),
        fakeFontDef('Test', { style: 'italic', weight: 700 }),
      ]);

      const font = await store.selectFont({ fontFamily: 'Test', fontStyle: 'italic' });

      expect(font).toEqual(expect.objectContaining({ fontName: 'MockFont:Test:italic:400' }));
    });

    it('falls back when no matching font weight can be found', async () => {
      await expect(store.selectFont({ fontFamily: 'Other', fontWeight: 'bold' })).resolves.toEqual(
        expect.objectContaining({ fontName: 'MockFont:Other:normal:400' }),
      );
      await expect(store.selectFont({ fontFamily: 'Other', fontWeight: 200 })).resolves.toEqual(
        expect.objectContaining({ fontName: 'MockFont:Other:normal:400' }),
      );
    });

    it('rejects if font could not be loaded', async () => {
      await expect(store.selectFont({ fontFamily: 'foo' })).rejects.toThrow(
        new Error("Could not load font for 'foo', style=normal, weight=normal", {
          cause: new Error(
            "No matching font found for family 'foo'. Registered families are: 'Test', 'Other'.",
          ),
        }),
      );
    });

    it('returns same font object for different selectors that match the same font', async () => {
      const font = await store.selectFont({ fontFamily: 'Other' });

      expect(await store.selectFont({ fontFamily: 'Other', fontWeight: 400 })).toBe(font);
      expect(await store.selectFont({ fontFamily: 'Other', fontWeight: 'bold' })).toBe(font);
    });

    it('returns same font object for concurrent calls', async () => {
      const [font1, font2] = await Promise.all([
        store.selectFont({ fontFamily: 'Test' }),
        store.selectFont({ fontFamily: 'Test' }),
      ]);

      expect(font1).toBe(font2);
    });
  });
});

function fakeFontDef(family: string, options?: { style?: FontStyle; weight?: number }): FontDef {
  const style = options?.style ?? 'normal';
  const weight = options?.weight ?? 400;
  const data = mkData([family, style, weight].join(':'));
  return { family, style, weight, data };
}

function createTestStore(): FontStore {
  return new FontStore([
    fakeFontDef('Test'),
    fakeFontDef('Test', { style: 'italic' }),
    fakeFontDef('Test', { style: 'oblique' }),
    fakeFontDef('Test', { weight: 700 }),
    fakeFontDef('Test', { style: 'italic', weight: 700 }),
    fakeFontDef('Test', { style: 'oblique', weight: 700 }),
    fakeFontDef('Other'),
  ]);
}
