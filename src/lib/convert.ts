/**
 * SRT/WebVTT → ASS 변환기.
 *
 * 저장·렌더링은 ASS로 통일하므로, 업로드된 SRT/VTT는 여기서 ASS로 바꾼 뒤 일반
 * 자막 트랙과 동일하게 다룬다. 두 포맷 모두 "타이밍 + 텍스트 + 소수의 인라인
 * 태그"라 의존성 없이 직접 처리한다.
 *
 * 스타일 정보는 원본에 거의 없으므로 Default 스타일 1개만 만들고, 폰트는 'Arial'
 * 로 둔다 — libass 는 없는 폰트를 defaultFont 로 대체하므로, 플레이어가 등록한
 * 폴백 폰트가 그대로 적용된다.
 */

export type SubtitleFormat = 'ass' | 'srt' | 'vtt';

export interface SubtitleCue {
  startMs: number;
  endMs: number;
  /** ASS 이벤트 텍스트(줄바꿈은 `\N`, 인라인 태그는 오버라이드로 변환 완료). */
  text: string;
}

const DEFAULT_PLAY_RES_X = 1920;
const DEFAULT_PLAY_RES_Y = 1080;

/** BOM 제거 + 개행 정규화. 파서 진입 전 공통 전처리. */
function normalize(text: string): string {
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

/**
 * 내용으로 포맷을 판별하고, 판별이 안 되면 파일명 확장자로 넘어간다.
 * 어느 쪽으로도 정할 수 없으면 null.
 */
export function detectSubtitleFormat(
  text: string,
  filename?: string
): SubtitleFormat | null {
  const head = normalize(text).trimStart();

  if (/^WEBVTT(\s|$)/.test(head)) {
    return 'vtt';
  }
  if (/^\s*\[(script info|v4\+? styles|events)\]/im.test(head)) {
    return 'ass';
  }
  // SRT 는 콤마, VTT 는 점을 밀리초 구분자로 쓴다.
  if (/\d{1,2}:\d{2}:\d{2},\d{1,3}\s*-->/.test(head)) {
    return 'srt';
  }
  if (/\d{1,2}:\d{2}(:\d{2})?\.\d{1,3}\s*-->/.test(head)) {
    return 'vtt';
  }

  const ext = filename?.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  if (ext === 'ass' || ext === 'ssa') {
    return 'ass';
  }
  if (ext === 'srt') {
    return 'srt';
  }
  if (ext === 'vtt') {
    return 'vtt';
  }
  return null;
}

/** `HH:MM:SS,mmm` / `MM:SS.mmm` 등 두 포맷의 타임스탬프를 ms 로 읽는다. */
function parseTimestamp(raw: string): number | null {
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})$/.exec(raw.trim());
  if (!m) {
    return null;
  }
  const [, h, mm, ss, frac] = m;
  const millis = Number(frac.padEnd(3, '0'));
  return Number(h ?? 0) * 3600000 + Number(mm) * 60000 + Number(ss) * 1000 + millis;
}

