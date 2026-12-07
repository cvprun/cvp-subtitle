/**
 * 편집기의 명령 목록. 도구 메뉴 · 단축키 안내 · 명령 찾기가 같은 목록을 쓰고, 단축키도 이 목록으로 묶는다.
 *
 * 단축키 글자는 `'Mod+S'` 꼴이다. `Mod` 는 macOS 에서 ⌘, 그 밖에서 Ctrl 이다. 그 밖의 수식 키는 `Ctrl` · `Meta` ·
 * `Alt` · `Shift` 이고, 마지막 토큰이 키(`e.key`, 대소문자 무시)다. 수식 키가 없는 단축키(`?` · `[`)는 글을 쓰는
 * 칸에 초점이 있으면 걸리지 않는다.
 */

/** host 가 `commands` prop 으로 더하는 명령. */
export interface SubtitleEditorCommand {
  /** 목록 안에서 겹치지 않는 이름. */
  id: string;
  /** 메뉴 · 명령 찾기에 보일 문구. */
  label: string;
  /** 도구 메뉴에서 묶을 이름. 같은 이름끼리 모인다. */
  group?: string;
  /** `'Mod+S'` 꼴. 보여 주고 키로도 묶는다. 편집기의 단축키와 겹치면 편집기 것이 이긴다. */
  shortcut?: string;
  disabled?: boolean;
  run(): void;
}

/** 편집기 안의 명령. host 명령과 모양이 같고, 어느 쪽에서 왔는지를 더 든다. */
export interface EditorCommand extends SubtitleEditorCommand {
  source: 'editor' | 'host';
  /** 명령 찾기에서 함께 찾을 말. */
  keywords?: string;
}

interface ParsedShortcut {
  mod: boolean;
  ctrl: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
  key: string;
}

function parseShortcut(shortcut: string): ParsedShortcut | null {
  // '+' 키 자체는 마지막 토큰이 빈 글자가 된다('Mod++').
  const tokens = shortcut.split('+');
  let key = tokens.pop() ?? '';
  if (key === '' && tokens.length > 0 && tokens[tokens.length - 1] === '') {
    tokens.pop();
    key = '+';
  }
  if (!key) return null;
  const mods = new Set(tokens.map(token => token.trim().toLowerCase()));
  return {
    mod: mods.has('mod'),
    ctrl: mods.has('ctrl'),
    meta: mods.has('meta') || mods.has('cmd'),
    alt: mods.has('alt') || mods.has('option'),
    shift: mods.has('shift'),
    key: key.toLowerCase(),
  };
}

/** 수식 키(Mod · Ctrl · Meta · Alt)가 있는 단축키인가. 없으면 글을 쓰는 중에는 걸리지 않는다. */
export function hasModifier(shortcut: string): boolean {
  const parsed = parseShortcut(shortcut);
  return !!parsed && (parsed.mod || parsed.ctrl || parsed.meta || parsed.alt);
}

type KeyLike = Pick<
  KeyboardEvent,
  'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'
>;

/** 키 입력이 단축키와 맞는가. */
export function matchesShortcut(event: KeyLike, shortcut: string): boolean {
  const parsed = parseShortcut(shortcut);
  if (!parsed) return false;
  if (event.key.toLowerCase() !== parsed.key) return false;

  const wantCtrl = parsed.ctrl;
  const wantMeta = parsed.meta;
  if (parsed.mod) {
    // Mod 는 Ctrl 이나 ⌘ 어느 쪽이든 받는다(OS 를 묻지 않는다).
    if (!event.ctrlKey && !event.metaKey) return false;
  } else {
    if (event.ctrlKey !== wantCtrl || event.metaKey !== wantMeta) return false;
  }
  if (event.altKey !== parsed.alt) return false;
  // 글자 · 숫자가 아닌 키(`?` · `[`)는 Shift 를 눌러야 나오기도 하므로 Shift 를 보지 않는다.
  const symbol = parsed.key.length === 1 && !/[a-z0-9]/.test(parsed.key);
  if (!symbol && event.shiftKey !== parsed.shift) return false;
  return true;
}

/** macOS 인가. 단축키를 ⌘ 로 보일지 정한다. */
export function isApplePlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
}

/** 단축키를 보일 글자로. macOS 는 `⌘⇧S`, 그 밖은 `Ctrl+Shift+S`. */
export function formatShortcut(shortcut: string, apple = isApplePlatform()): string {
  const parsed = parseShortcut(shortcut);
  if (!parsed) return shortcut;
  const key =
    parsed.key.length === 1 ? parsed.key.toUpperCase() : capitalize(parsed.key);
  if (apple) {
    return [
      parsed.ctrl && '⌃',
      parsed.alt && '⌥',
      parsed.shift && '⇧',
      (parsed.mod || parsed.meta) && '⌘',
      key,
    ]
      .filter(Boolean)
      .join('');
  }
  return [
    (parsed.mod || parsed.ctrl) && 'Ctrl',
    parsed.meta && 'Meta',
    parsed.alt && 'Alt',
    parsed.shift && 'Shift',
    key,
  ]
    .filter(Boolean)
    .join('+');
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** 키 입력에 맞는 첫 명령. 목록의 앞(편집기 명령)이 이긴다. 쓸 수 없는 명령은 건너뛴다. */
export function findCommandForKey(
  commands: readonly SubtitleEditorCommand[],
  event: KeyLike,
  typing: boolean
): SubtitleEditorCommand | null {
  for (const command of commands) {
    if (!command.shortcut || command.disabled) continue;
    if (typing && !hasModifier(command.shortcut)) continue;
    if (matchesShortcut(event, command.shortcut)) return command;
  }
  return null;
}

/** 키 입력의 대상이 글을 쓰는 칸인가. */
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  const tag = el.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    el.isContentEditable === true ||
    // jsdom 은 isContentEditable 을 모른다 — 글 상자(CodeMirror)의 속성을 직접 본다.
    !!el.closest?.('[contenteditable="true"]')
  );
}

/** 글자가 차례로 들어 있는가(`pp` → "Play/Pause"). */
function isSubsequence(needle: string, haystack: string): boolean {
  let at = 0;
  for (const char of haystack) {
    if (char === needle[at]) at++;
    if (at === needle.length) return true;
  }
  return needle.length === 0;
}

/**
 * 명령 찾기의 거르기. 이름이 글자로 시작하는 것, 이름의 낱말이 글자로 시작하는 것, 이름에 든 것, 묶음 · 찾을 말에 든 것,
 * 이름에 글자가 차례로 흩어진 것 순으로 늘어놓는다. 같은 순위는 원래 순서다. 글자가 비면 모두다.
 */
export function filterCommands<
  T extends Pick<EditorCommand, 'label' | 'group' | 'keywords'>,
>(
  commands: readonly T[],
  query: string,
  groupLabel: (group: string | undefined) => string = group => group ?? ''
): T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...commands];
  const ranked: {command: T; rank: number; index: number}[] = [];
  commands.forEach((command, index) => {
    const label = command.label.toLowerCase();
    const extra =
      `${groupLabel(command.group)} ${command.keywords ?? ''}`.toLowerCase();
    const rank = label.startsWith(needle)
      ? 0
      : label.split(/[\s/·:()-]+/).some(word => word.startsWith(needle))
        ? 1
        : label.includes(needle)
          ? 2
          : extra.includes(needle)
            ? 3
            : isSubsequence(needle, label.replace(/\s+/g, ''))
              ? 4
              : -1;
    if (rank >= 0) ranked.push({command, rank, index});
  });
  return ranked
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(entry => entry.command);
}
