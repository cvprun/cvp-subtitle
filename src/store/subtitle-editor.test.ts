import {beforeEach, describe, expect, it} from 'vitest';

import {isBakedCue} from '@/lib/bake';
import {createShapeTrack} from '@/lib/shapes';

import {
  currentAssText,
  currentShapesText,
  isDirty,
  useSubtitleEditor,
} from '@/store/subtitle-editor';

const SOURCE = `[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1
Style: Title,Arial,72,&H00FFFF00,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,3,2,8,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0000,0000,0000,,첫 줄
Dialogue: 0,0:00:05.00,0:00:07.00,Title,,0000,0000,0000,,둘째 줄
`;

const store = () => useSubtitleEditor.getState();

beforeEach(() => {
  useSubtitleEditor.getState().reset();
  useSubtitleEditor.getState().load(SOURCE);
});

describe('load', () => {
  it('parses the document and starts clean', () => {
    expect(store().doc?.cues).toHaveLength(2);
    expect(isDirty(store())).toBe(false);
  });

  it('drops the undo history so the previous track cannot be restored', () => {
    store().updateCue(store().doc!.cues[0].id, {text: 'edited'});
    expect(useSubtitleEditor.temporal.getState().pastStates.length).toBeGreaterThan(0);

    store().load(SOURCE);
    expect(useSubtitleEditor.temporal.getState().pastStates).toHaveLength(0);
  });
});

describe('cue editing', () => {
  it('marks the document dirty once a cue changes', () => {
    store().updateCue(store().doc!.cues[0].id, {text: '고친 줄'});
    expect(isDirty(store())).toBe(true);
    expect(currentAssText(store())).toContain('고친 줄');
  });

  it('keeps cues in time order after a timing change', () => {
    const first = store().doc!.cues[0].id;
    store().updateCue(first, {start: 9, end: 10});
    expect(store().doc!.cues.map(c => c.start)).toEqual([5, 9]);
  });

  it('adds a cue and selects it', () => {
    const id = store().addCue({start: 2, end: 4, text: '새 줄'});
    expect(store().selectedCueIds).toEqual([id]);
    expect(store().activeCueId).toBe(id);
    expect(store().doc!.cues.map(c => c.start)).toEqual([1, 2, 5]);
  });

  it('duplicates a cue after the original', () => {
    const source = store().doc!.cues[1];
    const id = store().duplicateCue(source.id);
    const copy = store().doc!.cues.find(c => c.id === id)!;
    expect(copy.text).toBe(source.text);
    expect(copy.style).toBe(source.style);
    expect(copy.start).toBe(source.end);
    expect(copy.end).toBe(source.end + (source.end - source.start));
  });

  it('clears the selection when the selected cue is removed', () => {
    const id = store().doc!.cues[0].id;
    store().selectCue(id);
    store().removeCue(id);
    expect(store().selectedCueIds).toEqual([]);
    expect(store().activeCueId).toBeNull();
    expect(store().doc!.cues).toHaveLength(1);
  });
});

describe('cue selection', () => {
  const ids = () => store().doc!.cues.map(cue => cue.id);

  it('replaces the selection on a plain click', () => {
    store().selectCue(ids()[0]);
    store().selectCue(ids()[1]);
    expect(store().selectedCueIds).toEqual([ids()[1]]);
    expect(store().activeCueId).toBe(ids()[1]);
  });

  it('adds and removes with a toggle click', () => {
    const [first, second] = ids();
    store().selectCue(first);
    store().toggleCueSelection(second);
    expect(store().selectedCueIds).toEqual([first, second]);

    store().toggleCueSelection(second);
    expect(store().selectedCueIds).toEqual([first]);
    // 활성 줄이 빠졌으니 남은 선택의 마지막으로 넘어간다.
    expect(store().activeCueId).toBe(first);
  });

  it('takes the whole range from the anchor on a shift click', () => {
    store().addCue({start: 9, end: 10, text: '셋째 줄'});
    const all = ids();
    store().selectCue(all[0]);
    store().extendCueSelection(all[2]);
    expect(store().selectedCueIds).toEqual(all);
    // 앵커는 그대로라 범위를 다시 잡으면 같은 기준에서 줄어든다.
    store().extendCueSelection(all[1]);
    expect(store().selectedCueIds).toEqual([all[0], all[1]]);
  });

  it('falls back to a single row when the anchor is gone', () => {
    const [first, second] = ids();
    store().selectCue(first);
    store().removeCue(first);
    store().extendCueSelection(second);
    expect(store().selectedCueIds).toEqual([second]);
  });

  it('never selects baked drawing lines', () => {
    const track = createShapeTrack(
      'rectangle',
      [
        {x: 0, y: 0},
        {x: 100, y: 100},
      ],
      0
    );
    store().addShapeTrack(track);
    expect(store().doc!.cues.some(isBakedCue)).toBe(true);

    const authored = store().doc!.cues.filter(cue => !isBakedCue(cue));
    store().selectCue(authored[0].id);
    store().extendCueSelection(authored[authored.length - 1].id);
    expect(store().selectedCueIds).toEqual(authored.map(cue => cue.id));
  });
});

