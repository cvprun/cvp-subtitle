import {describe, expect, it} from 'vitest';

import {
  createCue,
  createEmptyAssText,
  emptyAssDocument,
  parseAssDocument,
  playResolution,
  serializeAssDocument,
  sortCues,
} from '@/lib/document';

const SOURCE = `[Script Info]
Title: Sample
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1
Style: Title,Arial,72,&H00FFFF00,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,3,2,8,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:03.50,Default,Speaker,0000,0000,0000,,안녕하세요\\N두 번째 줄
Comment: 0,0:00:03.50,0:00:04.00,Default,,0000,0000,0000,,메모입니다
Dialogue: 0,0:00:04.00,0:00:06.00,Title,,0000,0000,0000,karaoke,{\\k30}카{\\k30}라{\\k30}오케
Dialogue: 1,0:00:06.00,0:00:08.00,Default,,10,20,30,,{\\pos(100,200)}위치 지정
Dialogue: 0,0:00:08.00,0:00:09.00,Default,,0000,0000,0000,,{\\p1}m 0 0 l 100 0 100 100 0 100{\\p0}
`;

describe('parseAssDocument', () => {
  it('keeps styles, the event format and every cue', () => {
    const doc = parseAssDocument(SOURCE);
    expect(doc.styles.map(s => s.Name)).toEqual(['Default', 'Title']);
    expect(doc.eventFormat).toContain('Effect');
    expect(doc.cues).toHaveLength(5);
  });

  it('merges Comment and Dialogue lines into one time-ordered list', () => {
    const doc = parseAssDocument(SOURCE);
    expect(doc.cues.map(c => c.kind)).toEqual([
      'dialogue',
      'comment',
      'dialogue',
      'dialogue',
      'dialogue',
    ]);
    expect(doc.cues.map(c => c.start)).toEqual([1, 3.5, 4, 6, 8]);
  });

  it('exposes the raw text of a cue, override tags and all', () => {
    const doc = parseAssDocument(SOURCE);
    expect(doc.cues[0].text).toBe('안녕하세요\\N두 번째 줄');
    expect(doc.cues[2].text).toBe('{\\k30}카{\\k30}라{\\k30}오케');
    expect(doc.cues[4].text).toBe('{\\p1}m 0 0 l 100 0 100 100 0 100{\\p0}');
  });

  it('carries the per-cue fields the editor exposes', () => {
    const doc = parseAssDocument(SOURCE);
    expect(doc.cues[0].name).toBe('Speaker');
    expect(doc.cues[2].effect?.name).toBe('karaoke');
    expect(doc.cues[3]).toMatchObject({
      layer: 1,
      marginL: 10,
      marginR: 20,
      marginV: 30,
    });
  });

  it('gives every cue a distinct id', () => {
    const doc = parseAssDocument(SOURCE);
    expect(new Set(doc.cues.map(c => c.id)).size).toBe(doc.cues.length);
  });
});

describe('serializeAssDocument', () => {
  it('round-trips a document without losing content', () => {
    const once = serializeAssDocument(parseAssDocument(SOURCE));
    expect(once).toContain('Style: Title,Arial,72');
    expect(once).toContain('Comment: 0,0:00:03.50,0:00:04.00,Default');
    expect(once).toContain('{\\k30}카{\\k30}라{\\k30}오케');
    expect(once).toContain('{\\p1}m 0 0 l 100 0 100 100 0 100{\\p0}');
    expect(once).toContain('Speaker');
    expect(once).toContain(',10,20,30,');
    expect(once).toContain('karaoke');
  });

  it('is stable across repeated round trips', () => {
    const once = serializeAssDocument(parseAssDocument(SOURCE));
    const twice = serializeAssDocument(parseAssDocument(once));
    expect(twice).toBe(once);
  });

  it('writes the text a user typed verbatim rather than a normalized form', () => {
    // 재파싱을 거치면 \c 가 \1c 로 정규화된다. 편집 중에는 사용자가 친 그대로 남아야
    // 커서 위치나 텍스트가 흔들리지 않는다.
    const doc = parseAssDocument(SOURCE);
    doc.cues[0] = {...doc.cues[0], text: '{\\c&H00FF00&}초록'};
    expect(serializeAssDocument(doc)).toContain('{\\c&H00FF00&}초록');
  });

  it('emits cues in time order regardless of array order', () => {
    const doc = parseAssDocument(SOURCE);
    const shuffled = {...doc, cues: [...doc.cues].reverse()};
    expect(serializeAssDocument(shuffled)).toBe(serializeAssDocument(doc));
  });
});

