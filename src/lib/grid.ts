/**
 * 이벤트 그리드의 행 계산.
 *
 * DOM 과 무관한 순수 함수만 둔다 — 스크롤 윈도잉은 어긋나면 행이 사라지거나
 * 겹쳐 보이는데, 브라우저 없이 확인할 수 있어야 고칠 수 있다.
 */

/** 이보다 행이 많으면 보이는 것만 그린다. 자막 파일은 수천 줄이 예사다. */
export const VIRTUALIZE_THRESHOLD = 200;

/** 접힌 행(카드)의 높이(px). 가상 스크롤에서 펼친 행 하나를 빼고는 모두 이 높이다. */
export const ROW_HEIGHT = 64;

/** 뷰포트 위아래로 더 그려 두는 행 수. 빠른 스크롤에서 빈 줄이 스치지 않게. */
export const OVERSCAN = 8;

/** 높이가 다른 행 하나(펼친 활성 행). */
export interface ExpandedRow {
  index: number;
  /** 그 행의 실제 높이(px). */
  height: number;
}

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

export interface RowLayoutOptions {
  rowHeight?: number;
  /** 높이가 다른 행. 없거나 범위 밖이면 모든 행이 같은 높이다. */
  expanded?: ExpandedRow | null;
}

function layout(total: number, options: RowLayoutOptions) {
  const rowHeight = options.rowHeight ?? ROW_HEIGHT;
  const expanded =
    options.expanded && options.expanded.index >= 0 && options.expanded.index < total
      ? options.expanded
      : null;
  const extra = expanded ? expanded.height - rowHeight : 0;
  /** 행의 윗변(px). `index === total` 이면 목록 전체의 높이다. */
  const top = (index: number) =>
    index * rowHeight + (expanded && index > expanded.index ? extra : 0);
  /** 그 높이(px)에 걸친 행. */
  const at = (y: number) => {
    if (!expanded) return Math.floor(y / rowHeight);
    const expandedTop = top(expanded.index);
    if (y < expandedTop) return Math.floor(y / rowHeight);
    if (y < expandedTop + expanded.height) return expanded.index;
    return (
      expanded.index + 1 + Math.floor((y - expandedTop - expanded.height) / rowHeight)
    );
  };
  const height = (index: number) =>
    expanded && index === expanded.index ? expanded.height : rowHeight;
  return {top, at, height};
}

/** 행 하나의 윗변(px). */
export function rowTop(
  index: number,
  total: number,
  options: RowLayoutOptions = {}
): number {
  return layout(total, options).top(index);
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
  options: RowLayoutOptions & {overscan?: number; threshold?: number} = {}
): RowWindow {
  const overscan = options.overscan ?? OVERSCAN;
  const threshold = options.threshold ?? VIRTUALIZE_THRESHOLD;

  if (total <= threshold) {
    return {start: 0, end: total, paddingTop: 0, paddingBottom: 0};
  }

  const {top, at} = layout(total, options);
  const fullHeight = top(total);
  const from = Math.min(Math.max(0, scrollTop), fullHeight);
  const to = Math.max(from, from + Math.max(0, viewportHeight) - 1e-6);
  const first = Math.max(0, Math.min(total - 1, at(from)) - overscan);
  const last = Math.min(total, at(to) + 1 + overscan);
  return {
    start: first,
    end: last,
    paddingTop: top(first),
    paddingBottom: fullHeight - top(last),
  };
}

/**
 * 행 하나가 뷰포트 안에 들어오도록 필요한 스크롤 위치. 이미 보이면 null —
 * 보이는 행을 굳이 끌어오면 화면이 튄다. 뷰포트보다 큰 행은 윗변을 맞춘다.
 */
export function scrollTopForRow(
  index: number,
  scrollTop: number,
  viewportHeight: number,
  options: RowLayoutOptions & {total?: number} = {}
): number | null {
  const {top: topOf, height} = layout(options.total ?? index + 1, options);
  const top = topOf(index);
  const bottom = top + height(index);
  if (top < scrollTop) return top;
  if (bottom > scrollTop + viewportHeight) {
    return Math.min(top, bottom - viewportHeight);
  }
  return null;
}
