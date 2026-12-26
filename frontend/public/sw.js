// The service worker of the push alerts (Step 3B). It does only two things:
//   1. when an alert arrives, it SHOWS it;
//   2. when the person taps the alert, it opens (or focuses) our website at the right page.
// It keeps no cache and does not touch any request, so it cannot break the website. It is installed
// only when a person turns alerts on.

// The address in an alert must be a page of OUR OWN website (a path like /enquiries/123).
function safePath(value) {
  if (typeof value !== 'string') return '/';
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/';
  return value;
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  // A bad or empty message still shows an alert (see below), so a parse problem gives {}.
  const parsed = (() => {
    try {
      return event.data ? event.data.json() : {};
    } catch {
      return {};
    }
  })();
  const data = parsed && typeof parsed === 'object' ? parsed : {};
  // The browser requires that every push shows an alert, so one is always shown.
  const title =
    typeof data.title === 'string' && data.title ? data.title : 'Village Commodity Marketplace';
  const options = {
    body: typeof data.body === 'string' ? data.body : '',
    data: { path: safePath(data.url) },
  };
  if (typeof data.tag === 'string' && data.tag) options.tag = data.tag;
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = safePath(event.notification.data && event.notification.data.path);
  const target = new URL(path, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
      for (const client of windows) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        try {
          await client.navigate(target);
        } catch {
          // A page we cannot move: open a new one below.
          continue;
        }
        return client.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});