describe('structured ↔ source round trip', () => {
  // 원본 텍스트 탭은 문서 모델과 텍스트를 오간다. 스타일 필드 전수와 Comment 가
  // 그 왕복에서 살아남아야 안전판 노릇을 한다.
  it('preserves every style field through a full trip', () => {
    const doc = parseAssDocument(SOURCE);
    const reparsed = parseAssDocument(serializeAssDocument(doc));

    expect(reparsed.styles).toHaveLength(doc.styles.length);
    for (const [index, style] of doc.styles.entries()) {
      for (const key of Object.keys(style) as (keyof typeof style)[]) {
        expect(reparsed.styles[index][key]).toBe(style[key]);
      }
    }
    expect(reparsed.styleFormat).toEqual(doc.styleFormat);
    expect(reparsed.eventFormat).toEqual(doc.eventFormat);
  });

  it('preserves cue fields, comments and script info', () => {
    const doc = parseAssDocument(SOURCE);
    const reparsed = parseAssDocument(serializeAssDocument(doc));

    expect(reparsed.info).toEqual(doc.info);
    expect(reparsed.cues.map(c => c.kind)).toEqual(doc.cues.map(c => c.kind));
    expect(reparsed.cues.map(c => c.text)).toEqual(doc.cues.map(c => c.text));
    expect(reparsed.cues.map(c => [c.start, c.end, c.style, c.name, c.layer])).toEqual(
      doc.cues.map(c => [c.start, c.end, c.style, c.name, c.layer])
    );
    expect(reparsed.cues.map(c => c.effect?.name)).toEqual(
      doc.cues.map(c => c.effect?.name)
    );
  });

  it('survives repeated trips without drifting', () => {
    let text = serializeAssDocument(parseAssDocument(SOURCE));
    for (let i = 0; i < 3; i++) {
      const next = serializeAssDocument(parseAssDocument(text));
      expect(next).toBe(text);
      text = next;
    }
  });
});

describe('helpers', () => {
  it('sorts cues by start then end', () => {
    const doc = parseAssDocument(SOURCE);
    const sorted = sortCues([...doc.cues].reverse());
    expect(sorted.map(c => c.start)).toEqual([1, 3.5, 4, 6, 8]);
  });

  it('creates a cue with the document first style', () => {
    const doc = parseAssDocument(SOURCE);
    const cue = createCue(doc, {start: 10, end: 12});
    expect(cue).toMatchObject({kind: 'dialogue', style: 'Default', start: 10, end: 12});
    expect(cue.text).toBe('');
  });

  it('reads PlayRes, falling back to the ASS default when absent', () => {
    expect(playResolution(parseAssDocument(SOURCE))).toEqual({
      width: 1920,
      height: 1080,
    });
    const noRes = parseAssDocument('[Script Info]\nScriptType: v4.00+\n\n[Events]\n');
    expect(playResolution(noRes)).toEqual({width: 384, height: 288});
  });

  it('builds an empty document that serializes and reparses', () => {
    const doc = emptyAssDocument('New track');
    expect(doc.cues).toHaveLength(0);
    expect(doc.styles).toHaveLength(1);
    const text = serializeAssDocument(doc);
    expect(parseAssDocument(text).info.Title).toBe('New track');
  });
});

describe('createEmptyAssText', () => {
  it('parses back to no cues and one default style', () => {
    const doc = parseAssDocument(createEmptyAssText());
    expect(doc.cues).toEqual([]);
    expect(doc.styles.map(style => style.Name)).toEqual(['Default']);
    expect(playResolution(doc)).toEqual({width: 1920, height: 1080});
  });

  it('matches the empty document a new track starts from', () => {
    expect(createEmptyAssText({title: 'Track'})).toBe(
      serializeAssDocument(emptyAssDocument('Track'))
    );
  });

  it('takes the coordinate space and the title', () => {
    const doc = parseAssDocument(
      createEmptyAssText({title: 'Clip', playResX: 1280, playResY: 720})
    );
    expect(playResolution(doc)).toEqual({width: 1280, height: 720});
    expect(doc.info.Title).toBe('Clip');
  });
});
