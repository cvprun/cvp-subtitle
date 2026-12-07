import {useEffect} from 'react';

import {
  ChevronDown,
  Circle,
  Diamond,
  Dot,
  Minus,
  PenTool,
  Spline,
  Square,
  X,
} from 'lucide-react';

import type {ShapeKind} from '@/lib/shapes';
import {Button} from '@/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu';

export interface ShapeDrawMenuLabels {
  draw: string;
  cancel: string;
  polygon: string;
  polyline: string;
  rectangle: string;
  line: string;
  point: string;
  circle: string;
}

const DEFAULT_LABELS: ShapeDrawMenuLabels = {
  draw: 'Draw shape',
  cancel: 'Stop drawing (Esc)',
  polygon: 'Polygon',
  polyline: 'Polyline',
  rectangle: 'Rectangle',
  line: 'Line',
  point: 'Point',
  circle: 'Circle',
};

/** 도구마다 아이콘. 메뉴 순서이기도 하다. */
const SHAPE_TOOLS: {kind: ShapeKind; icon: typeof Square}[] = [
  {kind: 'rectangle', icon: Square},
  {kind: 'circle', icon: Circle},
  {kind: 'line', icon: Minus},
  {kind: 'polyline', icon: Spline},
  {kind: 'polygon', icon: Diamond},
  {kind: 'point', icon: Dot},
];

export interface ShapeDrawMenuProps {
  tool?: ShapeKind | null;
  labels?: Partial<ShapeDrawMenuLabels>;
  readOnly?: boolean;
  onToolChange?: (tool: ShapeKind | null) => void;
}

/**
 * 미리보기 아래 줄의 "도형 그리기" 단추. 늘 보이던 도구 막대 대신 메뉴 하나다: 고르면 그리기 상태가 되고 단추가
 * 그 도구를 보인다. 그 단추를 다시 누르거나 Esc 를 누르면 고르기로 돌아온다.
 */
export default function ShapeDrawMenu({
  tool = null,
  labels,
  readOnly = false,
  onToolChange,
}: ShapeDrawMenuProps) {
  const t = {...DEFAULT_LABELS, ...labels};

  useEffect(() => {
    if (!tool) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onToolChange?.(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tool, onToolChange]);

  if (tool) {
    const armed = SHAPE_TOOLS.find(item => item.kind === tool);
    const Icon = armed?.icon ?? PenTool;
    return (
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="h-7 gap-1.5 px-2"
        aria-pressed="true"
        aria-label={t.cancel}
        title={t.cancel}
        onClick={() => onToolChange?.(null)}
        data-testid="shape-draw-menu"
        data-tool={tool}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
        {t[tool]}
        <X className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={readOnly}>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 gap-1.5 px-2"
          data-testid="shape-draw-menu"
        >
          <PenTool className="h-4 w-4" aria-hidden="true" />
          {t.draw}
          <ChevronDown className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top">
        {SHAPE_TOOLS.map(({kind, icon: Icon}) => (
          <DropdownMenuItem
            key={kind}
            onSelect={() => onToolChange?.(kind)}
            data-testid={`shape-tool-${kind}`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {t[kind]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
