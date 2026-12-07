import {render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {createShapeTrack, type ShapeTrack} from '@/lib/shapes';

import ShapeCanvas from '@/components/ShapeCanvas';

// react-konva 는 실제 canvas 컨텍스트를 요구해 jsdom 에서 렌더링되지 않는다. 렌더 트리만
// data-testid 로 드러내 "무엇이 몇 개 그려지는가"를 검증한다.
vi.mock('react-konva', () => {
  const node =
    (kind: string) =>
    ({children}: {children?: React.ReactNode}) => (
      <div data-konva={kind}>{children}</div>
    );
  return {
    Stage: ({children}: {children?: React.ReactNode}) => (
      <div data-konva="stage">{children}</div>
    ),
    Layer: node('layer'),
    Line: node('line'),
    Rect: node('rect'),
    Circle: node('circle'),
    Ellipse: node('ellipse'),
  };
});

function box(overrides: Partial<ShapeTrack> = {}): ShapeTrack {
  return {
    ...createShapeTrack('rectangle', [], 0),
    keyframes: [
      {
        time: 1,
        points: [
          {x: 0, y: 0},
          {x: 100, y: 100},
        ],
      },
      {
        time: 3,
        points: [
          {x: 200, y: 0},
          {x: 300, y: 100},
        ],
      },
    ],
    ...overrides,
  };
}

const PLAY_RES = {width: 1920, height: 1080};

/** jsdom 은 레이아웃이 0이라 캔버스가 크기를 못 잡는다. 폭을 고정해 준다. */
function stubSize(width = 960, height = 540) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height);
}

describe('ShapeCanvas', () => {
  it('scales PlayRes coordinates to the rendered size', () => {
    stubSize();
    render(<ShapeCanvas tracks={[box()]} playRes={PLAY_RES} currentTime={1} />);
    // 960 표시폭 / 1920 문서폭 = 0.5
    expect(screen.getByTestId('shape-canvas')).toHaveAttribute('data-scale', '0.5');
  });

  it('draws a track only inside its keyframe span', () => {
    stubSize();
    const {rerender} = render(
      <ShapeCanvas tracks={[box()]} playRes={PLAY_RES} currentTime={2} />
    );
    expect(document.querySelectorAll('[data-konva="rect"]')).toHaveLength(1);

    rerender(<ShapeCanvas tracks={[box()]} playRes={PLAY_RES} currentTime={5} />);
    expect(document.querySelectorAll('[data-konva="rect"]')).toHaveLength(0);
  });

  it('picks a konva node per geometry', () => {
    stubSize();
    render(
      <ShapeCanvas
        tracks={[
          box(),
          {...box(), id: 'c', kind: 'circle'},
          {...box(), id: 'p', kind: 'polygon'},
          {...box(), id: 'l', kind: 'line'},
          {
            ...box(),
            id: 'd',
            kind: 'point',
            keyframes: [{time: 1, points: [{x: 10, y: 10}]}],
          },
        ]}
        playRes={PLAY_RES}
        currentTime={1}
      />
    );

    expect(document.querySelectorAll('[data-konva="rect"]')).toHaveLength(1);
    expect(document.querySelectorAll('[data-konva="ellipse"]')).toHaveLength(1);
    // polygon and line both render as konva lines.
    expect(document.querySelectorAll('[data-konva="line"]')).toHaveLength(2);
    expect(document.querySelectorAll('[data-konva="circle"]')).toHaveLength(1);
  });

  it('shows vertex handles for the selected track when no tool is armed', () => {
    stubSize();
    const track = box();
    const {rerender} = render(
      <ShapeCanvas
        tracks={[track]}
        playRes={PLAY_RES}
        currentTime={1}
        selectedId={track.id}
      />
    );
    // 두 정점 → 핸들 2개.
    expect(document.querySelectorAll('[data-konva="circle"]')).toHaveLength(2);

    // 그리기 도구가 켜져 있으면 핸들을 감춘다(새 도형을 그리는 중이므로).
    rerender(
      <ShapeCanvas
        tracks={[track]}
        playRes={PLAY_RES}
        currentTime={1}
        selectedId={track.id}
        tool="polygon"
      />
    );
    expect(document.querySelectorAll('[data-konva="circle"]')).toHaveLength(0);
  });

  it('lets pointer events through when it has nothing to edit', () => {
    stubSize();
    render(
      <ShapeCanvas tracks={[box()]} playRes={PLAY_RES} currentTime={1} readOnly />
    );
    expect(screen.getByTestId('shape-canvas')).toHaveStyle({pointerEvents: 'none'});
  });
});
