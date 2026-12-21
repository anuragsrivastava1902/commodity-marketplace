// Where to go after login or register. The protected pages send the wanted address as
// `location.state.from`. We only accept an address inside our own website.
export function safeReturnPath(state: unknown, fallback = '/'): string {
  const from = (state as { from?: unknown } | null)?.from;
  if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')) return from;
  return fallback;
}
