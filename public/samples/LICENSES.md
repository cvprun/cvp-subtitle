# 데모 견본 라이선스

이 폴더는 데모 앱의 "견본으로 시작하기" 와 위 막대의 견본 메뉴가 받는 파일이다(`demo/intake/samples.ts`). 저장소의
MIT 라이선스가 아니라 아래 조건을 따른다.

## 시험 패턴 · ASS (`test-pattern/`)

- 라이선스: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) — 이 저장소에서 직접 만들었다
- `test-pattern.webm` · `thumb.webp`: `scripts/video-samples.mjs` 가 만든다. ffmpeg 의 시험 패턴 생성기(`testsrc2`)를
  640 × 360, 25 fps, 10초, VP9(300 kbit/s, 1초마다 키 프레임), 소리 없음으로 낸 것과 그 2초 프레임(512 폭 WebP)이다.
  다시 만들어도 같은 파일이 나온다
- `test-pattern.ass`: 손으로 썼다. 스타일 셋(`Default` · `Sign` · `Note`) · 덧씌우기 태그(`\b` · `\i` · `\c` · `\fad` ·
  `\pos`) · 한글과 영어 줄 · 주석 줄이 있다. 도형 줄(`cvp-shape:` 효과)은 같은 이름의 도형 파일을 구운 것이다
- `test-pattern.shapes.json`: 손으로 썼다. 2 · 5 · 8초에 키프레임이 있는 사각형 트랙 하나다

## 시험 패턴 · SRT (`from-srt/`)

- 라이선스: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) — 이 저장소에서 직접 만들었다
- `from-srt.srt`: 손으로 썼다. 영상은 위의 `test-pattern/test-pattern.webm` 을 함께 쓴다
