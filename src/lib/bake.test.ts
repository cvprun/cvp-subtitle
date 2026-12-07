import {describe, expect, it} from 'vitest';

import {
  bakeShapeTrack,
  bakeShapeTracks,
  bakedTrackId,
  fromSidecar,
  isBakedCue,
  rebakeDocument,
  SHAPE_EFFECT_PREFIX,
  stripBakedCues,
  toSidecar,
} from '@/lib/bake';
import {parseAssDocument, serializeAssDocument} from '@/lib/document';
import {createShapeTrack, type ShapeTrack} from '@/lib/shapes';

const DOC = parseAssDocument(`[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0000,0000,0000,,사람이 쓴 자막
`);

function movingBox(overrides: Partial<ShapeTrack> = {}): ShapeTrack {
  return {
    ...createShapeTrack('rectangle', [], 0),
    color: '#ff8800',
    opacity: 1,
    stepMs: 500,
    keyframes: [
      {
        time: 0,
        points: [
          {x: 0, y: 0},
          {x: 100, y: 100},
        ],
      },
      {
        time: 2,
        points: [
          {x: 200, y: 0},
          {x: 300, y: 100},
        ],
      },
    ],
    ...overrides,
  };
}

describe('bakeShapeTrack', () => {
  it('emits one cue per step across the keyframe span', () => {
    const cues = bakeShapeTrack(movingBox(), 'Default');
    // 0s..2s at 500ms → 4 steps.
    expect(cues).toHaveLength(4);
    expect(cues.map(c => c.start)).toEqual([0, 0.5, 1, 1.5]);
    expect(cues[cues.length - 1].end).toBe(2);
  });

  it('wraps the drawing in a positioned \\p1 block', () => {
    const [cue] = bakeShapeTrack(movingBox(), 'Default');
    expect(cue.text).toContain('\\an7\\pos(0,0)');
    expect(cue.text).toContain('\\bord0\\shad0');
    expect(cue.text).toContain('\\p1}');
    expect(cue.text.endsWith('{\\p0}')).toBe(true);
    expect(cue.text).toContain('m 0 0 l 100 0 100 100 0 100');
  });

  it('moves the anchor with the shape', () => {
    const cues = bakeShapeTrack(movingBox(), 'Default');
    expect(cues[1].text).toContain('\\pos(50,0)');
    expect(cues[3].text).toContain('\\pos(150,0)');
  });

  it('writes the colour in ASS BGR order with inverted alpha', () => {
    const [cue] = bakeShapeTrack(movingBox({color: '#ff8800', opacity: 1}), 'Default');
    expect(cue.text).toContain('\\1c&H0088FF&');
    expect(cue.text).toContain('\\1a&H00&');

    const [half] = bakeShapeTrack(movingBox({opacity: 0.5}), 'Default');
    expect(half.text).toContain('\\1a&H80&');
  });

  it('marks each cue with its track so a rebake can find it', () => {
    const track = movingBox();
    const cues = bakeShapeTrack(track, 'Default');
    for (const cue of cues) {
      expect(cue.effect?.name).toBe(`${SHAPE_EFFECT_PREFIX}${track.id}`);
      expect(isBakedCue(cue)).toBe(true);
      expect(bakedTrackId(cue)).toBe(track.id);
    }
  });

  it('collapses a motionless stretch into one cue', () => {
    const still = movingBox({
      keyframes: [
        {
          time: 0,
          points: [
            {x: 0, y: 0},
            {x: 100, y: 100},
          ],
        },
        {
          time: 5,
          points: [
            {x: 0, y: 0},
            {x: 100, y: 100},
          ],
        },
      ],
      stepMs: 100,
    });
    // 50 steps of identical geometry would be 50 lines; it should be one.
    const cues = bakeShapeTrack(still, 'Default');
    expect(cues).toHaveLength(1);
    expect(cues[0]).toMatchObject({start: 0, end: 5});
  });

  it('still emits a line for a single-keyframe track', () => {
    const single = movingBox({
      keyframes: [
        {
          time: 3,
          points: [
            {x: 0, y: 0},
            {x: 10, y: 10},
          ],
        },
      ],
    });
    const cues = bakeShapeTrack(single, 'Default');
    expect(cues).toHaveLength(1);
    expect(cues[0].start).toBe(3);
    expect(cues[0].end).toBeGreaterThan(3);
  });

  it('produces nothing without keyframes', () => {
    expect(bakeShapeTrack(movingBox({keyframes: []}), 'Default')).toEqual([]);
  });

  it('concatenates several tracks', () => {
    const a = movingBox();
    const b = movingBox({stepMs: 1000});
    expect(bakeShapeTracks([a, b], 'Default')).toHaveLength(
      bakeShapeTrack(a, 'Default').length + bakeShapeTrack(b, 'Default').length
    );
  });
});