/** ASS 이벤트 시간 형식 `H:MM:SS.CC`(센티초). 음수는 0으로 죈다. */
export function formatAssTime(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const cs = Math.floor(clamped / 10) % 100;
  const seconds = Math.floor(clamped / 1000) % 60;
  const minutes = Math.floor(clamped / 60000) % 60;
  const hours = Math.floor(clamped / 3600000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${hours}:${pad(minutes)}:${pad(seconds)}.${pad(cs)}`;
}

/**
 * `H:MM:SS.CC` 입력을 초로. 형식이 어긋나면 null — 호출자가 원래 값을 되돌린다.
 *
 * 부분 입력 중에 값이 튀지 않도록 확정(blur/Enter) 시점에만 부른다.
 */
export function parseAssTimeInput(value: string): number | null {
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/.exec(value.trim());
  if (!m) return null;
  const [, hours, minutes, seconds, fraction] = m;
  const frac = fraction ? Number(fraction.padEnd(3, '0')) / 1000 : 0;
  return Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(seconds) + frac;
}

/**
 * 인라인 태그를 ASS 오버라이드로 바꾸고 나머지 태그는 버린다. 리터럴 중괄호는
 * `\{`/`\}` 로 escape 한다 — libass 가 중괄호를 오버라이드 블록으로 삼아 뒤 텍스트를
 * 통째로 삼키는 것을 막는다.
 */
function inlineTagsToAss(raw: string): string {
  return (
    raw
      .replace(/[{}]/g, ch => `\\${ch}`)
      .replace(/<\s*(b|i|u)\s*>/gi, (_, tag: string) => `{\\${tag.toLowerCase()}1}`)
      .replace(
        /<\s*\/\s*(b|i|u)\s*>/gi,
        (_, tag: string) => `{\\${tag.toLowerCase()}0}`
      )
      // <font color="#RRGGBB"> → ASS 는 &HBBGGRR& (BGR 순서)
      .replace(
        /<\s*font[^>]*color\s*=\s*["']?#?([0-9a-f]{6})["']?[^>]*>/gi,
        (_, hex: string) => {
          const bgr = (
            hex.slice(4, 6) +
            hex.slice(2, 4) +
            hex.slice(0, 2)
          ).toUpperCase();
          return `{\\c&H${bgr}&}`;
        }
      )
      .replace(/<\s*\/\s*font\s*>/gi, '{\\c}')
      // 남은 태그(<v Speaker>, <c.loud>, <ruby> 등)는 표시 대상이 아니다.
      .replace(/<[^>]*>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
  );
}

function bodyToAssText(lines: string[]): string {
  return lines
    .map(line => inlineTagsToAss(line))
    .join('\\N')
    .trim();
}

/** SRT 블록(번호·타이밍·본문)을 큐로 읽는다. 번호 줄은 있으면 버린다. */
export function parseSrtCues(text: string): SubtitleCue[] {
  const cues: SubtitleCue[] = [];

  for (const block of normalize(text).split(/\n{2,}/)) {
    const lines = block.split('\n').filter(line => line.trim().length > 0);
    if (lines.length === 0) {
      continue;
    }
    // 첫 줄이 순번이면 건너뛴다(없는 파일도 흔하다).
    const timingIndex = /-->/.test(lines[0]) ? 0 : 1;
    const timing = lines[timingIndex];
    if (!timing || !timing.includes('-->')) {
      continue;
    }
    const [rawStart, rawEnd] = timing.split('-->');
    const startMs = parseTimestamp(rawStart ?? '');
    const endMs = parseTimestamp((rawEnd ?? '').trim().split(/\s+/)[0] ?? '');
    if (startMs === null || endMs === null) {
      continue;
    }
    const body = bodyToAssText(lines.slice(timingIndex + 1));
    if (body.length === 0) {
      continue;
    }
    cues.push({startMs, endMs, text: body});
  }

  return cues;
}

/**
 * WebVTT 큐를 읽는다. NOTE/STYLE/REGION 블록과 큐 설정(align/position 등)은
 * ASS 로 옮길 대응물이 없어 버린다.
 */
export function parseVttCues(text: string): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  const body = normalize(text).replace(/^WEBVTT[^\n]*\n?/, '');

  for (const block of body.split(/\n{2,}/)) {
    const lines = block.split('\n').filter(line => line.trim().length > 0);
    if (lines.length === 0) {
      continue;
    }
    if (/^(NOTE|STYLE|REGION)(\s|$)/.test(lines[0])) {
      continue;
    }
    const timingIndex = lines.findIndex(line => line.includes('-->'));
    if (timingIndex === -1) {
      continue;
    }
    const [rawStart, rawRest] = lines[timingIndex].split('-->');
    const startMs = parseTimestamp(rawStart ?? '');
    // 종료 시각 뒤에는 큐 설정이 붙을 수 있다.
    const endMs = parseTimestamp((rawRest ?? '').trim().split(/\s+/)[0] ?? '');
    if (startMs === null || endMs === null) {
      continue;
    }
    const cueText = bodyToAssText(lines.slice(timingIndex + 1));
    if (cueText.length === 0) {
      continue;
    }
    cues.push({startMs, endMs, text: cueText});
  }

  return cues;
}

export interface CuesToAssOptions {
  title?: string;
  playResX?: number;
  playResY?: number;
}

/** 큐 목록을 Default 스타일 하나만 가진 최소 ASS 문서로 직렬화한다. */
export function cuesToAss(cues: SubtitleCue[], opts: CuesToAssOptions = {}): string {
  const {
    title = 'Converted subtitle',
    playResX = DEFAULT_PLAY_RES_X,
    playResY = DEFAULT_PLAY_RES_Y,
  } = opts;

  const header = [
    '[Script Info]',
    `Title: ${title}`,
    'ScriptType: v4.00+',
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    'YCbCr Matrix: TV.709',
    `PlayResX: ${playResX}`,
    `PlayResY: ${playResY}`,
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour,' +
      ' BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle,' +
      ' BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,' +
      '0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const events = cues.map(
    cue =>
      `Dialogue: 0,${formatAssTime(cue.startMs)},${formatAssTime(cue.endMs)},` +
      `Default,,0,0,0,,${cue.text}`
  );

  return `${[...header, ...events].join('\n')}\n`;
}

/**
 * 자막 텍스트를 ASS 로 변환한다. 이미 ASS 면 원본을 그대로 돌려준다(무손실).
 * 인식 가능한 큐가 하나도 없으면 던진다 — 잘못된 파일을 빈 트랙으로 등록하는
 * 것보다 업로드를 거부하는 편이 낫다.
 */
export function convertToAss(
  text: string,
  format: SubtitleFormat,
  opts: CuesToAssOptions = {}
): string {
  if (format === 'ass') {
    return text;
  }

  const cues = format === 'srt' ? parseSrtCues(text) : parseVttCues(text);
  if (cues.length === 0) {
    throw new Error('No subtitle cues found');
  }
  return cuesToAss(cues, opts);
}
