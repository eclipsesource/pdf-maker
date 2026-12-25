import { describe, expect, it } from 'vitest';

import {
  readBlock,
  readColumnsBlock,
  readRowsBlock,
  readText,
  readTextBlock,
} from './read-block.ts';

describe('readBlock', () => {
  it('accepts empty object', () => {
    expect(readBlock({})).toEqual({ type: 'empty' });
  });

  it('includes all block properties', () => {
    const input = {
      padding: 6,
      margin: 5,
      width: '50pt',
      height: '80pt',
      verticalAlign: 'middle',
      rotate: { angle: 45, cx: 1 },
      graphics: [{ type: 'rect', x: 1, y: 2, width: 3, height: 4 }],
    };

    const result = readBlock(input);

    expect(result).toEqual({
      type: 'empty',
      padding: { left: 6, right: 6, top: 6, bottom: 6 },
      margin: { left: 5, right: 5, top: 5, bottom: 5 },
      width: 50,
      height: 80,
      verticalAlign: 'middle',
      rotate: { angle: 45, cx: 1 },
      graphics: expect.any(Function),
    });
  });

  it('reads lengths for the center of rotate', () => {
    const result = readBlock({ rotate: { angle: 45, cx: '1in', cy: 20 } });

    expect(result.rotate).toEqual({ angle: 45, cx: 72, cy: 20 });
  });

  it('checks rotate', () => {
    expect(() => readBlock({ rotate: 45 })).toThrow(
      new TypeError('Invalid value for "rotate": Expected object, got: 45'),
    );
    expect(() => readBlock({ rotate: { cx: 1 } })).toThrow(
      new TypeError('Invalid value for "rotate": Missing value for "angle"'),
    );
    expect(() => readBlock({ rotate: { angle: 45, cx: 'foo' } })).toThrow(
      new TypeError(
        'Invalid value for "rotate/cx": Expected number or length string, got: \'foo\'',
      ),
    );
  });

  it('reads block by its type', () => {
    expect(readBlock({ type: 'text', text: 'foo' })).toEqual({
      type: 'text',
      text: [{ text: 'foo', attrs: {} }],
    });
    expect(readBlock({ type: 'image', image: 'foo' })).toEqual({ type: 'image', image: 'foo' });
    expect(readBlock({ type: 'columns', columns: [] })).toEqual({ type: 'columns', columns: [] });
    expect(readBlock({ type: 'rows', rows: [] })).toEqual({ type: 'rows', rows: [] });
    expect(readBlock({ type: 'empty', height: 10 })).toEqual({ type: 'empty', height: 10 });
  });

  it('rejects unknown type', () => {
    expect(() => readBlock({ type: 'table' })).toThrow(
      new TypeError(
        `Invalid value for "type": Expected one of ('text', 'image', 'columns', 'rows', 'empty'), got: 'table'`,
      ),
    );
  });

  it('rejects block with type but without content property', () => {
    expect(() => readBlock({ type: 'text' })).toThrow(new TypeError('Missing value for "text"'));
    expect(() => readBlock({ type: 'rows' })).toThrow(new TypeError('Missing value for "rows"'));
  });

  it('rejects block with content property that does not match type', () => {
    expect(() => readBlock({ type: 'image', text: 'foo' })).toThrow(
      new TypeError("Expected property 'image' for block type 'image', got: 'text'"),
    );
    expect(() => readBlock({ type: 'empty', text: 'foo' })).toThrow(
      new TypeError("Expected no content property for block type 'empty', got: 'text'"),
    );
  });

  it('rejects block with more than one content key', () => {
    const input = { text: 'foo', rows: [] };

    expect(() => readBlock(input)).toThrow(
      new TypeError(
        "Expected only one of ('text', 'image', 'columns', 'rows'), got: ('text', 'rows')",
      ),
    );
  });

  it('reports path of nested block with more than one content key', () => {
    const input = { rows: [{ text: 'foo' }, { columns: [{ image: 'foo', columns: [] }] }] };

    expect(() => readBlock(input)).toThrow(
      new TypeError(
        'Invalid value for "rows/1/columns/0": ' +
          "Expected only one of ('text', 'image', 'columns', 'rows'), got: ('image', 'columns')",
      ),
    );
  });
});

