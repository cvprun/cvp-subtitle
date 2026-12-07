import {describe, expect, it} from 'vitest';

import {
  convertToAss,
  cuesToAss,
  detectSubtitleFormat,
  formatAssTime,
  parseSrtCues,
  parseVttCues,
  parseAssTimeInput,
} from '@/lib/convert';

const SRT = `1
00:00:01,000 --> 00:00:03,500
안녕하세요
두 번째 줄

2
00:00:04,250 --> 00:00:06,000
<i>기울임</i> 그리고 <b>굵게</b>
`;

const VTT = `WEBVTT

NOTE this block is metadata, not a cue

intro
00:00:01.000 --> 00:00:03.500 align:start position:10%
Hello there

00:01:02.125 --> 00:01:04.000
<v Speaker>With a voice tag</v>
`;

describe('detectSubtitleFormat', () => {
  it('recognizes each format from its content', () => {
    expect(detectSubtitleFormat(SRT)).toBe('srt');
    expect(detectSubtitleFormat(VTT)).toBe('vtt');
    expect(detectSubtitleFormat('[Script Info]\nScriptType: v4.00+\n')).toBe('ass');
  });

  it('sees through a BOM and CRLF line endings', () => {
    expect(detectSubtitleFormat('\uFEFFWEBVTT\r\n\r\n')).toBe('vtt');
    expect(detectSubtitleFormat(SRT.replace(/\n/g, '\r\n'))).toBe('srt');
  });

  it('falls back to the filename when the content is inconclusive', () => {
    expect(detectSubtitleFormat('', 'track.ass')).toBe('ass');
    expect(detectSubtitleFormat('', 'track.SRT')).toBe('srt');
    expect(detectSubtitleFormat('nothing here', 'notes.txt')).toBeNull();
  });
});

describe('formatAssTime', () => {
  it('renders H:MM:SS.CC in centiseconds', () => {
    expect(formatAssTime(0)).toBe('0:00:00.00');
    expect(formatAssTime(3_723_450)).toBe('1:02:03.45');
  });

  it('truncates sub-centisecond precision rather than rounding up a frame', () => {
    // SRT/VTT carry milliseconds; ASS only has centiseconds.
    expect(formatAssTime(1_009)).toBe('0:00:01.00');
    expect(formatAssTime(1_010)).toBe('0:00:01.01');
  });

  it('clamps negatives to zero', () => {
    expect(formatAssTime(-500)).toBe('0:00:00.00');
  });
});

describe('parseSrtCues', () => {
  it('reads timings and joins multi-line bodies with \\N', () => {
    const cues = parseSrtCues(SRT);
    expect(cues).toHaveLength(2);
    expect(cues[0]).toEqual({
      startMs: 1000,
      endMs: 3500,
      text: '안녕하세요\\N두 번째 줄',
    });
  });

  it('converts inline b/i/u tags to ASS overrides', () => {
    expect(parseSrtCues(SRT)[1].text).toBe(
      '{\\i1}기울임{\\i0} 그리고 {\\b1}굵게{\\b0}'
    );
  });

  it('accepts blocks with no index line', () => {
    const cues = parseSrtCues('00:00:02,000 --> 00:00:03,000\nno index\n');
    expect(cues).toEqual([{startMs: 2000, endMs: 3000, text: 'no index'}]);
  });

  it('survives CRLF and a BOM', () => {
    const cues = parseSrtCues(`\uFEFF${SRT.replace(/\n/g, '\r\n')}`);
    expect(cues).toHaveLength(2);
    expect(cues[0].text).toBe('안녕하세요\\N두 번째 줄');
  });

  it('skips malformed blocks instead of failing the whole file', () => {
    const cues = parseSrtCues(
      '1\nnot a timing\nbody\n\n2\n00:00:05,000 --> 00:00:06,000\nok\n'
    );
    expect(cues).toEqual([{startMs: 5000, endMs: 6000, text: 'ok'}]);
  });

  it('escapes literal braces so libass cannot read them as an override block', () => {
    const cues = parseSrtCues('00:00:01,000 --> 00:00:02,000\nuse {braces} here\n');
    expect(cues[0].text).toBe('use \\{braces\\} here');
  });

  it('maps a font color to ASS BGR order', () => {
    const cues = parseSrtCues(
      '00:00:01,000 --> 00:00:02,000\n<font color="#ff8800">warm</font>\n'
    );
    expect(cues[0].text).toBe('{\\c&H0088FF&}warm{\\c}');
  });
});

describe('parseVttCues', () => {
  it('ignores the header, NOTE blocks, cue ids and cue settings', () => {
    const cues = parseVttCues(VTT);
    expect(cues).toEqual([
      {startMs: 1000, endMs: 3500, text: 'Hello there'},
      {startMs: 62125, endMs: 64000, text: 'With a voice tag'},
    ]);
  });

  it('accepts timestamps without an hours field', () => {
    const cues = parseVttCues('WEBVTT\n\n00:30.500 --> 00:32.000\nshort form\n');
    expect(cues).toEqual([{startMs: 30500, endMs: 32000, text: 'short form'}]);
  });
});

describe('cuesToAss', () => {
  it('emits a document with the required sections and one Default style', () => {
    const ass = cuesToAss([{startMs: 1000, endMs: 2000, text: 'hi'}]);
    expect(ass).toContain('[Script Info]');
    expect(ass).toContain('[V4+ Styles]');
    expect(ass).toContain('[Events]');
    expect(ass).toContain('Style: Default,Arial,');
    expect(ass).toContain('Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,hi');
  });
});

describe('convertToAss', () => {
  it('passes an ASS document through untouched', () => {
    const original = '[Script Info]\nScriptType: v4.00+\n';
    expect(convertToAss(original, 'ass')).toBe(original);
  });

  it('produces a playable document from SRT', () => {
    const ass = convertToAss(SRT, 'srt');
    expect(ass).toContain(
      'Dialogue: 0,0:00:01.00,0:00:03.50,Default,,0,0,0,,안녕하세요\\N'
    );
    expect(
      ass
        .trimEnd()
        .split('\n')
        .filter(l => l.startsWith('Dialogue:'))
    ).toHaveLength(2);
  });

  it('refuses a file with no readable cues', () => {
    expect(() => convertToAss('just some prose', 'srt')).toThrow(/no subtitle cues/i);
  });
});

describe('parseAssTimeInput', () => {
  it('reads the format the editor prints', () => {
    expect(parseAssTimeInput('0:00:00.00')).toBe(0);
    expect(parseAssTimeInput('1:02:03.45')).toBeCloseTo(3723.45, 3);
  });

  it('accepts a missing hour field and a comma decimal', () => {
    expect(parseAssTimeInput('02:03')).toBe(123);
    expect(parseAssTimeInput('0:00:01,5')).toBeCloseTo(1.5, 3);
  });

  it('rejects anything it cannot read so the field can revert', () => {
    expect(parseAssTimeInput('')).toBeNull();
    expect(parseAssTimeInput('abc')).toBeNull();
    expect(parseAssTimeInput('1:2:3:4')).toBeNull();
  });
});
