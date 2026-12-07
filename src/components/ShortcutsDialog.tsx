import {formatShortcut} from '@/commands';
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/ui/dialog';

export interface ShortcutItem {
  /** `'Mod+S'` 꼴이면 OS 에 맞게 바꿔 보이고, 그 밖(`'Space / K'`)은 그대로 보인다. */
  keys: string;
  label: string;
}

export interface ShortcutSection {
  title: string;
  items: ShortcutItem[];
}

export interface ShortcutsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  sections: ShortcutSection[];
}

/** `formatShortcut` 으로 바꿀 수 있는 글자인가(`'Space / K'` 같은 설명은 그대로 둔다). */
function display(keys: string): string {
  return /\s/.test(keys) ? keys : formatShortcut(keys);
}

/** 단축키 안내. 도구 메뉴의 "단축키 보기" 와 `?` 키로 연다. */
export default function ShortcutsDialog({
  open,
  onOpenChange,
  title = 'Keyboard shortcuts',
  sections,
}: ShortcutsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[85vh] max-w-lg overflow-y-auto"
        aria-describedby={undefined}
        data-testid="shortcuts-dialog"
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          {sections
            .filter(section => section.items.length > 0)
            .map(section => (
              <section key={section.title}>
                <h3 className="mb-1.5 text-xs font-semibold text-muted-foreground">
                  {section.title}
                </h3>
                <dl className="grid gap-1">
                  {section.items.map(item => (
                    <div
                      key={`${item.keys}-${item.label}`}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <dt>{item.label}</dt>
                      <dd>
                        <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-xs">
                          {display(item.keys)}
                        </kbd>
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