describe('bulk cue edits', () => {
  it('removes several cues in one history step', () => {
    const before = useSubtitleEditor.temporal.getState().pastStates.length;
    store().removeCues(store().doc!.cues.map(cue => cue.id));

    expect(store().doc!.cues).toHaveLength(0);
    expect(useSubtitleEditor.temporal.getState().pastStates.length).toBe(before + 1);
  });

  it('turns cues into comments and back', () => {
    const all = store().doc!.cues.map(cue => cue.id);
    store().setCueKind(all, 'comment');
    expect(store().doc!.cues.every(cue => cue.kind === 'comment')).toBe(true);
    // 주석은 Comment: 줄로 직렬화된다 — 렌더러가 그리지 않는다.
    expect(currentAssText(store())).toContain('Comment: ');

    store().setCueKind(all, 'dialogue');
    expect(store().doc!.cues.every(cue => cue.kind === 'dialogue')).toBe(true);
  });

  it('inserts a cue before the target, ending where it starts', () => {
    const target = store().doc!.cues[1];
    const id = store().insertCueRelative(target.id, 'before')!;
    const inserted = store().doc!.cues.find(cue => cue.id === id)!;

    expect(inserted.end).toBe(target.start);
    expect(inserted.style).toBe(target.style);
    expect(store().activeCueId).toBe(id);
  });

  it('inserts a cue after the target, starting where it ends', () => {
    const target = store().doc!.cues[0];
    const id = store().insertCueRelative(target.id, 'after')!;
    const inserted = store().doc!.cues.find(cue => cue.id === id)!;
    expect(inserted.start).toBe(target.end);
  });

  it('keeps a minimum length when there is no room before the first cue', () => {
    const first = store().doc!.cues[0];
    store().updateCue(first.id, {start: 0, end: 1});
    const id = store().insertCueRelative(first.id, 'before')!;
    const inserted = store().doc!.cues.find(cue => cue.id === id)!;
    expect(inserted.start).toBe(0);
    expect(inserted.end).toBeGreaterThan(0);
  });
});

describe('shiftCues', () => {
  const ids = () => store().doc!.cues.map(cue => cue.id);

  it('moves both ends of every targeted cue', () => {
    store().shiftCues(ids(), 2);
    expect(store().doc!.cues.map(cue => [cue.start, cue.end])).toEqual([
      [3, 5],
      [7, 9],
    ]);
  });

  it('leaves untargeted cues where they are', () => {
    store().shiftCues([ids()[1]], -1);
    expect(store().doc!.cues.map(cue => cue.start)).toEqual([1, 4]);
  });

  it('changes the length when only one end moves', () => {
    store().shiftCues([ids()[0]], 1, 'end');
    const cue = store().doc!.cues[0];
    expect(cue.start).toBe(1);
    expect(cue.end).toBe(4);
  });

  it('never pushes a cue before zero', () => {
    store().shiftCues(ids(), -100);
    expect(store().doc!.cues.every(cue => cue.start >= 0)).toBe(true);
  });

  it('keeps a cue that hits zero from collapsing to nothing', () => {
    store().shiftCues(ids(), -100);
    expect(store().doc!.cues.every(cue => cue.end > cue.start)).toBe(true);
  });

  it('records the whole shift as one history step', () => {
    const before = useSubtitleEditor.temporal.getState().pastStates.length;
    store().shiftCues(ids(), 5);
    expect(useSubtitleEditor.temporal.getState().pastStates.length).toBe(before + 1);

    useSubtitleEditor.temporal.getState().undo();
    expect(store().doc!.cues.map(cue => cue.start)).toEqual([1, 5]);
  });

  it('does nothing at all for a zero shift', () => {
    const before = store().doc;
    store().shiftCues(ids(), 0);
    expect(store().doc).toBe(before);
  });
});

