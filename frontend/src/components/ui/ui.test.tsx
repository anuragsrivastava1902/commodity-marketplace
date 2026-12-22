import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';
import { ButtonLink } from './ButtonLink';
import { Card } from './Card';

describe('Button', () => {
  it('the main button is 48px high (min-h-12) so it is easy to tap', () => {
    render(<Button>Save</Button>);

    expect(screen.getByRole('button', { name: 'Save' })).toHaveClass('min-h-12');
  });

  it('is a plain button (does not submit a form by accident)', () => {
    render(<Button>Save</Button>);

    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('type', 'button');
  });

  it('calls onClick, but not when disabled', async () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Save</Button>);

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button onClick={onClick} disabled>
        Save
      </Button>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('ButtonLink', () => {
  it('is a link that looks like a button', () => {
    render(
      <MemoryRouter>
        <ButtonLink to="/marketplace">Go</ButtonLink>
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: 'Go' });
    expect(link).toHaveAttribute('href', '/marketplace');
    expect(link).toHaveClass('min-h-12');
  });
});

describe('Card', () => {
  it('shows what is inside it', () => {
    render(<Card>Inside</Card>);

    expect(screen.getByText('Inside')).toBeInTheDocument();
  });
});

describe('the soft button and the main button size (UI-S2)', () => {
  it('has a soft variant that is still at least 44px high', () => {
    render(<Button variant="soft">View</Button>);

    const button = screen.getByRole('button', { name: 'View' });
    expect(button).toHaveClass('min-h-11', 'bg-primary-100');
  });
});

describe('button sizes (UI-S5)', () => {
  it('the secondary button is at least 44px high', () => {
    render(<Button variant="secondary">Back</Button>);

    expect(screen.getByRole('button', { name: 'Back' })).toHaveClass('min-h-11');
  });

  it('every box where a person types has the stronger border (edge), not the card line', async () => {
    const files = import.meta.glob(['../**/*.tsx', '!../**/*.test.tsx'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    expect(Object.keys(files).length).toBeGreaterThan(20);
    const bad = Object.entries(files)
      .filter(([, source]) => /'border-danger' : 'border-line'/.test(String(source)))
      .map(([name]) => name);
    expect(bad).toEqual([]);
  });
});
