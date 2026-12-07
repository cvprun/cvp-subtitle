import {describe, expect, it} from 'vitest';

import {classifyFile, ingestFiles} from '~/intake/ingest';

const ASS = `[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0,0,0,,첫 줄
`;
const SRT = `1
00:00:01,000 --> 00:00:02,500
안녕하세요

2
00:00:03,000 --> 00:00:04,000
둘째 줄
`;
const VTT = `WEBVTT

00:00.500 --> 00:02.000
웹 자막
`;
const SIDECAR = JSON.stringify({
  version: 1,
  tracks: [{id: 'shape_1_rectangle', kind: 'rectangle', keyframes: []}],
});

const file = (name: string, text = '', type = '') => new File([text], name, {type});

describe('classifyFile', () => {
  it('tells videos, subtitles and sidecars apart', () => {
    expect(classifyFile(file('a.mp4', '', 'video/mp4'))).toBe('video');
    expect(classifyFile(file('a.MOV'))).toBe('video');
    expect(classifyFile(file('a.srt'))).toBe('subtitle');
    expect(classifyFile(file('a.ssa'))).toBe('subtitle');
    expect(classifyFile(file('a.shapes.json'))).toBe('sidecar');
    expect(classifyFile(file('a.json'))).toBe('unknown');
    expect(classifyFile(file('a.png', '', 'image/png'))).toBe('unknown');
  });
});

describe('ingestFiles', () => {
  it('keeps an ASS file as it is', async () => {
    const result = await ingestFiles([file('talk.ass', ASS)]);
    expect(result.subtitle).toEqual({
      name: 'talk',
      format: 'ass',
      ass: ASS,
      shapes: [],
    });
    expect(result.skipped).toEqual([]);
  });

  it('converts SRT and WebVTT to ASS', async () => {
    const srt = await ingestFiles([file('talk.srt', SRT)]);
    expect(srt.subtitle?.format).toBe('srt');
    expect(srt.subtitle?.ass).toContain('[Events]');
    expect(srt.subtitle?.ass).toContain('0:00:01.00,0:00:02.50');
    expect(srt.subtitle?.ass).toContain('둘째 줄');

    const vtt = await ingestFiles([file('web.vtt', VTT)]);
    expect(vtt.subtitle?.format).toBe('vtt');
    expect(vtt.subtitle?.ass).toContain('웹 자막');
  });

  it('pairs a sidecar with the subtitle of the same name', async () => {
    const result = await ingestFiles([
      file('talk.shapes.json', SIDECAR),
      file('talk.ass', ASS),
      file('clip.webm', '', 'video/webm'),
    ]);
    expect(result.video?.name).toBe('clip.webm');
    expect(result.subtitle?.shapes.map(track => track.id)).toEqual([
      'shape_1_rectangle',
    ]);
    expect(result.skipped).toEqual([]);
  });

  it('pairs a lone sidecar with the only subtitle even when the names differ', async () => {
    const result = await ingestFiles([
      file('a.ass', ASS),
      file('b.shapes.json', SIDECAR),
    ]);
    expect(result.subtitle?.shapes).toHaveLength(1);
  });

  it('skips a sidecar with no subtitle to belong to', async () => {
    const result = await ingestFiles([file('talk.shapes.json', SIDECAR)]);
    expect(result.subtitle).toBeNull();
    expect(result.skipped).toEqual([{file: 'talk.shapes.json', reason: 'unpaired'}]);
  });

  it('skips a broken sidecar but keeps the subtitle', async () => {
    const result = await ingestFiles([
      file('talk.ass', ASS),
      file('talk.shapes.json', '{not json'),
    ]);
    expect(result.subtitle?.shapes).toEqual([]);
    expect(result.skipped).toEqual([
      {file: 'talk.shapes.json', reason: 'invalidSidecar'},
    ]);
  });

  it('rejects subtitles it cannot read', async () => {
    const result = await ingestFiles([
      file('empty.srt', 'no cues here'),
      file('fake.ass', 'just text'),
    ]);
    expect(result.subtitle).toBeNull();
    expect(result.skipped).toEqual([
      {file: 'empty.srt', reason: 'unreadable'},
      {file: 'fake.ass', reason: 'unreadable'},
    ]);
  });

  it('opens one video and one subtitle and reports the rest', async () => {
    const result = await ingestFiles([
      file('a.mp4', '', 'video/mp4'),
      file('b.mp4', '', 'video/mp4'),
      file('a.srt', SRT),
      file('b.srt', SRT),
      file('notes.txt', 'hello', 'text/plain'),
    ]);
    expect(result.video?.name).toBe('a.mp4');
    expect(result.subtitle?.name).toBe('a');
    expect(result.skipped).toEqual([
      {file: 'notes.txt', reason: 'unknown'},
      {file: 'b.mp4', reason: 'extra'},
      {file: 'b.srt', reason: 'extra'},
    ]);
  });
});