describe('rebakeDocument', () => {
  it('adds baked cues alongside the authored ones', () => {
    const track = movingBox();
    const rebaked = rebakeDocument(DOC, [track]);

    expect(stripBakedCues(rebaked.cues).map(c => c.text)).toEqual(['사람이 쓴 자막']);
    expect(rebaked.cues.filter(isBakedCue)).toHaveLength(4);
  });

  it('replaces only its own output on a second pass', () => {
    const once = rebakeDocument(DOC, [movingBox()]);
    const twice = rebakeDocument(once, [movingBox({stepMs: 1000})]);

    expect(twice.cues.filter(isBakedCue)).toHaveLength(2);
    expect(stripBakedCues(twice.cues).map(c => c.text)).toEqual(['사람이 쓴 자막']);
  });

  it('leaves a hand-written drawing line alone', () => {
    const withDrawing = parseAssDocument(
      serializeAssDocument(DOC).replace(
        'Dialogue: 0,0:00:01.00',
        'Dialogue: 0,0:00:09.00,0:00:10.00,Default,,0000,0000,0000,,{\\p1}m 0 0 l 5 5{\\p0}\nDialogue: 0,0:00:01.00'
      )
    );
    const rebaked = rebakeDocument(withDrawing, [movingBox()]);
    // 마커가 없는 드로잉 줄은 사용자가 쓴 것이므로 지우지 않는다.
    expect(stripBakedCues(rebaked.cues).some(c => c.text.includes('m 0 0 l 5 5'))).toBe(
      true
    );
  });

  it('clears the baked cues when every track is gone', () => {
    const once = rebakeDocument(DOC, [movingBox()]);
    const cleared = rebakeDocument(once, []);
    expect(cleared.cues.filter(isBakedCue)).toHaveLength(0);
    expect(cleared.cues).toHaveLength(1);
  });

  it('survives serialization with the marker intact', () => {
    const rebaked = rebakeDocument(DOC, [movingBox()]);
    const text = serializeAssDocument(rebaked);
    expect(text).toContain(`${SHAPE_EFFECT_PREFIX}`);

    const reparsed = parseAssDocument(text);
    expect(reparsed.cues.filter(isBakedCue)).toHaveLength(4);
  });
});

describe('sidecar', () => {
  it('wraps tracks in a versioned envelope, or nothing when empty', () => {
    expect(toSidecar([movingBox()])).toMatchObject({version: 1});
    expect(toSidecar([])).toBeNull();
  });

  it('reads tracks back', () => {
    const tracks = [movingBox()];
    expect(fromSidecar(toSidecar(tracks))).toEqual(tracks);
  });

  it('treats junk as "no shapes" rather than throwing', () => {
    expect(fromSidecar(null)).toEqual([]);
    expect(fromSidecar({})).toEqual([]);
    expect(fromSidecar({tracks: 'nope'})).toEqual([]);
    expect(fromSidecar({tracks: [{id: 1}]})).toEqual([]);
  });
});
