import {useCallback, useSyncExternalStore} from 'react';

export type ColorScheme = 'light' | 'dark';

const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * `<html>` 의 테마. 편집기의 화면 토큰(`theme.css`)과 같은 규칙이다: `.dark` 면 어둡게, `.light` 면 밝게, 둘 다
 * 없으면 OS 설정을 따른다.
 */
function documentScheme(): ColorScheme {
  const root = document.documentElement;
  if (root.classList.contains('dark')) return 'dark';
  if (root.classList.contains('light')) return 'light';
  return typeof window.matchMedia === 'function' &&
    window.matchMedia(DARK_QUERY).matches
    ? 'dark'
    : 'light';
}

/**
 * 편집기 안의 부품(원문 편집기 등)이 쓸 밝기. host 가 `colorScheme` 을 주면 그것을, 주지 않으면 `<html>` 의 클래스와
 * OS 설정을 따라간다.
 */
export function useColorScheme(colorScheme?: ColorScheme): ColorScheme {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (colorScheme) return () => {};
      const observer = new MutationObserver(onChange);
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class'],
      });
      const list =
        typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : null;
      list?.addEventListener('change', onChange);
      return () => {
        observer.disconnect();
        list?.removeEventListener('change', onChange);
      };
    },
    [colorScheme]
  );
  const detected = useSyncExternalStore<ColorScheme>(
    subscribe,
    documentScheme,
    () => 'light'
  );
  return colorScheme ?? detected;
}
