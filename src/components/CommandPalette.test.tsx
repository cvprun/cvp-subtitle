import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import type {EditorCommand} from '@/commands';
import CommandPalette from '@/components/CommandPalette';

function commands() {
  const runs = {
    save: vi.fn(),
    shift: vi.fn(),
    delete: vi.fn(),
    help: vi.fn(),
  };
  const list: EditorCommand[] = [
    {
      id: 'save',
      label: 'Save',
      group: 'file',
      shortcut: 'Mod+S',
      source: 'editor',
      run: runs.save,
    },
    {
      id: 'shift',
      label: 'Shift times',
      group: 'tools',
      source: 'editor',
      run: runs.shift,
    },
    {
      id: 'delete',
      label: 'Delete cue',
      group: 'cue',
      source: 'editor',
      disabled: true,
      run: runs.delete,
    },
    {id: 'help', label: 'Help', group: 'Support', source: 'host', run: runs.help},
  ];
  return {runs, list};
}

function renderPalette(onOpenChange = vi.fn()) {
  const {runs, list} = commands();
  render(
    <CommandPalette
      open
      onOpenChange={onOpenChange}
      commands={list}
      groupLabels={{file: '파일', tools: '도구', cue: '자막'}}
    />
  );
  return {runs, onOpenChange};
}

function options() {
  return screen.getAllByRole('option');
}

describe('CommandPalette', () => {
  it('lists every command with its group and shortcut', () => {
    renderPalette();
    expect(options().map(option => option.dataset.testid)).toEqual([
      'palette-save',
      'palette-shift',
      'palette-delete',
      'palette-help',
    ]);
    expect(screen.getByTestId('palette-save')).toHaveTextContent('파일');
    expect(screen.getByTestId('palette-save')).toHaveTextContent('Ctrl+S');
    // host 의 묶음은 이름 그대로다.
    expect(screen.getByTestId('palette-help')).toHaveTextContent('Support');
    expect(screen.getByTestId('palette-delete')).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(screen.getByTestId('command-palette-input')).toHaveFocus();
  });

  it('filters by name and runs the first match with Enter after closing', async () => {
    const {runs, onOpenChange} = renderPalette();
    await userEvent.type(screen.getByTestId('command-palette-input'), 'shi{Enter}');
    expect(options()).toHaveLength(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await waitFor(() => expect(runs.shift).toHaveBeenCalled());
  });

  it('finds by group name', async () => {
    renderPalette();
    await userEvent.type(screen.getByTestId('command-palette-input'), '도구');
    expect(options().map(option => option.dataset.testid)).toEqual(['palette-shift']);
  });

  it('moves with the arrows, wrapping around', async () => {
    const {runs} = renderPalette();
    const input = screen.getByTestId('command-palette-input');
    await userEvent.type(input, '{ArrowUp}');
    expect(screen.getByTestId('palette-help')).toHaveAttribute('aria-selected', 'true');
    expect(input).toHaveAttribute(
      'aria-activedescendant',
      screen.getByTestId('palette-help').id
    );
    await userEvent.type(input, '{ArrowDown}{ArrowDown}{Enter}');
    await waitFor(() => expect(runs.shift).toHaveBeenCalled());
  });

  it('does not run a command that cannot run now', async () => {
    const {runs, onOpenChange} = renderPalette();
    await userEvent.click(screen.getByTestId('palette-delete'));
    await userEvent.type(screen.getByTestId('command-palette-input'), 'delete{Enter}');
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(runs.delete).not.toHaveBeenCalled();
  });

  it('runs a command when clicked', async () => {
    const {runs} = renderPalette();
    await userEvent.click(screen.getByTestId('palette-help'));
    await waitFor(() => expect(runs.help).toHaveBeenCalled());
  });

  it('says when nothing matches', async () => {
    renderPalette();
    await userEvent.type(screen.getByTestId('command-palette-input'), 'zzz');
    expect(screen.getByTestId('command-palette-empty')).toBeInTheDocument();
  });

  it('closes with Escape', async () => {
    const {onOpenChange} = renderPalette();
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
