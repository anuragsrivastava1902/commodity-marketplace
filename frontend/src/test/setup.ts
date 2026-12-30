import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { setAuthToken, setRetryConfig, setUnauthorizedHandler } from '../api/client';
import i18n from '../i18n';

// Every test starts in English, logged out, with a clean page.
beforeEach(async () => {
  // jsdom has no scrolling. Pages that scroll to the top use this fake.
  window.scrollTo = vi.fn();
  // No automatic second tries in tests (the client tests turn them on when they need them).
  setRetryConfig({ attempts: 1, delayMs: 0 });
  localStorage.clear();
  await i18n.changeLanguage('en');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setAuthToken(null);
  setUnauthorizedHandler(null);
});
