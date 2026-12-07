import {useCallback, useState} from 'react';

import fontUrl from '@/assets/fonts/cvp-subtitle-kr.woff2?url';
import SubtitleOverlay from '@/components/SubtitleOverlay';

import type {Meta, StoryObj} from '@storybook/react-vite';

const SAMPLE_ASS = `[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,42,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,9:00:00.00,Default,,0,0,0,,ASS 자막 렌더링 미리보기
`;

/**
 * 오버레이는 실제 `<video>` 엘리먼트를 필요로 하고, jassub 는 영상 프레임(requestVideoFrameCallback)에 맞춰
 * 그린다. 스토리북에는 재생할 미디어가 없으므로 색이 바뀌는 캔버스를 스트림(`captureStream`)으로 재생한다
 * (`<video autoPlay muted>`). 돌려주는 함수가 그리기를 멈춘다.
 */
function playTestPattern(video: HTMLVideoElement): () => void {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');
  let frame = 0;
  let raf = 0;
  const draw = () => {
    if (ctx) {
      ctx.fillStyle = `hsl(${(frame * 2) % 360} 40% 35%)`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    frame += 1;
    raf = requestAnimationFrame(draw);
  };
  draw();
  video.srcObject = canvas.captureStream(25);
  return () => {
    cancelAnimationFrame(raf);
    video.srcObject = null;
  };
}

function OverlayHarness({
  assText,
  fallbackFontUrl,
}: {
  assText: string;
  fallbackFontUrl?: string;
}) {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const attach = useCallback((element: HTMLVideoElement | null) => {
    if (!element) return;
    setVideo(element);
    const stop = playTestPattern(element);
    return () => {
      stop();
      setVideo(null);
    };
  }, []);

  return (
    <div className="relative aspect-video w-[640px] overflow-hidden rounded-md bg-slate-800">
      <video ref={attach} className="h-full w-full" autoPlay playsInline muted />
      <SubtitleOverlay
        video={video}
        assText={assText}
        fallbackFontUrl={fallbackFontUrl}
        onError={e => setError(String(e))}
      />
      {error && (
        <p className="absolute inset-x-0 bottom-0 bg-black/70 p-2 text-xs text-amber-300">
          {error}
        </p>
      )}
    </div>
  );
}

const meta = {
  title: 'components/SubtitleOverlay',
  component: OverlayHarness,
  tags: ['autodocs'],
  args: {assText: SAMPLE_ASS, fallbackFontUrl: fontUrl},
} satisfies Meta<typeof OverlayHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithOverrideTags: Story = {
  args: {
    assText: SAMPLE_ASS.replace(
      'ASS 자막 렌더링 미리보기',
      '{\\b1}굵게{\\b0} {\\i1}기울임{\\i0} {\\c&H00A5FF&}색상{\\c}'
    ),
  },
};

/** 폴백 글꼴 주소가 없으면 jassub 의 기본 글꼴로 그린다(한글이 빈 네모로 보인다). */
export const WithoutFallbackFont: Story = {
  args: {fallbackFontUrl: undefined},
};

/** 트랙 텍스트가 비면 렌더러를 아예 실행하지 않는다. */
export const NoTrack: Story = {
  args: {assText: ''},
};
