import {describe, expect, it} from 'vitest';

import {
  anchorPosition,
  colorTag,
  editorOffset,
  fontSizeTag,
  fontTag,
  fromEditorText,
  insertBreak,
  insertTag,
  parseTagBlock,
  rawOffset,
  readLineTags,
  setAlignmentTag,
  setFadeTag,
  setPositionTag,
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

describe('line tags', () => {
  it('reads alignment, position and fade', () => {
    expect(readLineTags('{\\an8\\pos(640,80)\\fad(200,300)}글')).toEqual({
      alignment: 8,
      position: {x: 640, y: 80},
      move: false,
      fade: {in: 200, out: 300},
      complexFade: false,
    });
    expect(readLineTags('글')).toEqual({
      alignment: null,
      position: null,
      move: false,
      fade: null,
      complexFade: false,
    });
  });

  it('uses the first of repeated tags, as libass does', () => {
    const tags = readLineTags(
      '{\\an7\\pos(1,2)}a{\\an3\\pos(9,9)\\fad(1,1)}b{\\fad(5,5)}'
    );
    expect(tags.alignment).toBe(7);
    expect(tags.position).toEqual({x: 1, y: 2});
    expect(tags.fade).toEqual({in: 1, out: 1});
    // \move 가 \pos 보다 먼저면 \move 가 이긴다.
    expect(readLineTags('{\\move(0,0,10,10)\\pos(5,5)}a')).toMatchObject({
      move: true,
      position: null,
    });
  });

  it('maps the legacy \\a values and marks the seven-value fade', () => {
    expect(readLineTags('{\\a6}a').alignment).toBe(8);
    expect(readLineTags('{\\fade(255,0,255,0,100,200,300)}a').complexFade).toBe(true);
  });

  it('writes into the leading block or a new one', () => {
    expect(setPositionTag('글', {x: 10.5, y: 20})).toBe('{\\pos(10.5,20)}글');
    expect(setPositionTag('{\\b1}굵게', {x: 1, y: 2})).toBe('{\\b1\\pos(1,2)}굵게');
    expect(setAlignmentTag('{\\b1}굵게', 9)).toBe('{\\b1\\an9}굵게');
    expect(setFadeTag('글', {in: 200, out: 0})).toBe('{\\fad(200,0)}글');
  });

  it('replaces the tag in place and drops later copies', () => {
    expect(setPositionTag('a{\\pos(1,1)}b{\\pos(2,2)}', {x: 3, y: 4})).toBe(
      'a{\\pos(3,4)}b'
    );
    expect(setAlignmentTag('{\\a5\\b1}a', 2)).toBe('{\\an2\\b1}a');
  });

  it('removes the tag and the block it emptied, but not other empty blocks', () => {
    expect(setPositionTag('{\\pos(1,2)}글', null)).toBe('글');
    expect(setPositionTag('{\\b1\\pos(1,2)}글', null)).toBe('{\\b1}글');
    expect(setFadeTag('{\\fad(100,100)}{}글', {in: 0, out: 0})).toBe('{}글');
    expect(setAlignmentTag('글', null)).toBe('글');
  });

  it('keeps every other character when only the words change', () => {
    const text = '{\\b1}굵게{\\b0}, {\\pos(24,300)}글';
    const moved = setPositionTag(text, {x: 30, y: 310});
    expect(moved).toBe('{\\b1}굵게{\\b0}, {\\pos(30,310)}글');
    expect(readLineTags(moved).position).toEqual({x: 30, y: 310});
  });

  it('places a line without \\pos by its alignment and margins', () => {
    const res = {width: 1280, height: 720};
    const margins = {left: 20, right: 30, vertical: 40};
    expect(anchorPosition(2, res, margins)).toEqual({x: 640, y: 680});
    expect(anchorPosition(7, res, margins)).toEqual({x: 20, y: 40});
    expect(anchorPosition(6, res, margins)).toEqual({x: 1250, y: 360});
  });
});
