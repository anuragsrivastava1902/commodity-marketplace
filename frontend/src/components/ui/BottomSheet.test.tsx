import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BottomSheet } from './BottomSheet';

function Demo({ onClose = () => undefined }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open it</button>
      {open && (
        <BottomSheet
          title="Filters"
          onClose={() => {
            setOpen(false);
            onClose();
          }}
          actions={<button>Show results</button>}
        >
          <input aria-label="Name" />
        </BottomSheet>
      )}
    </>
  );
}

describe('BottomSheet (UI-S2)', () => {
  it('is a modal dialog with a title, and the focus goes inside', async () => {
    render(<Demo />);
    await userEvent.click(screen.getByRole('button', { name: 'Open it' }));

    const dialog = screen.getByRole('dialog', { name: 'Filters' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('is never taller than the screen, the content scrolls inside and the buttons stay in view', async () => {
    render(<Demo />);
    await userEvent.click(screen.getByRole('button', { name: 'Open it' }));

    expect(screen.getByRole('dialog')).toHaveClass('max-h-[90dvh]');
    expect(screen.getByTestId('sheet-body')).toHaveClass('overflow-y-auto');
    // The action buttons are outside the scrolling part.
    expect(screen.getByTestId('sheet-body').contains(screen.getByText('Show results'))).toBe(false);
  });

  it('keeps the focus inside with Tab and Shift+Tab', async () => {
    render(<Demo />);
    await userEvent.click(screen.getByRole('button', { name: 'Open it' }));
    const dialog = screen.getByRole('dialog');

    for (let i = 0; i < 6; i++) {
      await userEvent.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    for (let i = 0; i < 6; i++) {
      await userEvent.tab({ shift: true });
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });

  it('closes with Esc, with the close button and with a tap outside, and gives the focus back', async () => {
    const onClose = vi.fn();
    render(<Demo onClose={onClose} />);
    const opener = screen.getByRole('button', { name: 'Open it' });

    await userEvent.click(opener);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();

    await userEvent.click(opener);
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.click(opener);
    await userEvent.click(screen.getByRole('dialog').parentElement!);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
