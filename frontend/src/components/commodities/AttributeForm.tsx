import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Attribute, AttributeOption, AttributeType } from '../../api/commodities';
import { Button } from '../ui/Button';
import { TextField } from '../form/TextField';
import { useProblemText } from './problems';
import { ActiveBox, checkName, FormFrame, useAdminForm } from './useAdminForm';

interface OptionRow {
  id: string;
  value: string;
  label: string;
  labelHi: string;
  // The value of a saved choice is not changed. A new choice follows its name until it is typed.
  locked: boolean;
  typedValue: boolean;
}

export interface AttributeValues {
  key: string;
  name: string;
  nameHi: string;
  type: AttributeType;
  isRequired: boolean;
  unitLabel: string;
  min: string;
  max: string;
  options: AttributeOption[];
  sortOrder: string;
  isActive: boolean;
}

interface Props {
  attribute: Attribute | null;
  onSubmit: (values: AttributeValues) => Promise<void>;
  onCancel?: () => void;
}

const KEY = /^[a-z][a-z0-9_]*$/;
const VALUE = /^[a-z0-9_]+$/;

// "Fat Content" becomes "fat_content". A Hindi-only name gives an empty text (the admin types it).
export function slug(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

const toText = (n: number | null) => (n === null ? '' : String(n));

const blankRow = (): OptionRow => ({
  id: crypto.randomUUID(),
  value: '',
  label: '',
  labelHi: '',
  locked: false,
  typedValue: false,
});

// One form to add a quality detail and to change one. The key and the type are only chosen when
// adding. A NUMBER shows a range, a CHOICE shows its list of choices.
export function AttributeForm({ attribute, onSubmit, onCancel }: Props) {
  const { t } = useTranslation();
  const text = useProblemText();
  const titleId = useId();

  const [key, setKey] = useState(attribute?.key ?? '');
  const [name, setName] = useState(attribute?.name ?? '');
  const [nameHi, setNameHi] = useState(attribute?.nameHi ?? '');
  const [type, setType] = useState<AttributeType | ''>(attribute?.type ?? '');
  const [isRequired, setIsRequired] = useState(attribute?.isRequired ?? false);
  const [unitLabel, setUnitLabel] = useState(attribute?.unitLabel ?? '');
  const [min, setMin] = useState(toText(attribute?.min ?? null));
  const [max, setMax] = useState(toText(attribute?.max ?? null));
  const [sortOrder, setSortOrder] = useState(attribute ? String(attribute.sortOrder) : '');
  const [isActive, setIsActive] = useState(attribute?.isActive ?? true);
  const [rows, setRows] = useState<OptionRow[]>(() =>
    attribute?.options?.length
      ? attribute.options.map((o) => ({
          id: crypto.randomUUID(),
          value: o.value,
          label: o.label,
          labelHi: o.labelHi ?? '',
          locked: true,
          typedValue: true,
        }))
      : [blankRow(), blankRow()],
  );
  // Where the key follows the name while it was not typed by hand.
  const [typedKey, setTypedKey] = useState(false);

  const changeRow = (id: string, patch: Partial<OptionRow>) =>
    setRows((old) => old.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const form = useAdminForm({
    boxes: ['key', 'name', 'nameHi', 'type', 'unitLabel', 'min', 'max', 'options', 'sortOrder'],
    validate: () => {
      const found: Record<string, string> = {};
      if (!attribute) {
        const k = key.trim();
        if (k === '') found.key = 'REQUIRED';
        else if (k.length < 2) found.key = 'TOO_SHORT';
        else if (k.length > 40) found.key = 'TOO_LONG';
        else if (!KEY.test(k)) found.key = 'INVALID';
        if (type === '') found.type = 'REQUIRED';
      }
      const n = checkName(name);
      if (n) found.name = n;
      if (nameHi.trim().length > 100) found.nameHi = 'TOO_LONG';
      if (unitLabel.trim().length > 20) found.unitLabel = 'TOO_LONG';
      if (sortOrder.trim() !== '' && !/^\d{1,5}$/.test(sortOrder.trim()))
        found.sortOrder = 'INVALID';

      if (type === 'NUMBER') {
        const lo = min.trim() === '' ? null : Number(min);
        const hi = max.trim() === '' ? null : Number(max);
        if (lo !== null && Number.isNaN(lo)) found.min = 'INVALID';
        if (hi !== null && Number.isNaN(hi)) found.max = 'INVALID';
        if (!found.min && !found.max && lo !== null && hi !== null && lo > hi) {
          found.min = 'MIN_ABOVE_MAX';
        }
      }
      if (type === 'CHOICE') {
        const used = new Set<string>();
        if (rows.length < 2) found.options = 'OPTIONS_TOO_FEW';
        for (const row of rows) {
          const value = row.value.trim();
          if (row.label.trim() === '') found.options ??= 'REQUIRED';
          else if (value === '') found.options ??= 'REQUIRED';
          else if (!VALUE.test(value)) found.options ??= 'INVALID';
          else if (used.has(value)) found.options ??= 'OPTION_VALUE_TAKEN';
          used.add(value);
        }
      }
      return found;
    },
    submit: () =>
      onSubmit({
        key: key.trim(),
        name: name.trim(),
        nameHi: nameHi.trim(),
        type: type as AttributeType,
        isRequired,
        unitLabel: unitLabel.trim(),
        min: min.trim(),
        max: max.trim(),
        options: rows.map((r) => ({
          value: r.value.trim(),
          label: r.label.trim(),
          ...(r.labelHi.trim() ? { labelHi: r.labelHi.trim() } : {}),
        })),
        sortOrder: sortOrder.trim(),
        isActive,
      }),
  });
  const { fields } = form.problems;

  return (
    <FormFrame
      title={
        attribute
          ? t('commodities.attribute.editTitle', { name: attribute.name })
          : t('commodities.attribute.addTitle')
      }
      titleId={titleId}
      formRef={form.formRef}
      onSubmit={form.handleSubmit}
      other={form.problems.other}
      submitting={form.submitting}
      submitLabel={attribute ? t('commodities.save') : t('commodities.add')}
      onCancel={onCancel}
    >
      <TextField
        label={t('commodities.name')}
        autoComplete="off"
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          if (!attribute && !typedKey) setKey(slug(event.target.value));
          form.clear('name');
        }}
        error={text.code(fields.name)}
      />
      <TextField
        label={t('commodities.nameHi')}
        hint={t('commodities.nameHiHint')}
        lang="hi"
        autoComplete="off"
        value={nameHi}
        onChange={(event) => {
          setNameHi(event.target.value);
          form.clear('nameHi');
        }}
        error={text.code(fields.nameHi)}
      />
      <TextField
        label={t('commodities.attribute.key')}
        hint={attribute ? t('commodities.attribute.keyLocked') : t('commodities.attribute.keyHint')}
        autoComplete="off"
        autoCapitalize="none"
        value={key}
        readOnly={attribute !== null}
        onChange={(event) => {
          setKey(event.target.value);
          setTypedKey(true);
          form.clear('key');
        }}
        error={text.code(fields.key)}
      />

      <div>
        <label htmlFor={`${titleId}-type`} className="block font-semibold">
          {t('commodities.attribute.type')}
        </label>
        <select
          id={`${titleId}-type`}
          value={type}
          disabled={attribute !== null}
          onChange={(event) => {
            setType(event.target.value as AttributeType | '');
            form.clear('type');
          }}
          aria-invalid={fields.type ? true : undefined}
          aria-describedby={fields.type ? `${titleId}-type-error` : undefined}
          className={`mt-1 min-h-11 w-full min-w-0 rounded-lg border bg-surface px-3 text-base disabled:opacity-70 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
            fields.type ? 'border-danger' : 'border-line'
          }`}
        >
          <option value="">{t('locations.select')}</option>
          <option value="NUMBER">{t('commodities.attribute.types.NUMBER')}</option>
          <option value="CHOICE">{t('commodities.attribute.types.CHOICE')}</option>
        </select>
        {fields.type && (
          <p id={`${titleId}-type-error`} className="mt-1 text-sm font-semibold text-danger">
            {text.code(fields.type)}
          </p>
        )}
      </div>

      <ActiveBox
        checked={isRequired}
        onChange={setIsRequired}
        label={t('commodities.attribute.required')}
      />

      {type === 'NUMBER' && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label={t('commodities.attribute.min')}
              inputMode="decimal"
              autoComplete="off"
              value={min}
              onChange={(event) => {
                setMin(event.target.value);
                form.clear('min');
              }}
              error={text.code(fields.min)}
            />
            <TextField
              label={t('commodities.attribute.max')}
              inputMode="decimal"
              autoComplete="off"
              value={max}
              onChange={(event) => {
                setMax(event.target.value);
                form.clear('max');
              }}
              error={text.code(fields.max)}
            />
          </div>
          <TextField
            label={t('commodities.attribute.unitLabel')}
            autoComplete="off"
            value={unitLabel}
            onChange={(event) => {
              setUnitLabel(event.target.value);
              form.clear('unitLabel');
            }}
            error={text.code(fields.unitLabel)}
          />
        </>
      )}

      {type === 'CHOICE' && (
        <div
          tabIndex={-1}
          aria-invalid={fields.options ? true : undefined}
          aria-describedby={fields.options ? `${titleId}-options-error` : undefined}
          className="space-y-3"
        >
          <p className="font-semibold">{t('commodities.attribute.options')}</p>
          <ul className="space-y-3">
            {rows.map((row, index) => (
              <li key={row.id} className="rounded-lg border border-line p-3">
                <div className="space-y-3">
                  <TextField
                    label={t('commodities.attribute.optionLabel', { n: index + 1 })}
                    autoComplete="off"
                    value={row.label}
                    onChange={(event) => {
                      const label = event.target.value;
                      changeRow(row.id, {
                        label,
                        ...(row.locked || row.typedValue ? {} : { value: slug(label) }),
                      });
                      form.clear('options');
                    }}
                  />
                  <TextField
                    label={t('commodities.attribute.optionLabelHi', { n: index + 1 })}
                    lang="hi"
                    autoComplete="off"
                    value={row.labelHi}
                    onChange={(event) => changeRow(row.id, { labelHi: event.target.value })}
                  />
                  <TextField
                    label={t('commodities.attribute.optionValue', { n: index + 1 })}
                    autoComplete="off"
                    autoCapitalize="none"
                    readOnly={row.locked}
                    value={row.value}
                    onChange={(event) => {
                      changeRow(row.id, { value: event.target.value, typedValue: true });
                      form.clear('options');
                    }}
                  />
                  <Button
                    variant="secondary"
                    aria-label={t('commodities.attribute.removeOption', { n: index + 1 })}
                    onClick={() => {
                      setRows((old) => old.filter((r) => r.id !== row.id));
                      form.clear('options');
                    }}
                  >
                    {t('commodities.attribute.remove')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          {fields.options && (
            <p id={`${titleId}-options-error`} className="text-sm font-semibold text-danger">
              {text.code(fields.options)}
            </p>
          )}
          <Button variant="secondary" onClick={() => setRows((old) => [...old, blankRow()])}>
            {t('commodities.attribute.addOption')}
          </Button>
        </div>
      )}

      <TextField
        label={t('commodities.attribute.order')}
        hint={t('commodities.attribute.orderHint')}
        inputMode="numeric"
        autoComplete="off"
        value={sortOrder}
        onChange={(event) => {
          setSortOrder(event.target.value);
          form.clear('sortOrder');
        }}
        error={text.code(fields.sortOrder)}
      />

      {attribute && (
        <ActiveBox checked={isActive} onChange={setIsActive} label={t('commodities.active')} />
      )}
    </FormFrame>
  );
}
