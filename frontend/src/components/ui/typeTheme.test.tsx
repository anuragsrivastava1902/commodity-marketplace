import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import i18n from '../../i18n';
import { CommodityIcon } from './icons';
import { TypeTag, postTypeOf } from './typeTheme';

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('the look of the two kinds of post (UI-S16)', () => {
  it('stock has a round green icon and requirement a square amber one', () => {
    const { container } = render(
      <>
        <CommodityIcon code="MILK" />
        <CommodityIcon code="WHEAT" type="requirement" />
      </>,
    );
    const [stock, wanted] = Array.from(container.querySelectorAll('span'));

    expect(stock).toHaveClass('rounded-full', 'bg-primary-100', 'text-primary-700');
    expect(wanted).toHaveClass('rounded-lg', 'bg-accent-soft', 'text-accent-ink');
    expect(wanted).not.toHaveClass('rounded-full');
  });

  it('the label is always a word and a mark, never colour alone', () => {
    render(
      <>
        <TypeTag type="stock" />
        <TypeTag type="requirement" />
      </>,
    );

    const stock = screen.getByText('For sale');
    const wanted = screen.getByText('Wanted');
    expect(stock).toHaveClass('text-primary-700');
    expect(wanted).toHaveClass('text-accent-ink');
    // The mark is round for stock and square for a requirement, and has no text of its own.
    expect(stock.querySelector('span')).toHaveClass('rounded-full');
    expect(wanted.querySelector('span')).toHaveClass('rounded-sm');
    expect(stock.querySelector('span')).toHaveAttribute('aria-hidden', 'true');
  });

  it('is in Hindi too', async () => {
    await i18n.changeLanguage('hi');
    render(
      <>
        <TypeTag type="stock" />
        <TypeTag type="requirement" />
      </>,
    );

    expect(screen.getByText('बिक्री के लिए')).toBeInTheDocument();
    expect(screen.getByText('चाहिए')).toBeInTheDocument();
  });

  it('turns the kind of an enquiry into the kind of a post', () => {
    expect(postTypeOf('SUPPLY')).toBe('stock');
    expect(postTypeOf('REQUIREMENT')).toBe('requirement');
  });

  it('each known commodity has its own icon, the same names share one, an unknown code gets grain', () => {
    const svg = (code: string) => {
      const { container, unmount } = render(<CommodityIcon code={code} />);
      const html = container.querySelector('svg')!.innerHTML;
      unmount();
      return html;
    };
    const known = [
      'MILK',
      'WHEAT',
      'GARLIC',
      'POTATO',
      'MUSTARD',
      'RICE',
      'MAKKA',
      'CHANA',
      'DAAL',
      'GHEE',
      'JAGGERY',
    ];
    // Eleven commodities, eleven different drawings.
    expect(new Set(known.map(svg)).size).toBe(known.length);
    // Other common names, and any letter case, give the same icon.
    expect(svg('maize')).toBe(svg('MAKKA'));
    expect(svg('CORN')).toBe(svg('MAKKA'));
    expect(svg('dal')).toBe(svg('DAAL'));
    expect(svg('garlic')).toBe(svg('GARLIC'));
    // A commodity the admin adds later (no icon yet) shows the grain icon.
    expect(svg('SOMETHING_NEW')).toBe(svg('WHEAT'));
  });
});
