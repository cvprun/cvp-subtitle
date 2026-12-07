import {
  convertToAss,
  detectSubtitleFormat,
  fromSidecar,
  type ShapeTrack,
  type SubtitleFormat,
} from '@cvprun/subtitle/core';

import {baseName} from '~/store/session';

/** 브라우저가 흔히 재생하는 동영상 확장자. 형식(`type`)이 비어 있는 파일을 고를 때 쓴다. */
const VIDEO_EXTENSIONS = ['mp4', 'm4v', 'webm', 'mov', 'ogv', 'mkv'];
const SUBTITLE_EXTENSIONS = ['ass', 'ssa', 'srt', 'vtt'];

/** 받지 않은 까닭. 문구 키는 `intake.reason.<reason>` 이다. */
export type SkipReason =
  | 'unknown' // 동영상 · 자막 · 사이드카가 아니다
  | 'unreadable' // 자막의 형식을 알 수 없거나 큐가 없다
  | 'invalidSidecar' // 사이드카가 JSON 이 아니거나 도형 트랙이 없다
  | 'unpaired' // 짝이 되는 자막이 없는 사이드카
  | 'extra'; // 한 번에 하나만 연다(동영상 · 자막의 두 번째부터)

export interface IngestedSubtitle {
  /** 내보낼 이름(확장자 없음). */
  name: string;
  /** 원래 형식. ASS 가 아니면 변환했다. */
  format: SubtitleFormat;
  ass: string;
  shapes: ShapeTrack[];
}

export interface IngestResult {
  video: File | null;
  subtitle: IngestedSubtitle | null;
  skipped: {file: string; reason: SkipReason}[];
}

type Kind = 'video' | 'subtitle' | 'sidecar' | 'unknown';

function extension(name: string): string {
  return /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
}

export function classifyFile(file: File): Kind {
  if (/\.shapes\.json$/i.test(file.name)) return 'sidecar';
  const ext = extension(file.name);
  if (SUBTITLE_EXTENSIONS.includes(ext)) return 'subtitle';
  if (file.type.startsWith('video/') || VIDEO_EXTENSIONS.includes(ext)) return 'video';
  return 'unknown';
}

/** 자막 파일을 ASS 로 읽는다. 읽지 못하면 null. */
export async function readSubtitle(file: File): Promise<IngestedSubtitle | null> {
  const text = await file.text();
  const format = detectSubtitleFormat(text, file.name);
  if (!format) return null;
  // ASS 는 그대로 쓴다. 확장자만 ASS 이고 사건 절이 없는 글자는 받지 않는다.
  if (format === 'ass' && !/^\s*\[events\]/im.test(text)) return null;
  try {
    const name = baseName(file.name);
    return {name, format, ass: convertToAss(text, format, {title: name}), shapes: []};
  } catch {
    return null;
  }
}

/** 사이드카를 읽는다. 도형 트랙이 하나도 없으면 null. */
export async function readSidecar(file: File): Promise<ShapeTrack[] | null> {
  try {
    const tracks = fromSidecar(JSON.parse(await file.text()));
    return tracks.length > 0 ? tracks : null;
  } catch {
    return null;
  }
}

/**
 * 놓인 파일을 동영상 하나 · 자막 하나(사이드카와 짝)로 가른다(docs/guides/demo-app.md "파일 받기"). 사이드카는
 * 이름(`<이름>.shapes.json` ↔ `<이름>.ass`)으로 짝을 짓고, 자막이 하나뿐이면 이름이 달라도 그 자막의 것으로 본다.
 */
export async function ingestFiles(files: readonly File[]): Promise<IngestResult> {
  const skipped: IngestResult['skipped'] = [];
  const byKind: Record<Kind, File[]> = {
    video: [],
    subtitle: [],
    sidecar: [],
    unknown: [],
  };
  for (const file of files) byKind[classifyFile(file)].push(file);

  for (const file of byKind.unknown) skipped.push({file: file.name, reason: 'unknown'});

  const [video = null, ...extraVideos] = byKind.video;
  for (const file of extraVideos) skipped.push({file: file.name, reason: 'extra'});

  let subtitle: IngestedSubtitle | null = null;
  let subtitleFile: File | null = null;
  for (const file of byKind.subtitle) {
    if (subtitle) {
      skipped.push({file: file.name, reason: 'extra'});
      continue;
    }
    const read = await readSubtitle(file);
    if (read) {
      subtitle = read;
      subtitleFile = file;
    } else {
      skipped.push({file: file.name, reason: 'unreadable'});
    }
  }

  let paired = false;
  for (const file of byKind.sidecar) {
    const matches =
      subtitle !== null &&
      !paired &&
      (baseName(file.name) === subtitle.name || byKind.sidecar.length === 1);
    if (!subtitle || !subtitleFile || !matches) {
      skipped.push({file: file.name, reason: 'unpaired'});
      continue;
    }
    const tracks = await readSidecar(file);
    if (!tracks) {
      skipped.push({file: file.name, reason: 'invalidSidecar'});
      continue;
    }
    subtitle = {...subtitle, shapes: tracks};
    paired = true;
  }

  return {video, subtitle, skipped};
}
