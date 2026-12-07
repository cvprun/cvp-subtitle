import {describe, expect, it} from 'vitest';

import {
  colorTag,
  editorOffset,
  fontSizeTag,
  fontTag,
  fromEditorText,
  insertBreak,
  insertTag,
  parseTagBlock,
  rawOffset,
  toEditorText,
  toggleTag,
  tokenizeCueText,
  visibleText,
  wrapTag,
} from '@/lib/tags';

describe('insertTag', () => {
  it('opens a block at the cursor', () => {
    const edit = insertTag('안녕', 2, 2, '\\fs48');
    expect(edit.value).toBe('안녕{\\fs48}');
    expect(edit.selectionStart).toBe('안녕{\\fs48}'.length);
  });

  it('joins the block that already ends at the cursor', () => {
    const edit = insertTag('{\\b1}글자', 5, 5, '\\i1');
    // 블록을 새로 세우지 않고 안에 붙인다.
    expect(edit.value).toBe('{\\b1\\i1}글자');
  });

  it('does not join a block that ended earlier in the line', () => {
    const edit = insertTag('{\\b1}글자', 6, 6, '\\i1');
    expect(edit.value).toBe('{\\b1}글{\\i1}자');
  });

  it('keeps the selected text selected', () => {
    const edit = insertTag('가나다', 1, 3, '\\fs48');
    expect(edit.value).toBe('가{\\fs48}나다');
    expect(edit.value.slice(edit.selectionStart, edit.selectionEnd)).toBe('나다');
  });
});

describe('wrapTag', () => {
  it('wraps the selection with both halves', () => {
    const edit = wrapTag('가나다', 1, 2, '\\b1', '\\b0');
    expect(edit.value).toBe('가{\\b1}나{\\b0}다');
    expect(edit.value.slice(edit.selectionStart, edit.selectionEnd)).toBe('나');
  });

  it('inserts only the opening half without a selection', () => {
    expect(wrapTag('가나', 2, 2, '\\b1', '\\b0').value).toBe('가나{\\b1}');
  });

  it('wraps the whole line', () => {
    expect(wrapTag('대사', 0, 2, '\\i1', '\\i0').value).toBe('{\\i1}대사{\\i0}');
  });

  it('merges into neighbouring blocks on both ends', () => {
    const edit = wrapTag('{\\b1}가나', 5, 7, '\\i1', '\\i0');
    expect(edit.value).toBe('{\\b1\\i1}가나{\\i0}');
  });
});

describe('toggleTag', () => {
  it('writes the on and off values ASS expects', () => {
    expect(toggleTag('글', 0, 1, 'b').value).toBe('{\\b1}글{\\b0}');
    expect(toggleTag('글', 0, 1, 'u').value).toBe('{\\u1}글{\\u0}');
  });
});

describe('value tags', () => {
  it('writes primary colour as \\c and the others numbered', () => {
    expect(colorTag('#ff0000')).toBe('\\c&H0000FF&');
    expect(colorTag('#ff0000', 3)).toBe('\\3c&H0000FF&');
  });

  it('skips a font tag with no name', () => {
    expect(fontTag('  ')).toBeNull();
    expect(fontTag(' Arial ')).toBe('\\fnArial');
  });

  it('skips a size that libass cannot draw', () => {
    expect(fontSizeTag(0)).toBeNull();
    expect(fontSizeTag(-3)).toBeNull();
    expect(fontSizeTag(47.6)).toBe('\\fs48');
  });
});

describe('insertBreak', () => {
  it('replaces the selection with a hard break', () => {
    const edit = insertBreak('가나다', 1, 2);
    expect(edit.value).toBe('가\\N다');
    expect(edit.selectionStart).toBe(edit.selectionEnd);
  });
});

describe('visibleText', () => {
  it('drops override blocks', () => {
    expect(visibleText('{\\b1}굵게{\\b0} 보통')).toBe('굵게 보통');
  });

  it('turns hard breaks into newlines and hard spaces into spaces', () => {
    expect(visibleText('첫 줄\\N둘째 줄')).toBe('첫 줄\n둘째 줄');
    expect(visibleText('가\\h나')).toBe('가 나');
  });

  it('leaves plain text alone', () => {
    expect(visibleText('그냥 대사')).toBe('그냥 대사');
  });
});

