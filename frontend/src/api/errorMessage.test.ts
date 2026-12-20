import { describe, expect, it } from 'vitest';
import i18n from '../i18n';
import { ApiError } from './client';
import { getErrorMessage } from './errorMessage';

describe('getErrorMessage', () => {
  it('shows the message for a known error code', () => {
    const error = new ApiError(404, 'NOT_FOUND', 'Route not found');

    expect(getErrorMessage(i18n.t, error)).toBe('We could not find this.');
  });

  it('shows the general message for an unknown code', () => {
    const error = new ApiError(418, 'SOMETHING_NEW', 'Teapot');

    expect(getErrorMessage(i18n.t, error)).toBe('Something went wrong. Please try again.');
  });

  it('shows the general message for any other kind of error', () => {
    expect(getErrorMessage(i18n.t, new Error('boom'))).toBe(
      'Something went wrong. Please try again.',
    );
  });

  it('uses the chosen language', async () => {
    await i18n.changeLanguage('hi');

    expect(getErrorMessage(i18n.t, new ApiError(0, 'NETWORK_ERROR', 'x'))).toContain('इंटरनेट');
  });
});
