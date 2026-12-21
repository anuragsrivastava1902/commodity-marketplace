// ONE-TIME converter: reads the Ayodhya gram panchayat PDF and writes
// prisma/seed-data/locations.json.
//
// Run it with:  npm run convert:ayodhya [path-to-pdf]
// It needs the free tool "pdftotext" (package poppler-utils). It is not needed to run the app.
//
// It keeps ONLY the block name and the gram panchayat name. The PDF also has names and mobile
// numbers of people (pradhan, secretary). Those are never copied.
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { changedBeyondCase, cleanPlaceName, nameKey } from '../src/modules/locations/cleanName';
import { assertValidTree, type LocationTree } from '../src/modules/locations/locationTree';

const DEFAULT_PDF = path.join(__dirname, '../private-data/ayodhya-panchayats.pdf');
const OUTPUT = path.join(__dirname, '../prisma/seed-data/locations.json');

// What the checked file contains. If the numbers are different, the converter stops.
const EXPECTED_BLOCKS: Record<string, number> = {
  Rudauli: 97,
  Tarun: 97,
  Masodha: 84,
  'Maya Bazar': 83,
  Milkipur: 78,
  Amaniganj: 76,
  Bikapur: 75,
  'Pura Bazar': 68,
  Sohawal: 62,
  Haringatanganj: 60,
  Mawai: 55,
};
const EXPECTED_TOTAL = 835;

// Hindi names of the upper levels. Written by hand, to be checked by a Hindi speaker.
// The gram panchayats get NO Hindi name (we do not machine-translate village names).
const HINDI: Record<string, string> = {
  'Uttar Pradesh': 'उत्तर प्रदेश',
  Ayodhya: 'अयोध्या',
  Rudauli: 'रुदौली',
  Tarun: 'तारुन',
  Masodha: 'मसौधा',
  'Maya Bazar': 'माया बाज़ार',
  Milkipur: 'मिल्कीपुर',
  Amaniganj: 'अमानीगंज',
  Bikapur: 'बीकापुर',
  'Pura Bazar': 'पूरा बाज़ार',
  Sohawal: 'सोहावल',
  Haringatanganj: 'हरिंगटनगंज',
  Mawai: 'मवई',
};

// A row starts with the serial number, then the district, block and gram panchayat. The columns
// are separated by 2 or more spaces in the text made by pdftotext -layout.
const ROW = /^\s*(\d+)\s{2,}(\S.*?)\s{2,}(\S.*?)\s{2,}(\S.*?)\s{2,}/;

interface Row {
  serial: number;
  district: string;
  block: string;
  village: string;
}

