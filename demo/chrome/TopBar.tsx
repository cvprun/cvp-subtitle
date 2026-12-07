import {FilePlus2, FolderOpen} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import CvpLogo from '~/chrome/CvpLogo';
import {
  GitHubIcon,
  ICON_LINK_CLASS,
  LanguageSwitcher,
  ThemeSwitcher,
} from '~/chrome/Switchers';
import {Button} from '~/ui/button';

export const REPOSITORY_URL = 'https://github.com/cvprun/cvp-subtitle';
export const HOME_URL = 'https://www.cvp.run';

/** 위 띠: CVP 로고(홈페이지) · 앱 이름 · 파일 열기 · 새 자막 · 언어 · 테마 · 저장소. */
export default function TopBar({
  onAddFiles,
  onNewSubtitle,
}: {
  onAddFiles: () => void;
  onNewSubtitle: () => void;
}) {
  const {t} = useTranslation();
  return (
    <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
      <a
        href={HOME_URL}
        target="_blank"
        rel="noreferrer"
        aria-label={t('app.home')}
        className="rounded-sm text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
      >
        <CvpLogo className="h-6 w-auto" />
      </a>
      <h1 className="mr-2 text-sm font-semibold">{t('app.title')}</h1>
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
