import type {DemoSampleSet} from '~/intake/demo-samples';

const REPOSITORY_SAMPLES =
  'https://github.com/cvprun/cvp-subtitle/tree/main/public/samples';

/**
 * 자막 데모 견본(`public/samples/`). 영상은 `scripts/video-samples.mjs` 가 ffmpeg 의 시험 패턴으로 만들고, 자막과
 * 도형 파일은 손으로 썼다. 견본 ASS 의 도형 줄은 같은 이름의 도형 파일을 구운 것이다(시험이 맞춘다).
 */
export const DEMO_SAMPLES: readonly DemoSampleSet[] = [
  {
    id: 'testPattern',
    name: 'Test pattern · ASS',
    files: [
      'test-pattern/test-pattern.webm',
      'test-pattern/test-pattern.ass',
      'test-pattern/test-pattern.shapes.json',
    ],
    bytes: 349060,
    thumb: 'test-pattern/thumb.webp',
    license: 'CC0 1.0',
    source: REPOSITORY_SAMPLES,
  },
  {
    id: 'fromSrt',
    name: 'Test pattern · SRT',
    files: ['test-pattern/test-pattern.webm', 'from-srt/from-srt.srt'],
    bytes: 341808,
    thumb: 'test-pattern/thumb.webp',
    license: 'CC0 1.0',
    source: REPOSITORY_SAMPLES,
  },
];
