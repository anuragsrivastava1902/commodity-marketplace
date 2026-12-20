import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { errorResponse, HEALTH_DATA, mockFetch, okResponse, renderApp } from '../test/helpers';

describe('Home page', () => {
  it('shows the heading and a link to the marketplace', () => {
    mockFetch(okResponse(HEALTH_DATA));
    renderApp('/');

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Village Commodity Marketplace',
    );
    expect(screen.getByRole('link', { name: 'Browse the marketplace' })).toHaveAttribute(
      'href',
      '/marketplace',
    );
  });

  it('shows "Checking..." first and then that the service is working', async () => {
    mockFetch(okResponse(HEALTH_DATA));
    renderApp('/');

    expect(screen.getByText('Checking...')).toBeInTheDocument();
    expect(await screen.findByText('The service is working')).toBeInTheDocument();
    expect(screen.getByText('Environment: development')).toBeInTheDocument();
  });

  it('shows a translated message and a Try again button when the API cannot be reached', async () => {
    mockFetch(new TypeError('Failed to fetch'));
    renderApp('/');

    expect(
      await screen.findByText(
        'Cannot connect to the service. Please check your internet and try again.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('shows the message for the error code the API sends', async () => {
    mockFetch(errorResponse(500, 'INTERNAL_ERROR'));
    renderApp('/');

    expect(
      await screen.findByText('Something went wrong. Please try again later.'),
    ).toBeInTheDocument();
  });

  it('asks the API again when Try again is pressed', async () => {
    const fake = mockFetch(new TypeError('Failed to fetch'), okResponse(HEALTH_DATA));
    renderApp('/');

    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('The service is working')).toBeInTheDocument();
    expect(fake).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('shows the status in Hindi when Hindi is chosen', async () => {
    mockFetch(okResponse(HEALTH_DATA));
    renderApp('/');

    await userEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));

    expect(await screen.findByText('सेवा चल रही है')).toBeInTheDocument();
  });
});
