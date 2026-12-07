import {act, renderHook} from '@testing-library/react';
import {afterEach, describe, expect, it} from 'vitest';

import {useColorScheme} from '@/hooks/useColorScheme';

afterEach(() => {
  document.documentElement.classList.remove('dark', 'light');
});

describe('useColorScheme', () => {
  it('uses the scheme the host passes', () => {
    document.documentElement.classList.add('dark');
    const {result} = renderHook(() => useColorScheme('light'));
    expect(result.current).toBe('light');
  });

  it('follows the dark class on <html> when the host passes nothing', async () => {
    const {result} = renderHook(() => useColorScheme());
    expect(result.current).toBe('light');
    await act(async () => {
      document.documentElement.classList.add('dark');
      // MutationObserver 는 마이크로태스크로 알린다.
      await Promise.resolve();
    });
    expect(result.current).toBe('dark');
  });
});