describe('bulkPatchCues', () => {
  const ids = () => store().doc!.cues.map(cue => cue.id);

  it('repoints every targeted cue at one style', () => {
    store().bulkPatchCues(ids(), {style: 'Title'});
    expect(store().doc!.cues.every(cue => cue.style === 'Title')).toBe(true);
  });

  it('changes only the fields it was given', () => {
    const before = store().doc!.cues[0].style;
    store().bulkPatchCues([ids()[0]], {layer: 3});
    expect(store().doc!.cues[0].layer).toBe(3);
    expect(store().doc!.cues[0].style).toBe(before);
  });

  it('can blank a field, which undefined cannot', () => {
    store().bulkPatchCues(ids(), {name: '나레이터'});
    store().bulkPatchCues(ids(), {name: ''});
    expect(store().doc!.cues.every(cue => cue.name === '')).toBe(true);
  });

  it('records the whole patch as one history step', () => {
    const before = useSubtitleEditor.temporal.getState().pastStates.length;
    store().bulkPatchCues(ids(), {layer: 2});
    expect(useSubtitleEditor.temporal.getState().pastStates.length).toBe(before + 1);
  });

  it('does nothing when every field is left out', () => {
    const before = store().doc;
    store().bulkPatchCues(ids(), {});
    expect(store().doc).toBe(before);
  });
});

describe('styles', () => {
  it('renames a style and repoints the cues that used it', () => {
    const title = store().doc!.styles.find(s => s.Name === 'Title')!;
    store().upsertStyle({...title, Name: 'Heading'}, 'Title');

    expect(store().doc!.styles.map(s => s.Name)).toEqual(['Default', 'Heading']);
    expect(store().doc!.cues[1].style).toBe('Heading');
  });

  it('adds a new style without touching the cues', () => {
    const base = store().doc!.styles[0];
    store().upsertStyle({...base, Name: 'Caption'});
    expect(store().doc!.styles.map(s => s.Name)).toEqual([
      'Default',
      'Title',
      'Caption',
    ]);
    expect(store().doc!.cues[1].style).toBe('Title');
  });

  it('moves cues to the surviving style when one is deleted', () => {
    store().removeStyle('Title');
    expect(store().doc!.styles.map(s => s.Name)).toEqual(['Default']);
    expect(store().doc!.cues.every(c => c.style === 'Default')).toBe(true);
  });

  it('refuses to delete the last style', () => {
    store().removeStyle('Title');
    store().removeStyle('Default');
    expect(store().doc!.styles).toHaveLength(1);
  });
});

describe('history', () => {
  it('undoes and redoes a cue edit', () => {
    const id = store().doc!.cues[0].id;
    store().updateCue(id, {text: '고친 줄'});

    useSubtitleEditor.temporal.getState().undo();
    expect(store().doc!.cues.find(c => c.id === id)!.text).toBe('첫 줄');

    useSubtitleEditor.temporal.getState().redo();
    expect(store().doc!.cues.find(c => c.id === id)!.text).toBe('고친 줄');
  });

  it('does not record selection changes', () => {
    const before = useSubtitleEditor.temporal.getState().pastStates.length;
    store().selectCue(store().doc!.cues[0].id);
    expect(useSubtitleEditor.temporal.getState().pastStates).toHaveLength(before);
  });
});

