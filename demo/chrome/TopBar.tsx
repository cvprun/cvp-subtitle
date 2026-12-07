import {FilePlus2, FolderOpen} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import CvpLogo from '~/chrome/CvpLogo';
import {
  GitHubIcon,
  ICON_LINK_CLASS,
  LanguageSwitcher,
  ThemeSwitcher,
} from '~/chrome/Switchers';
import type {DemoSampleSet} from '~/intake/demo-samples';
import {DEMO_SAMPLES} from '~/intake/samples';
import {Button} from '~/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/ui/select';

export const REPOSITORY_URL = 'https://github.com/cvprun/cvp-subtitle';
export const HOME_URL = 'https://www.cvp.run';

/** CVP 로고(홈페이지 링크)와 앱 이름. 빈 화면의 위 띠와 편집 화면의 머리 막대가 함께 쓴다. */
export function Brand() {
  const {t} = useTranslation();
  return (
    <>
      <a
        href={HOME_URL}
        target="_blank"
        rel="noreferrer"
        aria-label={t('app.home')}
        className="shrink-0 rounded-sm text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
      >
        <CvpLogo className="h-6 w-auto" />
      </a>
      <h1 className="mr-1 shrink-0 text-sm font-semibold">{t('app.title')}</h1>
    </>
  );
}

/**
 * 빈 화면의 위 띠: 로고 · 앱 이름 · 파일 열기 · 새 자막 · 견본 · 언어 · 테마 · 저장소. 편집 화면에서는 그리지 않고
 * 편집기의 머리 막대 한 줄에 합친다(`EditorScreen`).
 */
export default function TopBar({
  onAddFiles,
  onNewSubtitle,
  onPickSample,
}: {
  onAddFiles: () => void;
  onNewSubtitle: () => void;
  onPickSample: (set: DemoSampleSet) => void;
}) {
  const {t} = useTranslation();
  return (
    <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
      <Brand />
      <Button variant="outline" size="sm" onClick={onAddFiles} data-testid="add-files">
        <FolderOpen className="size-4" aria-hidden />
        {t('topbar.addFiles')}
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={onNewSubtitle}
        data-testid="new-subtitle"
      >
        <FilePlus2 className="size-4" aria-hidden />
        {t('topbar.newSubtitle')}
      </Button>
      {/* 고른 뒤에도 값을 두지 않는다 — 같은 견본을 다시 고를 수 있다. */}
      <Select
        value=""
        onValueChange={id => {
          const set = DEMO_SAMPLES.find(item => item.id === id);
          if (set) onPickSample(set);
        }}
      >
        <SelectTrigger
          className="h-7 w-auto gap-1.5 text-xs"
          aria-label={t('topbar.samples')}
          data-testid="sample-menu"
        >
          <SelectValue placeholder={t('topbar.samples')} />
        </SelectTrigger>
        <SelectContent>
          {DEMO_SAMPLES.map(set => (
            <SelectItem key={set.id} value={set.id}>
              {set.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="ml-auto flex items-center gap-2">
        <LanguageSwitcher />
        <ThemeSwitcher />
        <a
          href={REPOSITORY_URL}
          target="_blank"
          rel="noreferrer"
          aria-label={t('app.repository')}
          className={ICON_LINK_CLASS}
        >
          <GitHubIcon className="size-4" />
        </a>
      </div>
    </header>
  );
}
