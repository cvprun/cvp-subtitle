import {useCallback, useSyncExternalStore} from 'react';

import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';

import {useFrameDuration} from '@/hooks/useFrameDuration';
import {useSubtitleI18n} from '@/i18n/useSubtitleI18n';
import {formatAssTime} from '@/lib/convert';
import {
  setPlaybackRate,
  setVolume,
  stepVideoFrame,
  toggleMuted,
  togglePlayback,
} from '@/components/video-actions';
import {DEFAULT_FRAME_SECONDS, PLAYBACK_RATES, stepFrame} from '@/lib/player';
import {Button} from '@/ui/button';
import {cn} from '@/ui/cn';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu';
import Hint from '@/ui/Hint';

export interface PlayerBarProps {
  /** 다룰 `<video>`. 없으면 재생 · 음량 · 전체 화면이 꺼지고 시각은 `currentTime` 을 보인다. */
  video: HTMLVideoElement | null;
  /** 영상이 없을 때 보일 재생 위치(초). */
  currentTime?: number;
  /** 영상이 없거나 길이를 모를 때의 길이(초). */
  duration?: number;
  /** 전체 화면으로 만들 상자(영상 + 자막 + 도형). 없거나 브라우저가 지원하지 않으면 단추를 숨긴다. */
  fullscreenTarget?: HTMLElement | null;
  /** 주면 "이전 자막" · "다음 자막" 단추를 그린다. */
  onPreviousCue?: () => void;
  onNextCue?: () => void;
  /** 영상이 없을 때 프레임 이동이 부른다. */
  onSeek?: (seconds: number) => void;
  className?: string;
}

const VIDEO_EVENTS = [
  'play',
  'pause',
  'volumechange',
  'ratechange',
  'timeupdate',
  'seeked',
  'durationchange',
  'loadedmetadata',
  'emptied',
] as const;

/** `<video>` 의 값 하나를 구독한다. 값이 원시 값이라 바뀔 때만 다시 그린다. */
function useVideoValue<T extends string | number | boolean>(
  video: HTMLVideoElement | null,
  read: (video: HTMLVideoElement) => T,
  fallback: T
): T {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!video) return () => {};
      for (const name of VIDEO_EVENTS) video.addEventListener(name, onChange);
      return () => {
        for (const name of VIDEO_EVENTS) video.removeEventListener(name, onChange);
      };
    },
    [video]
  );
  return useSyncExternalStore(
    subscribe,
    () => (video ? read(video) : fallback),
    () => fallback
  );
}

function subscribeFullscreen(onChange: () => void) {
  document.addEventListener('fullscreenchange', onChange);
  return () => document.removeEventListener('fullscreenchange', onChange);
}

const ICON = 'h-4 w-4';

/**
 * 자막 작업에 맞춘 재생 막대: 이전 자막 · 재생/멈춤 · 다음 자막 · 한 프레임 뒤 · 앞 · 시각/길이 · 재생 속도 · 음소거와
 * 음량 · 전체 화면. 브라우저 기본 컨트롤과 달리 화면 아래쪽(자막 자리)을 가리지 않는다.
 *
 * 프레임 길이는 재생하는 동안 `requestVideoFrameCallback` 으로 어림하고, 모르면 1/30초로 본다.
 */
