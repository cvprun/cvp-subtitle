import {FileUp} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import SamplePicker from '~/chrome/SamplePicker';
import type {DemoSampleSet} from '~/intake/demo-samples';
import {DEMO_SAMPLES} from '~/intake/samples';
import {Button} from '~/ui/button';

/** 아무것도 열지 않았을 때의 화면: 놓는 곳 안내 · 파일 고르기 · 메모리에만 있다는 알림 · 견본 카드. */
export default function EmptyState({
  onAddFiles,
  onPickSample,
}: {
  onAddFiles: () => void;
  onPickSample: (set: DemoSampleSet) => Promise<void>;
}) {
  const {t} = useTranslation();
  return (
    <div className="flex min-h-0 flex-1 overflow-y-auto p-8">
      <div className="m-auto flex w-full max-w-4xl flex-col items-center gap-8">
        <div
          className="flex w-full flex-col items-center gap-4 rounded-xl border-2 border-dashed p-10 text-center break-keep"
          data-testid="empty-state"
        >
          <FileUp className="size-10 text-muted-foreground" aria-hidden />
          <p className="text-base font-medium">{t('empty.hint')}</p>
          <p className="text-sm text-muted-foreground">{t('empty.formats')}</p>
          <Button variant="outline" onClick={onAddFiles}>
            {t('empty.pick')}
          </Button>
          <ul className="space-y-1 text-sm text-muted-foreground">
            <li>{t('empty.memory')}</li>
          </ul>
        </div>
        <SamplePicker sets={DEMO_SAMPLES} onPick={onPickSample} />
      </div>
    </div>
  );
}
