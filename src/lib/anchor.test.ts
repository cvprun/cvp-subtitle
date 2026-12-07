import {describe, expect, it} from 'vitest';

import {cueAnchor, cuesAt} from '@/lib/anchor';
import {parseAssDocument} from '@/lib/document';

const DOC = parseAssDocument(`[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,30,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0000,0000,0000,,아래 가운데
Dialogue: 0,0:00:02.00,0:00:04.00,Default,,0000,0000,0060,,{\\an7}왼쪽 위
Dialogue: 0,0:00:02.00,0:00:04.00,Default,,0000,0000,0000,,{\\pos(100,200)}찍은 자리
Dialogue: 0,0:00:02.00,0:00:04.00,Default,,0000,0000,0000,,{\\move(10,20,30,40)}움직임
Comment: 0,0:00:02.00,0:00:04.00,Default,,0000,0000,0000,,메모
`);
const RES = {width: 1280, height: 720};
const [bottom, topLeft, placed, moving] = DOC.cues;
const style = DOC.styles[0];

describe('cueAnchor', () => {
  it('places a line by the style alignment and margins', () => {
    expect(cueAnchor(bottom, style, RES)).toEqual({
      x: 640,
      y: 680,
      alignment: 2,
      positioned: false,
      moving: false,
    });
  });

  it('uses the line alignment and its own vertical margin', () => {
    expect(cueAnchor(topLeft, style, RES)).toMatchObject({x: 20, y: 60, alignment: 7});
  });

  it('takes \\pos as it is', () => {
    expect(cueAnchor(placed, style, RES)).toMatchObject({
      x: 100,
      y: 200,
      positioned: true,
    });
  });

  it('starts a moving line at its first point and marks it', () => {
    expect(cueAnchor(moving, style, RES)).toMatchObject({x: 10, y: 20, moving: true});
  });

  it('falls back to bottom centre without a style', () => {
    expect(cueAnchor({...bottom, marginV: 0}, undefined, RES)).toMatchObject({
      x: 640,
      y: 720,
      alignment: 2,
    });
  });
});

describe('cuesAt', () => {
  it('keeps the lines on screen, without comments or the end time', () => {
    expect(cuesAt(DOC.cues, 2.5).map(cue => cue.text)).toEqual([
      '아래 가운데',
      '{\\an7}왼쪽 위',
      '{\\pos(100,200)}찍은 자리',
      '{\\move(10,20,30,40)}움직임',
    ]);
    expect(cuesAt(DOC.cues, 3)).toHaveLength(3);
  });
});
