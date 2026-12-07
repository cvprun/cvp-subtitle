/**
 * 이벤트 그리드의 행 계산.
 *
 * DOM 과 무관한 순수 함수만 둔다 — 스크롤 윈도잉은 어긋나면 행이 사라지거나
 * 겹쳐 보이는데, 브라우저 없이 확인할 수 있어야 고칠 수 있다.
 */

/** 이보다 행이 많으면 보이는 것만 그린다. 자막 파일은 수천 줄이 예사다. */
export const VIRTUALIZE_THRESHOLD = 200;

/** 가상 스크롤이 쓰는 고정 행 높이(px). 이 모드에서는 행 크기를 고정한다. */
export const ROW_HEIGHT = 28;

/** 뷰포트 위아래로 더 그려 두는 행 수. 빠른 스크롤에서 빈 줄이 스치지 않게. */
export const OVERSCAN = 8;

export interface RowWindow {
  /** 그릴 첫 행(포함). */
  start: number;
  /** 그릴 마지막 행 다음(제외). */
  end: number;
  /** 위쪽 여백 높이(px) — 스크롤 막대 길이를 실제 행 수에 맞춘다. */
  paddingTop: number;
  /** 아래쪽 여백 높이(px). */
  paddingBottom: number;
}

/**
 * 스크롤 위치에서 그릴 행 범위를 낸다.
 *
 * `total` 이 임계값 이하면 전부 그린다 — 몇십 줄짜리 파일에서까지 여백을
 * 계산하면 행 높이가 고정되는 부작용만 남는다.
 */
export function rowWindow(
  total: number,
  scrollTop: number,
  viewportHeight: number,
  options: {rowHeight?: number; overscan?: number; threshold?: number} = {}
): RowWindow {
  const rowHeight = options.rowHeight ?? ROW_HEIGHT;
  const overscan = options.overscan ?? OVERSCAN;
  const threshold = options.threshold ?? VIRTUALIZE_THRESHOLD;

  if (total <= threshold) {
    return {start: 0, end: total, paddingTop: 0, paddingBottom: 0};
  }

  const first = Math.max(0, Math.floor(Math.max(0, scrollTop) / rowHeight) - overscan);
  const visible = Math.ceil(Math.max(0, viewportHeight) / rowHeight);
  const last = Math.min(total, first + visible + overscan * 2);
  return {
    start: first,
    end: last,
    paddingTop: first * rowHeight,
    paddingBottom: (total - last) * rowHeight,
  };
}

/**
 * 행 하나가 뷰포트 안에 들어오도록 필요한 스크롤 위치. 이미 보이면 null —
 * 보이는 행을 굳이 끌어오면 화면이 튄다.
 */
export function scrollTopForRow(
  index: number,
  scrollTop: number,
  viewportHeight: number,
  rowHeight: number = ROW_HEIGHT
): number | null {
  const top = index * rowHeight;
  const bottom = top + rowHeight;
  if (top < scrollTop) return top;
  if (bottom > scrollTop + viewportHeight) return bottom - viewportHeight;
  return null;
}
