import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';
import { ButtonLink } from './ButtonLink';
import { Card } from './Card';

describe('Button', () => {
  it('is at least 44px high (min-h-11) so it is easy to tap', () => {
    render(<Button>Save</Button>);

    expect(screen.getByRole('button', { name: 'Save' })).toHaveClass('min-h-11');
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
    expect(link).toHaveClass('min-h-11');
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
