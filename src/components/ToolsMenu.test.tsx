import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import ToolsMenu from '@/components/ToolsMenu';

describe('ToolsMenu', () => {
  it('shows the tools with their shortcuts and runs one', async () => {
    const run = vi.fn();
    render(
      <ToolsMenu
        tools={[
          {id: 'replace', label: 'Find and replace', shortcut: 'Mod+H', run},
          {id: 'raw', label: 'Edit ASS source', run: vi.fn()},
        ]}
      />
    );
    await userEvent.click(screen.getByTestId('subtitle-tools'));
    expect(await screen.findByTestId('tools-replace')).toHaveTextContent('Ctrl+H');
    await userEvent.click(screen.getByTestId('tools-replace'));
    expect(run).toHaveBeenCalled();
  });

  it('groups host commands under their group name', async () => {
    render(
      <ToolsMenu
        tools={[]}
        hostCommands={[
          {id: 'a', label: 'Export SRT', group: 'Export', run: vi.fn()},
          {id: 'b', label: 'Help', run: vi.fn()},
          {id: 'c', label: 'Export VTT', group: 'Export', run: vi.fn()},
        ]}
      />
    );
    await userEvent.click(screen.getByTestId('subtitle-tools'));
    const items = await screen.findAllByRole('menuitem');
    expect(items.map(item => item.textContent)).toEqual([
      'Export SRT',
      'Export VTT',
      'Help',
    ]);
    expect(screen.getByText('Export')).toBeInTheDocument();
  });

  it('greys out a disabled command', async () => {
    render(<ToolsMenu tools={[{id: 'x', label: 'X', disabled: true, run: vi.fn()}]} />);
    await userEvent.click(screen.getByTestId('subtitle-tools'));
    expect(await screen.findByTestId('tools-x')).toHaveAttribute('data-disabled');
  });
});
