import {render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import ShortcutsDialog from '@/components/ShortcutsDialog';

describe('ShortcutsDialog', () => {
  it('spells command shortcuts for the OS and keeps hints as written', () => {
    render(
      <ShortcutsDialog
        open
        onOpenChange={vi.fn()}
        sections={[
          {title: 'Editing', items: [{keys: 'Mod+Shift+Z', label: 'Redo'}]},
          {title: 'Playback', items: [{keys: 'Space / K', label: 'Play'}]},
          {title: 'Empty', items: []},
        ]}
      />
    );
    expect(screen.getByText('Ctrl+Shift+Z')).toBeInTheDocument();
    expect(screen.getByText('Space / K')).toBeInTheDocument();
    // 빈 묶음은 그리지 않는다.
    expect(screen.queryByText('Empty')).not.toBeInTheDocument();
  });
});