describe('tokenizeCueText', () => {
  it('splits text, blocks, breaks and hard spaces and joins back to the source', () => {
    const text = '{\\b1}굵게{\\b0}\\N둘째\\h줄\\n끝';
    const tokens = tokenizeCueText(text);
    expect(tokens.map(token => token.kind)).toEqual([
      'block',
      'text',
      'block',
      'hardBreak',
      'text',
      'hardSpace',
      'text',
      'softBreak',
      'text',
    ]);
    expect(tokens.map(token => token.raw).join('')).toBe(text);
    expect(tokens[1]).toMatchObject({start: 5, end: 7, raw: '굵게'});
  });

  it('keeps an unclosed brace as text', () => {
    expect(tokenizeCueText('a {b')).toEqual([
      {kind: 'text', start: 0, end: 4, raw: 'a {b'},
    ]);
  });
});

describe('parseTagBlock', () => {
  it('names the tags in a block', () => {
    const tags = parseTagBlock('{\\b1\\pos(24,300)\\fs48\\fnNoto Sans}');
    expect(tags.map(tag => [tag.kind, tag.name, tag.value])).toEqual([
      ['bold', 'b', '1'],
      ['position', 'pos', '(24,300)'],
      ['fontSize', 'fs', '48'],
      ['font', 'fn', 'Noto Sans'],
    ]);
    expect(tags[0].off).toBe(false);
  });

  it('prefers the longest tag name', () => {
    expect(parseTagBlock('{\\fscx120\\fsp2\\fs30}').map(tag => tag.name)).toEqual([
      'fscx',
      'fsp',
      'fs',
    ]);
  });

  it('reads toggles that turn off and colours in RGB order', () => {
    const [off, colour, outline] = parseTagBlock('{\\i0\\c&H0000FF&\\3c&HFF0000&}');
    expect(off).toMatchObject({kind: 'italic', off: true});
    expect(colour).toMatchObject({kind: 'color', slot: 1, color: '#ff0000'});
    expect(outline).toMatchObject({kind: 'color', slot: 3, color: '#0000ff'});
  });

  it('keeps a parenthesised value whole, even with backslashes inside', () => {
    const tags = parseTagBlock('{\\t(0,500,\\fs30\\c&H00FF00&)\\fad(300,300)}');
    expect(tags.map(tag => tag.kind)).toEqual(['transform', 'fade']);
    expect(tags[0].raw).toBe('\\t(0,500,\\fs30\\c&H00FF00&)');
  });

  it('marks unknown tags and finds none in a comment block', () => {
    expect(parseTagBlock('{\\zz9}')[0]).toMatchObject({kind: 'other', raw: '\\zz9'});
    expect(parseTagBlock('{메모}')).toEqual([]);
  });
});

describe('editor text', () => {
  const raw = '첫\\N둘째\\N셋';

  it('turns only hard breaks into newlines and back', () => {
    expect(toEditorText(raw)).toBe('첫\n둘째\n셋');
    expect(fromEditorText(toEditorText(raw))).toBe(raw);
    expect(toEditorText('a\\nb\\hc')).toBe('a\\nb\\hc');
    expect(fromEditorText('a\r\nb')).toBe('a\\Nb');
  });

  it('maps offsets both ways', () => {
    const doc = toEditorText(raw);
    // '둘' 의 자리: 원문 3, 편집기 2.
    expect(editorOffset(raw, 3)).toBe(2);
    expect(rawOffset(doc, 2)).toBe(3);
    // '\' 와 'N' 사이는 줄바꿈 앞이다.
    expect(editorOffset(raw, 2)).toBe(1);
    expect(rawOffset(doc, doc.length)).toBe(raw.length);
    expect(editorOffset(raw, raw.length)).toBe(doc.length);
  });
});
