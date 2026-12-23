// CORS_ORIGIN can hold one website address, or several separated by commas.
// Several are useful for a short time when the website moves to a new address.
// Each one must be only the address: https://name.com or http://localhost:5173
// (no path, no star, no space). A slash at the very end is removed, because a browser
// never sends one, and a wrong address would silently block the website.

const ORIGIN_PATTERN = /^https?:\/\/[^\s/*?#]+$/i;

export function parseCorsOrigins(text: string): { origins: string[]; error?: string } {
  const origins: string[] = [];
  for (const part of text.split(',')) {
    const item = part.trim().replace(/\/+$/, '');
    if (item === '') continue;
    if (!ORIGIN_PATTERN.test(item)) {
      return {
        origins: [],
        error: `"${item}" is not a website address. Use the form https://name.com (no path, no star). Separate several with commas.`,
      };
    }
    if (!origins.includes(item)) origins.push(item);
  }
  if (origins.length === 0) {
    return { origins: [], error: 'needs at least one website address' };
  }
  return { origins };
}