describe('readColumnsBlock', () => {
  it('merges text properties with default style', () => {
    const content = { columns: [{ text: 'foo' }, { text: 'bar' }], fontSize: 8 };
    const defaultStyle = { fontSize: 10, italic: true };

    const result = readColumnsBlock(content, defaultStyle);

    expect(result).toEqual({
      type: 'columns',
      columns: [
        { type: 'text', text: [{ text: 'foo', attrs: { fontSize: 8, fontStyle: 'italic' } }] },
        { type: 'text', text: [{ text: 'bar', attrs: { fontSize: 8, fontStyle: 'italic' } }] },
      ],
    });
  });

  it('passes textAlign property to included blocks', () => {
    const content = { columns: [{ text: 'foo' }, { text: 'bar' }], textAlign: 'right' };

    const result = readColumnsBlock(content);

    expect(result).toEqual({
      type: 'columns',
      columns: [
        { type: 'text', text: [{ text: 'foo', attrs: {} }], textAlign: 'right' },
        { type: 'text', text: [{ text: 'bar', attrs: {} }], textAlign: 'right' },
      ],
    });
  });

  it('reads gap as length', () => {
    expect(readColumnsBlock({ columns: [], gap: 5 })).toEqual({
      type: 'columns',
      columns: [],
      gap: 5,
    });
    expect(readColumnsBlock({ columns: [], gap: '1in' }).gap).toEqual(72);
    expect(readColumnsBlock({ columns: [], gap: 0 }).gap).toEqual(0);
  });

  it('throws for invalid gap', () => {
    expect(() => readColumnsBlock({ columns: [], gap: -1 })).toThrow(
      new TypeError('Invalid value for "gap": Expected length that is not negative, got: -1'),
    );
    expect(() => readColumnsBlock({ columns: [], gap: '-5mm' })).toThrow(
      new TypeError(`Invalid value for "gap": Expected length that is not negative, got: '-5mm'`),
    );
    expect(() => readColumnsBlock({ columns: [], gap: NaN })).toThrow(
      new TypeError('Invalid value for "gap": Expected length that is not negative, got: NaN'),
    );
    expect(() => readColumnsBlock({ columns: [], gap: 'foo' })).toThrow(
      new TypeError(`Invalid value for "gap": Expected length that is not negative, got: 'foo'`),
    );
  });
});

describe('readRowsBlock', () => {
  it('merges text properties with default style', () => {
    const content = { rows: [{ text: 'foo' }, { text: 'bar' }], fontSize: 8 };
    const defaultStyle = { fontSize: 10, italic: true };

    const result = readRowsBlock(content, defaultStyle);

    expect(result).toEqual({
      type: 'rows',
      rows: [
        { type: 'text', text: [{ text: 'foo', attrs: { fontSize: 8, fontStyle: 'italic' } }] },
        { type: 'text', text: [{ text: 'bar', attrs: { fontSize: 8, fontStyle: 'italic' } }] },
      ],
    });
  });

  it('passes textAlign property to included blocks', () => {
    const content = { rows: [{ text: 'foo' }, { text: 'bar' }], textAlign: 'right' };

    const result = readRowsBlock(content);

    expect(result).toEqual({
      type: 'rows',
      rows: [
        { type: 'text', text: [{ text: 'foo', attrs: {} }], textAlign: 'right' },
        { type: 'text', text: [{ text: 'bar', attrs: {} }], textAlign: 'right' },
      ],
    });
  });

  it('passes text properties to block inserted after break', () => {
    const content = { rows: [], insertAfterBreak: () => ({ text: 'foo' }), fontSize: 8 };
    const defaultStyle = { fontSize: 10, italic: true };

    const result = readRowsBlock(content, defaultStyle);

    expect(result.insertAfterBreak?.()).toEqual({
      type: 'text',
      text: [{ text: 'foo', attrs: { fontSize: 8, fontStyle: 'italic' } }],
    });
  });
});

