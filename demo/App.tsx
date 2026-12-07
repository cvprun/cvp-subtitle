import {Toaster} from 'sonner';

import EmptyState from '~/chrome/EmptyState';
import {useIsDark} from '~/chrome/theme';
import TopBar from '~/chrome/TopBar';

/** 데모 앱: 동영상과 자막 파일을 놓으면 브라우저 메모리에서 편집한다(docs/guides/demo-app.md). */
export default function App() {
  const dark = useIsDark();
  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      <TopBar />
      <main className="flex min-h-0 flex-1 flex-col">
        <EmptyState />
      </main>
      <Toaster theme={dark ? 'dark' : 'light'} position="bottom-right" richColors />
    </div>
  );
}
