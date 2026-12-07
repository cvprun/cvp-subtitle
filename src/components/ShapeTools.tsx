import {Circle, Diamond, Dot, Minus, MousePointer2, Spline, Square} from 'lucide-react';

import Hint from '@/ui/Hint';
import {Button} from '@/ui/button';
import type {ShapeKind} from '@/lib/shapes';
import {cn} from '@/ui/cn';

export interface ShapeToolsLabels {
  tools: string;
  select: string;
  polygon: string;
  polyline: string;
  rectangle: string;
  line: string;
  point: string;
  circle: string;
}

const DEFAULT_LABELS: ShapeToolsLabels = {
  tools: 'Shapes',
  select: 'Select',
  polygon: 'Polygon',
  polyline: 'Polyline',
  rectangle: 'Rectangle',
  line: 'Line',
  point: 'Point',
  circle: 'Circle',
};

const TOOLS: {kind: ShapeKind; icon: typeof Square; label: keyof ShapeToolsLabels}[] = [
  {kind: 'rectangle', icon: Square, label: 'rectangle'},
  {kind: 'circle', icon: Circle, label: 'circle'},
  {kind: 'line', icon: Minus, label: 'line'},
  {kind: 'polyline', icon: Spline, label: 'polyline'},
  {kind: 'polygon', icon: Diamond, label: 'polygon'},
  {kind: 'point', icon: Dot, label: 'point'},
];

export interface ShapeToolsProps {
  tool?: ShapeKind | null;
  labels?: Partial<ShapeToolsLabels>;
  readOnly?: boolean;
  /** 세로(미리보기 옆) · 가로(미리보기 아래 줄). */
  orientation?: 'vertical' | 'horizontal';
  className?: string;
  onToolChange?: (tool: ShapeKind | null) => void;
}

/**
 * 미리보기 왼쪽에 세로로 서는 도형 도구 팔레트(Aegisub 의 비주얼 타이프셋 도구
 * 막대와 같은 자리).
 *
 * 폭이 고정이라 어떤 도구를 골라도 **미리보기 크기가 흔들리지 않는다** — 도구
 * 설명이 아래 줄로 흘러 화면을 밀어내던 것이 개편 전의 문제였다.
 */
export default function ShapeTools({
  tool = null,
  labels,
  readOnly = false,
  orientation = 'vertical',
  className,
  onToolChange,
}: ShapeToolsProps) {
  const vertical = orientation === 'vertical';
  const side = vertical ? 'right' : 'top';
  const t = {...DEFAULT_LABELS, ...labels};

  return (
    <div
      className={cn(
        'flex shrink-0 items-center gap-0.5',
        vertical ? 'w-10 flex-col py-1' : 'h-10 flex-row px-1',
        className
      )}
      role="toolbar"
      aria-label={t.tools}
      aria-orientation={orientation}
      data-testid="shape-tools"
    >
      <Hint label={t.select} side={side}>
        <Button
          type="button"
          variant={tool === null ? 'secondary' : 'ghost'}
          size="icon"
          className="h-8 w-8"
          disabled={readOnly}
          aria-label={t.select}
          aria-pressed={tool === null}
          data-testid="shape-tool-select"
          onClick={() => onToolChange?.(null)}
        >
          <MousePointer2 className="h-4 w-4" aria-hidden="true" />
        </Button>
      </Hint>

      <span
        className={vertical ? 'my-0.5 h-px w-5 bg-border' : 'mx-0.5 h-5 w-px bg-border'}
      />

      {TOOLS.map(({kind, icon: Icon, label}) => (
        <Hint key={kind} label={t[label]} side={side}>
          <Button
            type="button"
            variant={tool === kind ? 'secondary' : 'ghost'}
            size="icon"
            className="h-8 w-8"
            disabled={readOnly}
            aria-label={t[label]}
            aria-pressed={tool === kind}
            data-testid={`shape-tool-${kind}`}
            onClick={() => onToolChange?.(tool === kind ? null : kind)}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Hint>
      ))}
    </div>
  );
}
