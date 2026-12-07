/**
 * 편집기가 다루는 ASS 문서 모델.
 *
 * 파싱·직렬화는 ass-compiler 가 하지만, 그 `ParsedASS` 는 편집에 그대로 쓰기 불편하다:
 * Dialogue/Comment 가 별도 배열로 갈라지고, 이벤트 텍스트는 태그 조각으로 쪼개져
 * 있으며, 행을 가리킬 안정적인 id 가 없다. 여기서 한 겹 얹어 "id 를 가진 큐의
 * 시간순 배열"로 정규화한다.
 *
 * 주의: ass-compiler 의 `stringify` 는 Dialogue 와 Comment 를 합쳐 (start, end) 로
 * 정렬해 내보낸다. 즉 원본 줄 순서는 보존되지 않으므로, 편집기도 같은 기준(시간순)
 * 으로 큐를 보여 준다.
 */

import {parse, stringify} from 'ass-compiler';

import type {ParsedASS} from 'ass-compiler';

export type AssCueKind = 'dialogue' | 'comment';

/** ass-compiler 의 Effect 필드 형태(문자열 파싱 결과). */
export type AssEffect = ParsedASS['events']['dialogue'][number]['Effect'];

export type AssStyle = ParsedASS['styles']['style'][number];

export interface AssCue {
  /** 클라이언트 전용 id. React key·선택 상태용이며 파일에는 남지 않는다. */
  id: string;
  kind: AssCueKind;
  layer: number;
  /** 초 단위(ass-compiler 와 동일). */
  start: number;
  end: number;
  style: string;
  /** 화자 이름(Name 필드). */
  name: string;
  marginL: number;
  marginR: number;
  marginV: number;
  effect: AssEffect;
  /** 오버라이드 태그를 포함한 원본 텍스트. */
  text: string;
}

export interface AssDocument {
  info: ParsedASS['info'];
  styleFormat: string[];
  styles: AssStyle[];
  eventFormat: string[];
  cues: AssCue[];
}

let cueSeq = 0;

export function nextCueId(): string {
  cueSeq += 1;
  return `cue_${cueSeq}`;
}

/** (start, end) 오름차순 — stringify 가 내보내는 순서와 같게 유지한다. */
export function sortCues(cues: AssCue[]): AssCue[] {
  return [...cues].sort((a, b) => a.start - b.start || a.end - b.end);
}

function toCue(
  event: ParsedASS['events']['dialogue'][number],
  kind: AssCueKind
): AssCue {
  return {
    id: nextCueId(),
    kind,
    layer: event.Layer,
    start: event.Start,
    end: event.End,
    style: event.Style,
    name: event.Name,
    marginL: event.MarginL,
    marginR: event.MarginR,
    marginV: event.MarginV,
    effect: event.Effect,
    // 사용자가 보는 편집 단위는 원본 텍스트 한 줄이다. 태그 조각(parsed)은
    // 직렬화 때 다시 만든다.
    text: event.Text.raw,
  };
}

export function parseAssDocument(text: string): AssDocument {
  const parsed = parse(text);
  return {
    info: parsed.info,
    styleFormat: parsed.styles.format,
    styles: parsed.styles.style,
    eventFormat: parsed.events.format,
    cues: sortCues([
      ...parsed.events.dialogue.map(event => toCue(event, 'dialogue')),
      ...parsed.events.comment.map(event => toCue(event, 'comment')),
    ]),
  };
}

function toEvent(cue: AssCue): ParsedASS['events']['dialogue'][number] {
  return {
    Layer: cue.layer,
    Start: cue.start,
    End: cue.end,
    Style: cue.style,
    Name: cue.name,
    MarginL: cue.marginL,
    MarginR: cue.marginR,
    MarginV: cue.marginV,
    Effect: cue.effect,
    Text: {
      raw: cue.text,
      combined: cue.text,
      // 태그를 다시 쪼개지 않고 한 조각으로 넘긴다. stringify 는 조각의 text 를
      // 그대로 이어 붙이므로 사용자가 친 문자열이 글자 그대로 파일에 남는다
      // (재파싱하면 \c → \1c 처럼 정규화되어 편집 중 텍스트가 흔들린다).
      parsed: [{tags: [], text: cue.text, drawing: []}],
    },
  };
}

export function serializeAssDocument(doc: AssDocument): string {
  const cues = sortCues(doc.cues);
  return stringify({
    info: doc.info,
    styles: {format: doc.styleFormat, style: doc.styles},
    events: {
      format: doc.eventFormat,
      dialogue: cues.filter(cue => cue.kind === 'dialogue').map(toEvent),
      comment: cues.filter(cue => cue.kind === 'comment').map(toEvent),
    },
  });
}

export interface NewCueInput {
  start: number;
  end: number;
  style?: string;
  text?: string;
  kind?: AssCueKind;
}

export function createCue(doc: AssDocument, input: NewCueInput): AssCue {
  return {
    id: nextCueId(),
    kind: input.kind ?? 'dialogue',
    layer: 0,
    start: input.start,
    end: input.end,
    style: input.style ?? doc.styles[0]?.Name ?? 'Default',
    name: '',
    marginL: 0,
    marginR: 0,
    marginV: 0,
    effect: undefined,
    text: input.text ?? '',
  };
}

/** 문서의 좌표계. 없으면 ASS 관례상 384×288 로 본다. */
export function playResolution(doc: AssDocument): {width: number; height: number} {
  const width = Number(doc.info.PlayResX);
  const height = Number(doc.info.PlayResY);
  return {
    width: Number.isFinite(width) && width > 0 ? width : 384,
    height: Number.isFinite(height) && height > 0 ? height : 288,
  };
}

/** 자막이 하나도 없는 최소 문서(빈 트랙을 편집기에서 새로 만들 때). */
export function emptyAssDocument(title = 'Subtitle'): AssDocument {
  return parseAssDocument(
    [
      '[Script Info]',
      `Title: ${title}`,
      'ScriptType: v4.00+',
      'WrapStyle: 0',
      'ScaledBorderAndShadow: yes',
      'PlayResX: 1920',
      'PlayResY: 1080',
      '',
      '[V4+ Styles]',
      'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour,' +
        ' OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX,' +
        ' ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment,' +
        ' MarginL, MarginR, MarginV, Encoding',
      'Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,' +
        '0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1',
      '',
      '[Events]',
      'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
      '',
    ].join('\n')
  );
}

export interface EmptyAssTextOptions {
  /** `[Script Info]` 의 `Title`. 기본은 `Subtitle`. */
  title?: string;
  /** 문서 좌표계의 폭. 기본은 1920. */
  playResX?: number;
  /** 문서 좌표계의 높이. 기본은 1080. */
  playResY?: number;
}

/**
 * 새 자막의 처음 ASS 전문. videos.cvp.run 이 새 자막 트랙을 만들 때 쓰는 내용(`emptyAssDocument` 를
 * 직렬화한 것)과 같고, 좌표계만 바꿀 수 있다. host 가 `SubtitleEditor` 의 `initialAss` 로 넘긴다.
 */
export function createEmptyAssText(options: EmptyAssTextOptions = {}): string {
  const doc = emptyAssDocument(options.title);
  const info = {...doc.info};
  if (options.playResX !== undefined) info.PlayResX = String(options.playResX);
  if (options.playResY !== undefined) info.PlayResY = String(options.playResY);
  return serializeAssDocument({...doc, info});
}
