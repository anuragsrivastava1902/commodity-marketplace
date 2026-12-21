// Where to go after login or register. The protected pages (Step 1.1 - S8) send the wanted
// address as `location.state.from`. We only accept an address inside our own website.
export function safeReturnPath(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from;
  if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')) return from;
  return '/';
}
