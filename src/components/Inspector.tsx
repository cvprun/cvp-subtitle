import type {ReactNode} from 'react';

import {ChevronRight} from 'lucide-react';

import {cn} from '@/ui/cn';

/**
 * 속성 패널의 한 구역. `collapsible` 이면 접힌 채로 시작한다(덜 쓰는 필드를 가린다). 접힘은 `<details>` 라
 * 키보드(Enter · Space)로도 열린다.
 */
export function InspectorSection({
  title,
  collapsible = false,
  defaultOpen = false,
  testId,
  className,
  children,
}: {
  title: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
  testId?: string;
  className?: string;
  children: ReactNode;
}) {
  if (!collapsible) {
    return (
      <section className={cn('border-b px-3 py-2.5', className)} data-testid={testId}>
        <h3 className="mb-2 text-xs font-semibold text-muted-foreground">{title}</h3>
        {children}
      </section>
    );
  }
  return (
    <details
      className={cn('group border-b px-3 py-2.5', className)}
      open={defaultOpen || undefined}
      data-testid={testId}
    >
      <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-semibold text-muted-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight
          className="h-3.5 w-3.5 transition-transform group-open:rotate-90"
          aria-hidden="true"
        />
        {title}
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

/** 이름표와 입력 한 쌍. */
export function InspectorField({
  label,
  htmlFor,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('grid gap-1', className)}>
      <label htmlFor={htmlFor} className="text-[11px] text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}

/**
 * 오른쪽 속성 패널의 틀. 무엇을 고쳤는지는 고른 것(자막 · 도형 · 여러 줄)이 정하고, 틀은 머리와 스크롤만 맡는다.
 */
export default function Inspector({
  title,
  actions,
  className,
  children,
}: {
  title?: string;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('flex min-h-0 flex-col', className)} data-testid="inspector">
      {(title || actions) && (
        <div className="flex h-9 shrink-0 items-center gap-2 border-b px-3">
          {title && <h2 className="truncate text-sm font-medium">{title}</h2>}
          {actions && <div className="ml-auto flex items-center gap-1">{actions}</div>}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}

/** 고른 것이 없을 때의 안내. */
export function InspectorEmpty({text}: {text: string}) {
  return (
    <p
      className="p-6 text-center text-sm text-muted-foreground"
      data-testid="inspector-empty"
    >
      {text}
    </p>
  );
}
