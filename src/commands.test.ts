import {describe, expect, it, vi} from 'vitest';

import {
  findCommandForKey,
  formatShortcut,
  hasModifier,
  isTypingTarget,
  matchesShortcut,
} from '@/commands';

const key = (k: string, mods: Partial<KeyboardEvent> = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});

describe('matchesShortcut', () => {
  it('takes Ctrl or Command for Mod', () => {
    expect(matchesShortcut(key('s', {ctrlKey: true}), 'Mod+S')).toBe(true);
    expect(matchesShortcut(key('s', {metaKey: true}), 'Mod+S')).toBe(true);
    expect(matchesShortcut(key('s'), 'Mod+S')).toBe(false);
  });

  it('tells Shift apart for letters', () => {
    expect(matchesShortcut(key('Z', {ctrlKey: true, shiftKey: true}), 'Mod+Z')).toBe(
      false
    );
    expect(
      matchesShortcut(key('Z', {ctrlKey: true, shiftKey: true}), 'Mod+Shift+Z')
    ).toBe(true);
  });

  it('ignores Shift for symbols that need it', () => {
    expect(matchesShortcut(key('?', {shiftKey: true}), '?')).toBe(true);
    expect(matchesShortcut(key('?', {ctrlKey: true}), '?')).toBe(false);
  });

  it('reads Alt and the plus key', () => {
    expect(matchesShortcut(key('n', {altKey: true}), 'Alt+N')).toBe(true);
    expect(matchesShortcut(key('+', {ctrlKey: true}), 'Mod++')).toBe(true);
  });

  it('keeps an exact Ctrl apart from Command', () => {
    expect(matchesShortcut(key('k', {metaKey: true}), 'Ctrl+K')).toBe(false);
    expect(matchesShortcut(key('k', {ctrlKey: true}), 'Ctrl+K')).toBe(true);
  });
});

describe('formatShortcut', () => {
  it('spells Mod as Ctrl off Apple and ⌘ on it', () => {
    expect(formatShortcut('Mod+Shift+Z', false)).toBe('Ctrl+Shift+Z');
    expect(formatShortcut('Mod+Shift+Z', true)).toBe('⇧⌘Z');
    expect(formatShortcut('?', false)).toBe('?');
    expect(formatShortcut('Alt+arrowdown', false)).toBe('Alt+Arrowdown');
  });
});

describe('findCommandForKey', () => {
  const editor = {id: 'save', label: 'Save', shortcut: 'Mod+S', run: vi.fn()};
  const host = {id: 'export', label: 'Export', shortcut: 'Mod+S', run: vi.fn()};
  const help = {id: 'help', label: 'Help', shortcut: '?', run: vi.fn()};

  it('lets the earlier command win', () => {
    expect(findCommandForKey([editor, host], key('s', {ctrlKey: true}), false)).toBe(
      editor
    );
  });

  it('skips disabled commands', () => {
    expect(
      findCommandForKey(
        [{...editor, disabled: true}, host],
        key('s', {ctrlKey: true}),
        false
      )
    ).toBe(host);
  });

  it('leaves bare keys alone while typing', () => {
    expect(findCommandForKey([help], key('?', {shiftKey: true}), true)).toBeNull();
    expect(findCommandForKey([help], key('?', {shiftKey: true}), false)).toBe(help);
    expect(hasModifier('?')).toBe(false);
    expect(hasModifier('Mod+S')).toBe(true);
  });
});

describe('isTypingTarget', () => {
  it('knows text fields and editable content', () => {
    expect(isTypingTarget(document.createElement('input'))).toBe(true);
    expect(isTypingTarget(document.createElement('textarea'))).toBe(true);
    expect(isTypingTarget(document.createElement('button'))).toBe(false);
    expect(isTypingTarget(window)).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});
