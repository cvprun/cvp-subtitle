import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import VideoStage from '@/components/VideoStage';

describe('VideoStage', () => {
  it('puts its children inside the sized box', () => {
    render(
      <VideoStage>
        <div data-testid="child" />
      </VideoStage>
    );
    expect(screen.getByTestId('video-stage-box')).toContainElement(
      screen.getByTestId('child')
    );
  });

  it('falls back to a width-driven box before it has been measured', () => {
    // jsdom 의 ResizeObserver 는 아무것도 알려 주지 않는다 — 첫 프레임이 비어
    // 보이지 않도록 CSS 비율로 그려 둔다.
    render(<VideoStage aspect={16 / 9} />);
    const box = screen.getByTestId('video-stage-box');

    expect(box).not.toHaveAttribute('data-measured');
    expect(box.style.width).toBe('100%');
    // jsdom 30 은 aspect-ratio 를 `n / 1` 로 직렬화한다 — 수로 비교한다.
    expect(parseFloat(box.style.aspectRatio)).toBeCloseTo(16 / 9);
  });

  it('paints the black only on the box, never on the surrounding stage', () => {
    render(<VideoStage />);
    // 무대까지 검게 칠하면 남는 여백이 레터박스처럼 보여 영상이 잘린 듯 읽힌다.
    expect(screen.getByTestId('video-stage').className).not.toContain('bg-black');
    expect(screen.getByTestId('video-stage-box').className).toContain('bg-black');
  });

  it('takes the ratio it was given', () => {
    render(<VideoStage aspect={4 / 3} />);
    expect(
      parseFloat(screen.getByTestId('video-stage-box').style.aspectRatio)
    ).toBeCloseTo(4 / 3);
  });
});