describe('readTextBlock', () => {
  it('includes all block properties', () => {
    const input = {
      text: 'foo',
      graphics: [{ type: 'rect', x: 1, y: 2, width: 3, height: 4 }],
      margin: 5,
      padding: 6,
      width: '50pt',
      height: '80pt',
      verticalAlign: 'middle',
    };

    const result = readTextBlock(input);

    expect(result).toEqual({
      type: 'text',
      text: [{ text: 'foo', attrs: {} }],
      graphics: expect.any(Function),
      margin: { left: 5, right: 5, top: 5, bottom: 5 },
      padding: { left: 6, right: 6, top: 6, bottom: 6 },
      width: 50,
      height: 80,
      verticalAlign: 'middle',
    });
  });

  it('includes text properties', () => {
    const input = {
      text: ['foo', 'bar'],
      rise: 3,
      letterSpacing: 5,
    };

    const result = readTextBlock(input);

    expect(result.text).toEqual([
      { text: 'foo', attrs: { rise: 3, letterSpacing: 5 } },
      { text: 'bar', attrs: { rise: 3, letterSpacing: 5 } },
    ]);
  });

  it('includes default attrs in text', () => {
    const input = { text: 'foo' };
    const defaultAttrs = { fontSize: 14, lineHeight: 1.5 };

    const result = readTextBlock(input, defaultAttrs);

    expect(result).toEqual({
      type: 'text',
      text: [{ text: 'foo', attrs: { fontSize: 14, lineHeight: 1.5 } }],
    });
  });

  it('checks text', () => {
    const input = { text: 23 };

    expect(() => readTextBlock(input)).toThrow(
      new TypeError(
        'Invalid value for "text": Expected string, object with text property, or array of text, got: 23',
      ),
    );
  });

  it('checks graphics', () => {
    const input = { text: [], graphics: 'foo' };

    expect(() => readTextBlock(input)).toThrow(
      new TypeError('Invalid value for "graphics": Expected array, got: \'foo\''),
    );
  });

  it('checks margin', () => {
    const input = { text: [], margin: 'foo' };

    expect(() => readTextBlock(input)).toThrow(
      new TypeError('Invalid value for "margin": Expected number or length string, got: \'foo\''),
    );
  });

  it('checks padding', () => {
    const input = { text: [], padding: 'foo' };

    expect(() => readTextBlock(input)).toThrow(
      new TypeError('Invalid value for "padding": Expected number or length string, got: \'foo\''),
    );
  });

  it('reads auto width', () => {
    const result = readTextBlock({ text: [], width: 'auto' });

    expect(result).toEqual({ type: 'text', text: [], autoWidth: true });
    expect(result).not.toHaveProperty('width');
  });

  it('reads width as fraction', () => {
    const result = readTextBlock({ text: [], width: '2fr' });

    expect(result).toEqual({ type: 'text', text: [], fraction: 2 });
    expect(result).not.toHaveProperty('width');
  });

  it('reads fractions with decimals', () => {
    expect(readTextBlock({ text: [], width: '1.5fr' }).fraction).toBe(1.5);
    expect(readTextBlock({ text: [], width: '.5fr' }).fraction).toBe(0.5);
  });

  it('checks width', () => {
    const input = { text: [], width: 'foo' };

    expect(() => readTextBlock(input)).toThrow(
      new TypeError(
        "Invalid value for \"width\": Expected number, length string, fraction, or 'auto', got: 'foo'",
      ),
    );
  });

  it('accepts the smallest and the largest fraction', () => {
    expect(readTextBlock({ text: [], width: '0.001fr' }).fraction).toBe(0.001);
    expect(readTextBlock({ text: [], width: '1000000fr' }).fraction).toBe(1_000_000);
  });

  it.each([
    '0fr',
    '0.0009fr',
    '1000000.1fr',
    `1${'0'.repeat(400)}fr`,
    '-1fr',
    'fr',
    'xfr',
    '1 fr',
    '1e2fr',
  ])('rejects the fraction %s', (width) => {
    const input = { text: [], width };

    expect(() => readTextBlock(input)).toThrow(
      new TypeError(
        `Invalid value for "width": Expected fraction between 0.001 and 1000000, got: '${width}'`,
      ),
    );
  });

  it('checks height', () => {
    const input = { text: [], height: 'foo' };

    expect(() => readTextBlock(input)).toThrow(
      new TypeError('Invalid value for "height": Expected number or length string, got: \'foo\''),
    );
  });

  it('checks verticalAlign', () => {
    const input = { text: [], verticalAlign: 'foo' };

    expect(() => readTextBlock(input)).toThrow(
      new TypeError(
        "Invalid value for \"verticalAlign\": Expected one of ('top', 'middle', 'bottom'), got: 'foo'",
      ),
    );
  });

  it('includes font shaping properties', () => {
    const input = {
      text: 'foo',
      fontKerning: 'none',
      fontVariantLigatures: 'none',
      fontFeatureSettings: { smcp: true, tnum: true },
    };

    const result = readTextBlock(input);

    expect(result.text).toEqual([
      {
        text: 'foo',
        attrs: {
          fontKerning: 'none',
          fontVariantLigatures: 'none',
          fontFeatureSettings: { smcp: true, tnum: true },
        },
      },
    ]);
  });

  it('checks fontKerning', () => {
    const input = { text: [], fontKerning: 'foo' };

    expect(() => readTextBlock(input)).toThrow(
      new TypeError(
        "Invalid value for \"fontKerning\": Expected one of ('normal', 'none'), got: 'foo'",
      ),
    );
  });

  it('checks fontVariantLigatures', () => {
    const input = { text: [], fontVariantLigatures: 'foo' };

    expect(() => readTextBlock(input)).toThrow(
      new TypeError(
        "Invalid value for \"fontVariantLigatures\": Expected one of ('normal', 'none'), got: 'foo'",
      ),
    );
  });

  it('checks fontFeatureSettings type', () => {
    const input = { text: [], fontFeatureSettings: 'liga 0' };

    expect(() => readTextBlock(input)).toThrow(
      new TypeError(
        'Invalid value for "fontFeatureSettings": Expected object with boolean values, got: \'liga 0\'',
      ),
    );
  });

  it('checks fontFeatureSettings values', () => {
    const input = { text: [], fontFeatureSettings: { smcp: 1 } };

    expect(() => readTextBlock(input)).toThrow(
      new TypeError(
        'Invalid value for "fontFeatureSettings": Expected boolean for feature "smcp", got: 1',
      ),
    );
  });

  it('includes language property', () => {
    const input = { text: 'foo', language: 'de' };

    const result = readTextBlock(input);

    expect(result.text).toEqual([{ text: 'foo', attrs: { language: 'de' } }]);
  });

  it('inherits language from default attrs', () => {
    const input = { text: 'foo' };
    const defaultAttrs = { language: 'de' };

    const result = readTextBlock(input, defaultAttrs);

    expect(result.text).toEqual([{ text: 'foo', attrs: { language: 'de' } }]);
  });

  it('allows span to override inherited language', () => {
    const input = { text: { text: 'foo', language: 'fr' } };
    const defaultAttrs = { language: 'de' };

    const result = readTextBlock(input, defaultAttrs);

    expect(result.text).toEqual([{ text: 'foo', attrs: { language: 'fr' } }]);
  });

  it('checks language type', () => {
    const input = { text: [], language: 23 };

    expect(() => readTextBlock(input)).toThrow(
      new TypeError('Invalid value for "language": Expected string, got: 23'),
    );
  });

  it('rejects invalid language format', () => {
    const input = { text: [], language: '123' };

    expect(() => readTextBlock(input)).toThrow(
      new TypeError(
        'Invalid value for "language": Expected string matching pattern /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{1,8})*$/, got: \'123\'',
      ),
    );
  });
});

