import { describe, expect, it } from 'vitest';
import { checkListingValues, type AttributeRule } from './listingValues';

const fat: AttributeRule = {
  id: 'fat-id',
  key: 'fat_percent',
  type: 'NUMBER',
  isRequired: true,
  min: 0,
  max: 15,
  options: null,
};
const moisture: AttributeRule = {
  ...fat,
  id: 'moist-id',
  key: 'moisture',
  isRequired: false,
  min: null,
  max: null,
};
const kind: AttributeRule = {
  id: 'kind-id',
  key: 'milk_type',
  type: 'CHOICE',
  isRequired: false,
  min: null,
  max: null,
  options: [{ value: 'cow' }, { value: 'buffalo' }],
};
const RULES = [fat, moisture, kind];

const problems = (inputs: Array<{ key: string; value: unknown }>, rules = RULES) => {
  const result = checkListingValues(rules, inputs);
  return result.ok ? [] : result.problems;
};

describe('checkListingValues: good values', () => {
  it('returns clean values for a number and a choice, with the attribute ids', () => {
    const result = checkListingValues(RULES, [
      { key: 'fat_percent', value: 4.5 },
      { key: 'milk_type', value: 'cow' },
    ]);

    expect(result).toEqual({
      ok: true,
      values: [
        { attributeId: 'fat-id', key: 'fat_percent', numberValue: 4.5, choiceValue: null },
        { attributeId: 'kind-id', key: 'milk_type', numberValue: null, choiceValue: 'cow' },
      ],
    });
  });

  it('accepts exactly the minimum and exactly the maximum', () => {
    expect(problems([{ key: 'fat_percent', value: 0 }])).toEqual([]);
    expect(problems([{ key: 'fat_percent', value: 15 }])).toEqual([]);
  });

  it('accepts 4 decimals, a negative number when there is no minimum, and no range at all', () => {
    expect(problems([{ key: 'fat_percent', value: 0.1235 }])).toEqual([]);
    expect(
      problems([
        { key: 'fat_percent', value: 1 },
        { key: 'moisture', value: -3.5 },
      ]),
    ).toEqual([]);
  });

  it('leaves out optional attributes that are not given, or are null or undefined', () => {
    const result = checkListingValues(RULES, [
      { key: 'fat_percent', value: 3 },
      { key: 'moisture', value: null },
      { key: 'milk_type', value: undefined },
    ]);

    expect(result).toMatchObject({ ok: true });
    expect(result.ok && result.values.map((v) => v.key)).toEqual(['fat_percent']);
  });

  it('accepts no values at all when nothing is required', () => {
    expect(checkListingValues([moisture, kind], [])).toEqual({ ok: true, values: [] });
  });
});

describe('checkListingValues: numbers', () => {
  it('refuses a value a hair below the minimum and a hair above the maximum', () => {
    expect(problems([{ key: 'fat_percent', value: -0.0001 }])).toEqual([
      { field: 'attributes.fat_percent', code: 'TOO_LOW' },
    ]);
    expect(problems([{ key: 'fat_percent', value: 15.0001 }])).toEqual([
      { field: 'attributes.fat_percent', code: 'TOO_HIGH' },
    ]);
  });

  it('refuses more than 4 decimals', () => {
    expect(problems([{ key: 'fat_percent', value: 4.12345 }])).toEqual([
      { field: 'attributes.fat_percent', code: 'TOO_MANY_DECIMALS' },
    ]);
  });

  it.each([['4.5'], [true], [{}], [[]], [NaN], [Infinity]])(
    'refuses %j as a number (INVALID)',
    (value) => {
      expect(problems([{ key: 'fat_percent', value }])).toEqual([
        { field: 'attributes.fat_percent', code: 'INVALID' },
      ]);
    },
  );

  it('refuses a huge number even without a range', () => {
    expect(
      problems([
        { key: 'fat_percent', value: 1 },
        { key: 'moisture', value: 1e10 },
      ]),
    ).toEqual([{ field: 'attributes.moisture', code: 'TOO_HIGH' }]);
  });
});

describe('checkListingValues: choices', () => {
  it('refuses a value that is not one of the options, and values that are not text', () => {
    for (const value of ['goat', 'COW', '', 5, true]) {
      expect(
        problems([
          { key: 'fat_percent', value: 1 },
          { key: 'milk_type', value },
        ]),
      ).toEqual([{ field: 'attributes.milk_type', code: 'INVALID_CHOICE' }]);
    }
  });

  it('refuses any choice when the attribute has no options', () => {
    const empty = { ...kind, options: null };

    expect(problems([{ key: 'milk_type', value: 'cow' }], [empty])).toEqual([
      { field: 'attributes.milk_type', code: 'INVALID_CHOICE' },
    ]);
  });
});

describe('checkListingValues: required, unknown and duplicate attributes', () => {
  it('asks for a required attribute that is missing, null or undefined', () => {
    const expected = [{ field: 'attributes.fat_percent', code: 'REQUIRED' }];

    expect(problems([])).toEqual(expected);
    expect(problems([{ key: 'fat_percent', value: null }])).toEqual(expected);
    expect(problems([{ key: 'fat_percent', value: undefined }])).toEqual(expected);
  });

  it('refuses an unknown attribute, and one that is switched off (it is not in the rules)', () => {
    expect(
      problems([
        { key: 'fat_percent', value: 1 },
        { key: 'snf_percent', value: 8 },
      ]),
    ).toEqual([{ field: 'attributes.snf_percent', code: 'ATTRIBUTE_NOT_ALLOWED' }]);
  });

  it('refuses the same attribute twice (DUPLICATE) and does not repeat other problems for it', () => {
    expect(
      problems([
        { key: 'fat_percent', value: 4 },
        { key: 'fat_percent', value: 5 },
      ]),
    ).toEqual([{ field: 'attributes.fat_percent', code: 'DUPLICATE' }]);
  });

  it('gives a required-missing problem when the only given value is a duplicate of nothing useful', () => {
    expect(
      problems([
        { key: 'fat_percent', value: null },
        { key: 'fat_percent', value: null },
      ]),
    ).toEqual([
      { field: 'attributes.fat_percent', code: 'DUPLICATE' },
      { field: 'attributes.fat_percent', code: 'REQUIRED' },
    ]);
  });
});

describe('checkListingValues: all problems together', () => {
  it('returns every problem at once, not one by one', () => {
    expect(
      problems([
        { key: 'fat_percent', value: 99 },
        { key: 'milk_type', value: 'goat' },
        { key: 'nope', value: 1 },
        { key: 'moisture', value: 'x' },
      ]),
    ).toEqual([
      { field: 'attributes.fat_percent', code: 'TOO_HIGH' },
      { field: 'attributes.milk_type', code: 'INVALID_CHOICE' },
      { field: 'attributes.nope', code: 'ATTRIBUTE_NOT_ALLOWED' },
      { field: 'attributes.moisture', code: 'INVALID' },
    ]);
  });

  it('works for any commodity: wheat with only a grade choice', () => {
    const grade: AttributeRule = {
      ...kind,
      id: 'g',
      key: 'grade',
      options: [{ value: 'a' }, { value: 'b' }],
    };

    expect(checkListingValues([grade], [{ key: 'grade', value: 'b' }])).toMatchObject({ ok: true });
  });
});