function readRows(pdfPath: string): Row[] {
  const text = execFileSync('pdftotext', ['-layout', pdfPath, '-'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const rows: Row[] = [];
  for (const line of text.split('\n')) {
    const match = ROW.exec(line);
    if (!match) continue;
    rows.push({
      serial: Number(match[1]),
      district: match[2]!.trim(),
      block: match[3]!.trim(),
      village: match[4]!.trim(),
    });
  }
  return rows;
}

function main() {
  const pdfPath = process.argv[2] ?? DEFAULT_PDF;
  if (!existsSync(pdfPath)) throw new Error(`The PDF was not found: ${pdfPath}`);

  const rows = readRows(pdfPath);
  const errors: string[] = [];

  // Serial numbers: 1..N with no gap and no repeat.
  const serials = rows.map((r) => r.serial);
  if (new Set(serials).size !== rows.length) errors.push('Some serial numbers are repeated.');
  for (let i = 1; i <= Math.max(...serials, 0); i++) {
    if (!serials.includes(i)) errors.push(`Serial number ${i} is missing.`);
  }

  // The district must be Ayodhya in every row.
  const districts = new Set(rows.map((r) => cleanPlaceName(r.district)));
  if (districts.size !== 1 || !districts.has('Ayodhya')) {
    errors.push(`Expected the district Ayodhya only, found: ${[...districts].join(', ')}`);
  }

  const blocks = new Map<string, { raw: string; clean: string }[]>();
  const shortNames: string[] = [];
  const changed: string[] = [];
  let emptyNames = 0;

  for (const row of rows) {
    const block = cleanPlaceName(row.block);
    const village = cleanPlaceName(row.village);
    if (!block || !village) {
      emptyNames += 1;
      continue;
    }
    if (changedBeyondCase(row.village, village)) {
      changed.push(`  ${block}: "${row.village}" -> "${village}"`);
    }
    if (village.length <= 3) shortNames.push(`  ${block}: "${row.village}" -> "${village}"`);
    const list = blocks.get(block) ?? [];
    list.push({ raw: row.village, clean: village });
    blocks.set(block, list);
  }
  if (emptyNames > 0) errors.push(`${emptyNames} row(s) have an empty block or name.`);

  // Duplicates under one block, also after cleaning (letter case and spaces ignored).
  for (const [block, list] of blocks) {
    const seen = new Map<string, string>();
    for (const item of list) {
      const key = nameKey(item.clean);
      if (seen.has(key)) errors.push(`${block}: "${item.clean}" is written twice.`);
      seen.set(key, item.clean);
    }
  }

  // The numbers must be what we checked.
  const counts = Object.fromEntries([...blocks].map(([b, l]) => [b, l.length]));
  if (rows.length !== EXPECTED_TOTAL) {
    errors.push(`Expected ${EXPECTED_TOTAL} gram panchayats, found ${rows.length}.`);
  }
  for (const key of new Set([...Object.keys(EXPECTED_BLOCKS), ...Object.keys(counts)])) {
    if (counts[key] !== EXPECTED_BLOCKS[key]) {
      errors.push(
        `Block ${key}: expected ${EXPECTED_BLOCKS[key] ?? 'none'}, found ${counts[key] ?? 'none'}.`,
      );
    }
  }

  // ---- The report ----
  console.log(`Rows read: ${rows.length}`);
  console.log(`Blocks: ${blocks.size}`);
  for (const [block, list] of [...blocks].sort((a, b) => b[1].length - a[1].length)) {
    console.log(`  ${block}: ${list.length}`);
  }
  console.log(`\nVery short names (3 letters or less), to be confirmed by the owner:`);
  console.log(shortNames.join('\n') || '  none');
  console.log(`\nNames changed by the cleaning beyond the letter case (${changed.length}):`);
  console.log(changed.join('\n') || '  none');

  if (errors.length > 0) {
    console.error(`\nPROBLEMS (nothing was written):\n${errors.map((e) => `  ${e}`).join('\n')}`);
    process.exitCode = 1;
    return;
  }

  const tree: LocationTree = {
    _source:
      'Panchayati Raj Department, Government of Uttar Pradesh: "Gram Panchayat level details" ' +
      'for Ayodhya district (printed page, 21 December 2026). Only the block and gram panchayat ' +
      'names are used. The licence has not been checked yet. The names of the gram panchayats ' +
      'are English only (no Hindi names in the source). Letter case was made the same; the ' +
      'spelling was kept.',
    states: [
      {
        name: 'Uttar Pradesh',
        nameHi: HINDI['Uttar Pradesh']!,
        districts: [
          {
            name: 'Ayodhya',
            nameHi: HINDI.Ayodhya!,
            blocks: [...blocks]
              .sort((a, b) => a[0].localeCompare(b[0]))
              .map(([name, list]) => ({
                name,
                nameHi: HINDI[name] ?? null,
                villages: list
                  .map((v) => ({ name: v.clean }))
                  .sort((a, b) => a.name.localeCompare(b.name)),
              })),
          },
        ],
      },
    ],
  };

  assertValidTree(tree);
  const missingHindi = tree.states[0]!.districts[0]!.blocks.filter((b) => !b.nameHi);
  if (missingHindi.length > 0) throw new Error('A block has no Hindi name in the list above.');

  writeFileSync(OUTPUT, `${JSON.stringify(tree, null, 2)}\n`, 'utf8');
  console.log(
    `\nWritten: ${path.relative(process.cwd(), OUTPUT)} (${rows.length + blocks.size + 2} places)`,
  );
}

main();
