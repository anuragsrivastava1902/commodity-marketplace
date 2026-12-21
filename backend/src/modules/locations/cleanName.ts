// Cleaning of place names that come from a source file. Plain functions, no database.
// The spelling is NEVER changed: the English names are written from Hindi in many ways and we
// cannot know the official one.

// Letters, the signs that belong to Hindi letters (\p{M}) and numbers are kept.
const EDGE_SIGNS = /^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu;

// "  KEVLAAPUR / " -> "Kevlaapur", "RAM  SARANDASPUR" -> "Ram Sarandaspur", "vakauli" -> "Vakauli"
export function cleanPlaceName(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .trim()
    .replace(EDGE_SIGNS, '')
    .split(' ')
    .map(titleCaseWord)
    .join(' ');
}

// First letter big, the rest small. A word with a dash or a dot inside keeps its parts clean.
function titleCaseWord(word: string): string {
  return word.replace(/\p{L}[\p{L}\p{M}]*/gu, (part) => {
    const [first = '', ...rest] = [...part];
    return first.toUpperCase() + rest.join('').toLowerCase();
  });
}

// The same name written in another letter case or with other spaces. Used to find duplicates.
export function nameKey(name: string): string {
  return name.replace(/\s+/g, ' ').trim().toLowerCase();
}

// True when cleaning changed more than only the letter case (spaces or signs were removed).
// These changes are shown to the owner in the converter report.
export function changedBeyondCase(raw: string, cleaned: string): boolean {
  return raw.toLowerCase() !== cleaned.toLowerCase();
}
