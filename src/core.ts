/**
 * 문서 모델 · 변환 · 도형 굽기의 공개 진입점(`@cvprun/subtitle/core`, docs/guides/api.md). React 와 DOM 을 쓰지
 * 않는다(`src/boundary.test.ts`). 서버 · CLI 도 이것만 가져와 쓴다.
 */

// 문서 모델: ASS 전문 ↔ 큐 · 스타일.
export * from '@/lib/document';
// 변환: SRT · WebVTT → ASS, 시각 글자.
export * from '@/lib/convert';
// 타임라인 · 태그 · 색 · 읽기 속도(CPS) · 찾기 · 큐 그리드 · 무대.
export * from '@/lib/timeline';
export * from '@/lib/tags';
export * from '@/lib/color';
export * from '@/lib/cps';
export * from '@/lib/search';
export * from '@/lib/grid';
export * from '@/lib/stage';
export * from '@/lib/anchor';
// 도형 트랙과 굽기 · 사이드카.
export * from '@/lib/shapes';
export * from '@/lib/bake';
