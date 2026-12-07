# CVP Subtitle KR

`cvp-subtitle-kr.woff2` 는 자막의 한글 폴백 글꼴이다. **이 글꼴은 MIT 가 아니다.** 저장소의 코드(MIT)와 달리
[SIL Open Font License 1.1](OFL.txt) 로 배포한다. 글꼴을 다시 배포하거나 고친 판을 낼 때는 `OFL.txt` 를 함께 싣는다.

## 글꼴의 이름표

글꼴 파일의 `name` 표에서 읽은 값이다(fontTools 로 읽었다).

| 항목              | 값                                                                                                    |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| 글꼴 이름(family) | `CVP Subtitle KR`                                                                                     |
| 굵기(subfamily)   | `Regular`                                                                                             |
| 고유 이름         | `CVP Subtitle KR; subset of NanumGothic`                                                              |
| PostScript 이름   | `CVPSubtitleKR`                                                                                       |
| 저작권            | `Copyright © 2011 NHN Corporation. All rights reserved. Font designed by Sandoll Communications Inc.` |
| 버전              | `Version 3.021;PS 1;hotconv 1.0.57;makeotf.lib2.0.21895`                                              |
| 글리프 · 문자 수  | 13,433 · 11,979                                                                                       |
| 크기 · sha256     | 548,164 바이트 · `9bc61e3dbe2ba278c59bb9d7b2516912ade785ede284152c7b8735340acf05b2`                   |

고유 이름이 말하듯 나눔고딕(NanumGothic)의 부분집합이다. 나눔 글꼴은 SIL Open Font License 1.1 로 배포되고, 그
라이선스는 고친 판(부분집합 포함)이 원본의 예약 글꼴 이름을 쓰지 못하게 한다. 그래서 이 글꼴은 원본과 다른 이름
(`CVP Subtitle KR`)을 쓴다.

## 출처

> **확인 중.** 원본 글꼴 파일과 부분집합을 만든 방법(도구 · 문자 범위)은 아직 적지 못했다. 확인되면 이 절을 고친다.

## 쓰는 곳

- `SubtitleOverlay` · `SubtitleEditor` 의 `fallbackFontUrl` 에 이 파일의 주소를 넘기면, ASS 가 지정한 글꼴이 없을 때
  이 글꼴로 그린다(docs/guides/api.md)
- npm 패키지에서는 `@cvprun/subtitle/fonts/cvp-subtitle-kr.woff2` 이고, 같은 폴더(`dist-lib/fonts/`)에 `OFL.txt` 와
  이 파일이 함께 있다
