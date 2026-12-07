import {ChevronDown, Download, FilePlus2, FolderOpen, Sparkles} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import type {DemoSampleSet} from '~/intake/demo-samples';
import {DEMO_SAMPLES} from '~/intake/samples';
import {Button} from '~/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '~/ui/dropdown-menu';

/** 편집 화면 머리 막대의 "파일" 메뉴: 파일 열기 · 새 자막 · 견본 · 내보내기. */
export default function FileMenu({
  onAddFiles,
  onNewSubtitle,
  onPickSample,
  onExport,
}: {
  onAddFiles: () => void;
  onNewSubtitle: () => void;
  onPickSample: (set: DemoSampleSet) => void;
  onExport: () => void;
}) {
  const {t} = useTranslation();
  return (
    // 항목이 확인 대화상자를 열 수 있다. 모달 메뉴가 닫히며 대화상자가 열리면 `<body>` 의 pointer-events 가
    // 풀리지 않는 Radix 의 문제가 있어 메뉴는 모달이 아니다.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-1" data-testid="file-menu">
          {t('topbar.file')}
          <ChevronDown className="size-3.5 opacity-60" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-52">
        <DropdownMenuItem onSelect={onAddFiles} data-testid="add-files">
          <FolderOpen className="size-4" aria-hidden />
          {t('topbar.addFiles')}
          <DropdownMenuShortcut>Ctrl/⌘+O</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onNewSubtitle} data-testid="new-subtitle">
          <FilePlus2 className="size-4" aria-hidden />
          {t('topbar.newSubtitle')}
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger data-testid="sample-menu">
            <Sparkles className="size-4" aria-hidden />
            {t('topbar.samples')}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {DEMO_SAMPLES.map(set => (
              <DropdownMenuItem
                key={set.id}
                onSelect={() => onPickSample(set)}
                data-testid={`sample-${set.id}`}
              >
                {set.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onExport} data-testid="file-export">
          <Download className="size-4" aria-hidden />
          {t('editor.export')}
          <DropdownMenuShortcut>Ctrl/⌘+S</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