describe('readText', () => {
  it('accepts a string', () => {
    const attrs = { fontStyle: 'italic' } as const;

    expect(readText('foo', attrs)).toEqual([{ text: 'foo', attrs }]);
  });

  it('accepts an object', () => {
    const result = readText({ text: 'foo', bold: true }, { fontStyle: 'italic' });

    expect(result).toEqual([{ text: 'foo', attrs: { fontStyle: 'italic', fontWeight: 700 } }]);
  });

  it('accepts fontWeight and fontStyle', () => {
    const result = readText({ text: 'foo', fontStyle: 'oblique', fontWeight: 900 }, {});

    expect(result).toEqual([{ text: 'foo', attrs: { fontStyle: 'oblique', fontWeight: 900 } }]);
  });

  it('overrides italic with fontStyle', () => {
    const result = readText({ text: 'foo', italic: true, fontStyle: 'oblique' }, {});

    expect(result).toEqual([{ text: 'foo', attrs: { fontStyle: 'oblique' } }]);
  });

  it('overrides bold with fontWeight', () => {
    const result = readText({ text: 'foo', bold: true, fontWeight: 500 }, {});

    expect(result).toEqual([{ text: 'foo', attrs: { fontWeight: 500 } }]);
  });

  it('accepts an array', () => {
    const result = readText([{ text: 'foo', bold: true }], { fontStyle: 'italic' });

    expect(result).toEqual([{ text: 'foo', attrs: { fontStyle: 'italic', fontWeight: 700 } }]);
  });

  it('accepts empty array', () => {
    expect(readText([], {})).toEqual([]);
  });

  it('flattens nested structures', () => {
    const input = [
      { text: 'foo', bold: true },
      { text: [{ text: 'bar' }] },
      { text: { text: { text: 'baz', fontSize: 23 } } },
    ];

    const result = readText(input, { fontStyle: 'italic' });

    expect(result).toEqual([
      { text: 'foo', attrs: { fontStyle: 'italic', fontWeight: 700 } },
      { text: 'bar', attrs: { fontStyle: 'italic' } },
      { text: 'baz', attrs: { fontStyle: 'italic', fontSize: 23 } },
    ]);
  });

  it('throws on invalid type', () => {
    expect(() => readText([23 as any], {})).toThrow(
      new TypeError('Expected string, object with text property, or array of text, got: 23'),
    );
  });
});