export default function PlayerBar({
  video,
  currentTime = 0,
  duration = 0,
  fullscreenTarget = null,
  onPreviousCue,
  onNextCue,
  onSeek,
  className,
}: PlayerBarProps) {
  const {t} = useSubtitleI18n();
  const frameSeconds = useFrameDuration(video);

  const paused = useVideoValue(video, v => v.paused, true);
  const muted = useVideoValue(video, v => v.muted, false);
  const volume = useVideoValue(video, v => v.volume, 1);
  const rate = useVideoValue(video, v => v.playbackRate, 1);
  const videoTime = useVideoValue(video, v => v.currentTime, 0);
  const videoDuration = useVideoValue(
    video,
    v => (Number.isFinite(v.duration) ? v.duration : 0),
    0
  );
  const fullscreen = useSyncExternalStore(
    subscribeFullscreen,
    () => !!fullscreenTarget && document.fullscreenElement === fullscreenTarget,
    () => false
  );

  const time = video ? videoTime : currentTime;
  const length = video && videoDuration > 0 ? videoDuration : duration;
  const canFullscreen =
    !!fullscreenTarget &&
    typeof document !== 'undefined' &&
    document.fullscreenEnabled === true &&
    typeof fullscreenTarget.requestFullscreen === 'function';

  const togglePlay = () => {
    if (video) togglePlayback(video);
  };

  const step = (direction: 1 | -1) => {
    if (video) {
      stepVideoFrame(video, frameSeconds(), direction);
      return;
    }
    onSeek?.(
      stepFrame(
        currentTime,
        DEFAULT_FRAME_SECONDS,
        direction,
        length > 0 ? length : undefined
      )
    );
  };

  const toggleFullscreen = () => {
    if (!fullscreenTarget) return;
    if (fullscreen) void document.exitFullscreen().catch(() => {});
    else void fullscreenTarget.requestFullscreen().catch(() => {});
  };

  const iconButton = (
    label: string,
    testId: string,
    icon: React.ReactNode,
    onClick: () => void,
    disabled = false,
    extra: Record<string, unknown> = {}
  ) => (
    <Hint label={label}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-7 w-7 shrink-0"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        data-testid={testId}
        {...extra}
      >
        {icon}
      </Button>
    </Hint>
  );

  const shownVolume = muted ? 0 : volume;

  return (
    <div
      className={cn(
        'flex min-w-0 max-w-full flex-wrap items-center gap-0.5',
        className
      )}
      role="toolbar"
      aria-label={t('subtitleEditor.playerBar')}
      data-testid="player-bar"
    >
      {onPreviousCue &&
        iconButton(
          t('subtitleEditor.playerPreviousCue'),
          'player-previous-cue',
          <SkipBack className={ICON} aria-hidden="true" />,
          onPreviousCue
        )}
      {iconButton(
        paused ? t('subtitleEditor.playerPlay') : t('subtitleEditor.playerPause'),
        'player-play',
        paused ? (
          <Play className={ICON} aria-hidden="true" />
        ) : (
          <Pause className={ICON} aria-hidden="true" />
        ),
        togglePlay,
        !video,
        {'data-state': paused ? 'paused' : 'playing'}
      )}
      {onNextCue &&
        iconButton(
          t('subtitleEditor.playerNextCue'),
          'player-next-cue',
          <SkipForward className={ICON} aria-hidden="true" />,
          onNextCue
        )}
      {iconButton(
        t('subtitleEditor.playerFrameBack'),
        'player-frame-back',
        <ChevronLeft className={ICON} aria-hidden="true" />,
        () => step(-1)
      )}
      {iconButton(
        t('subtitleEditor.playerFrameForward'),
        'player-frame-forward',
        <ChevronRight className={ICON} aria-hidden="true" />,
        () => step(1)
      )}

      <span
        className="mx-1 shrink-0 font-mono text-xs tabular-nums text-muted-foreground"
        data-testid="player-time"
      >
        {formatAssTime(time * 1000)}
        <span className="hidden sm:inline"> / {formatAssTime(length * 1000)}</span>
      </span>

      <DropdownMenu modal={false}>
        <Hint label={t('subtitleEditor.playerRate')}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 shrink-0 px-1.5 font-mono text-xs tabular-nums"
              disabled={!video}
              aria-label={t('subtitleEditor.playerRate')}
              data-testid="player-rate"
            >
              {rate}×
            </Button>
          </DropdownMenuTrigger>
        </Hint>
        <DropdownMenuContent align="start" className="min-w-0">
          {PLAYBACK_RATES.map(value => (
            <DropdownMenuItem
              key={value}
              className={cn('font-mono text-xs', value === rate && 'font-semibold')}
              onSelect={() => {
                if (video) setPlaybackRate(video, value);
              }}
              data-testid={`player-rate-${value}`}
            >
              {value}×
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {iconButton(
        muted || volume === 0
          ? t('subtitleEditor.playerUnmute')
          : t('subtitleEditor.playerMute'),
        'player-mute',
        muted || volume === 0 ? (
          <VolumeX className={ICON} aria-hidden="true" />
        ) : (
          <Volume2 className={ICON} aria-hidden="true" />
        ),
        () => {
          if (video) toggleMuted(video);
        },
        !video,
        {'aria-pressed': muted}
      )}
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={shownVolume}
        disabled={!video}
        aria-label={t('subtitleEditor.playerVolume')}
        className="hidden h-1 w-16 shrink-0 cursor-pointer accent-primary disabled:cursor-default disabled:opacity-50 md:block"
        onChange={e => {
          if (video) setVolume(video, Number(e.target.value));
        }}
        data-testid="player-volume"
      />

      {canFullscreen &&
        iconButton(
          fullscreen
            ? t('subtitleEditor.playerExitFullscreen')
            : t('subtitleEditor.playerFullscreen'),
          'player-fullscreen',
          fullscreen ? (
            <Minimize className={ICON} aria-hidden="true" />
          ) : (
            <Maximize className={ICON} aria-hidden="true" />
          ),
          toggleFullscreen,
          !video,
          {'aria-pressed': fullscreen}
        )}
    </div>
  );
}
