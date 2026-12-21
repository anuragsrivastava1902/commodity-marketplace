import { z } from 'zod';

// The shape of prisma/seed-data/commodities.json. It is checked BEFORE anything is written,
// so a wrong file stops with a clear message and nothing is saved.

export class CommodityDataError extends Error {}

const text = z.string().trim().min(1);
const optionalText = z.string().trim().min(1).optional();

const optionSchema = z.object({
  value: z.string().regex(/^[a-z0-9_]+$/, 'must be lower case letters, digits and _'),
  label: text,
  labelHi: optionalText,
});

const attributeSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]+$/, 'must be lower case letters, digits and _'),
  name: text,
  nameHi: optionalText,
  type: z.enum(['NUMBER', 'CHOICE']),
  unitLabel: optionalText,
  isRequired: z.boolean().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  options: z.array(optionSchema).optional(),
});

const unitSchema = z.object({ name: text, nameHi: optionalText, symbol: text });

const commodityDataSchema = z.object({
  units: z.array(unitSchema),
  commodities: z.array(
    z.object({
      code: z.string().regex(/^[A-Z0-9_]+$/, 'must be capital letters, digits and _'),
      name: text,
      nameHi: optionalText,
      // The NAME of a unit in this file.
      unit: text,
      attributes: z.array(attributeSchema),
    }),
  ),
});

export type CommodityData = z.infer<typeof commodityDataSchema>;
export type AttributeData = z.infer<typeof attributeSchema>;

function duplicates(values: string[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const v of values.map((x) => x.toLowerCase())) (seen.has(v) ? dup : seen).add(v);
  return [...dup];
}

function checkAttribute(where: string, a: AttributeData): string[] {
  const problems: string[] = [];
  if (a.type === 'NUMBER') {
    if (a.options) problems.push(`${where}: a NUMBER attribute cannot have options`);
    if (a.min !== undefined && a.max !== undefined && a.min > a.max) {
      problems.push(`${where}: min is above max`);
    }
  } else {
    if (a.min !== undefined || a.max !== undefined) {
      problems.push(`${where}: a CHOICE attribute cannot have min or max`);
    }
    if (!a.options || a.options.length < 2) {
      problems.push(`${where}: a CHOICE attribute needs at least 2 options`);
    } else {
      const dup = duplicates(a.options.map((o) => o.value));
      if (dup.length) problems.push(`${where}: option values used twice: ${dup.join(', ')}`);
    }
  }
  return problems;
}

// Throws CommodityDataError with ALL problems, or returns the checked data.
export function parseCommodityData(raw: unknown): CommodityData {
  const parsed = commodityDataSchema.safeParse(raw);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `${i.path.join('.') || '(file)'}: ${i.message}`);
    throw new CommodityDataError(`The commodity file is not valid:\n- ${lines.join('\n- ')}`);
  }
  const data = parsed.data;
  const problems: string[] = [];

  const unitNames = data.units.map((u) => u.name);
  for (const d of duplicates(unitNames)) problems.push(`unit name used twice: ${d}`);
  for (const d of duplicates(data.units.map((u) => u.symbol))) {
    problems.push(`unit symbol used twice: ${d}`);
  }
  for (const d of duplicates(data.commodities.map((c) => c.code))) {
    problems.push(`commodity code used twice: ${d}`);
  }
  for (const d of duplicates(data.commodities.map((c) => c.name))) {
    problems.push(`commodity name used twice: ${d}`);
  }

  for (const c of data.commodities) {
    if (!unitNames.some((n) => n.toLowerCase() === c.unit.toLowerCase())) {
      problems.push(`${c.code}: the unit "${c.unit}" is not in the units list`);
    }
    for (const d of duplicates(c.attributes.map((a) => a.key))) {
      problems.push(`${c.code}: attribute key used twice: ${d}`);
    }
    for (const d of duplicates(c.attributes.map((a) => a.name))) {
      problems.push(`${c.code}: attribute name used twice: ${d}`);
    }
    for (const a of c.attributes) problems.push(...checkAttribute(`${c.code}.${a.key}`, a));
  }

  if (problems.length) {
    throw new CommodityDataError(`The commodity file is not valid:\n- ${problems.join('\n- ')}`);
  }
  return data;
}