describe('shape tracks', () => {
  const box = () => ({
    ...createShapeTrack('rectangle', [], 0),
    stepMs: 1000,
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
          {x: 100, y: 0},
          {x: 200, y: 100},
        ],
      },
    ],
  });

  it('picks either a shape or cues, never both', () => {
    const cueId = store().doc!.cues[0].id;
    store().selectCue(cueId);
    store().addShapeTrack(box());
    // 새 도형을 그리면 그 도형이 골라지고 자막 선택은 풀린다.
    expect(store().selectedShapeId).not.toBeNull();
    expect(store().selectedCueIds).toEqual([]);

    store().selectCue(cueId);
    expect(store().selectedShapeId).toBeNull();

    const shapeId = store().shapeTracks[0].id;
    store().selectShape(shapeId);
    expect(store().selectedCueIds).toEqual([]);
    expect(store().activeCueId).toBeNull();

    // 빈 선택으로 자막 쪽을 비우는 것은 도형 선택을 건드리지 않는다.
    store().setCueSelection([], null);
    expect(store().selectedShapeId).toBe(shapeId);
  });

  it('bakes a new track into the document', () => {
    store().addShapeTrack(box());
    const baked = store().doc!.cues.filter(isBakedCue);
    expect(baked.length).toBeGreaterThan(0);
    // 사람이 쓴 자막은 그대로 남는다.
    expect(store().doc!.cues.filter(c => !isBakedCue(c))).toHaveLength(2);
  });

  it('re-bakes when a track property changes', () => {
    store().addShapeTrack(box());
    const id = store().shapeTracks[0].id;
    const before = store().doc!.cues.filter(isBakedCue).length;

    store().updateShapeTrack(id, {stepMs: 250});
    expect(store().doc!.cues.filter(isBakedCue).length).toBeGreaterThan(before);
  });

  it('drops the baked cues when the track goes away', () => {
    store().addShapeTrack(box());
    store().removeShapeTrack(store().shapeTracks[0].id);
    expect(store().doc!.cues.filter(isBakedCue)).toHaveLength(0);
    expect(store().shapeTracks).toHaveLength(0);
  });

  it('adds and removes keyframes at a given time', () => {
    store().addShapeTrack(box());
    const id = store().shapeTracks[0].id;

    store().putShapeKeyframe(id, 1, [
      {x: 50, y: 50},
      {x: 150, y: 150},
    ]);
    expect(store().shapeTracks[0].keyframes.map(f => f.time)).toEqual([0, 1, 2]);

    store().removeShapeKeyframe(id, 1);
    expect(store().shapeTracks[0].keyframes.map(f => f.time)).toEqual([0, 2]);
  });

  it('moves a keyframe and shifts a whole track, one undo step each', () => {
    store().addShapeTrack(box());
    const id = store().shapeTracks[0].id;
    const times = () => store().shapeTracks[0].keyframes.map(f => f.time);

    store().moveShapeKeyframe(id, 2, 1.5);
    expect(times()).toEqual([0, 1.5]);
    store().shiftShapeTrack(id, 0.5);
    expect(times()).toEqual([0.5, 2]);
    // 구운 자막도 따라 옮겨진다.
    expect(store().doc!.cues.filter(isBakedCue)[0].start).toBeCloseTo(0.5);

    useSubtitleEditor.temporal.getState().undo();
    expect(times()).toEqual([0, 1.5]);
    useSubtitleEditor.temporal.getState().undo();
    expect(times()).toEqual([0, 2]);
  });

  it('counts a shape edit as dirty and undoes it', () => {
    expect(isDirty(store())).toBe(false);
    store().addShapeTrack(box());
    expect(isDirty(store())).toBe(true);

    useSubtitleEditor.temporal.getState().undo();
    expect(store().shapeTracks).toHaveLength(0);
    expect(store().doc!.cues.filter(isBakedCue)).toHaveLength(0);
  });

  it('keeps shapes baked when the source tab replaces the document', () => {
    store().addShapeTrack(box());
    const baked = store().doc!.cues.filter(isBakedCue).length;

    // 원본 탭이 넘겨주는 문서에는 베이킹 줄이 이미 들어 있다. 다시 구워도 중복되면 안 된다.
    store().replaceDocument(store().doc!);
    expect(store().doc!.cues.filter(isBakedCue)).toHaveLength(baked);
  });
});

describe('save tracking', () => {
  it('goes clean again once the saved text is recorded', () => {
    store().updateCue(store().doc!.cues[0].id, {text: '고친 줄'});
    expect(isDirty(store())).toBe(true);

    store().markSaved(currentAssText(store()), currentShapesText(store()));
    expect(isDirty(store())).toBe(false);
  });
});
