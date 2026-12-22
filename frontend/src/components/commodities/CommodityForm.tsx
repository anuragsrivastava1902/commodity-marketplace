import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Commodity, Unit } from '../../api/commodities';
import { TextField } from '../form/TextField';
import { unitText, useProblemText } from './problems';
import { ActiveBox, checkName, FormFrame, useAdminForm } from './useAdminForm';

export interface CommodityValues {
  code: string;
  name: string;
  nameHi: string;
  unitId: string;
  isActive: boolean;
}

interface Props {
  commodity: Commodity | null;
  units: Unit[];
  onSubmit: (values: CommodityValues) => Promise<void>;
  onCancel?: () => void;
}

const CODE = /^[A-Z0-9_]+$/;

// One form to add a commodity and to change one. The code is only typed when adding.
export function CommodityForm({ commodity, units, onSubmit, onCancel }: Props) {
  const { t, i18n } = useTranslation();
  const text = useProblemText();
  const titleId = useId();
  const [values, setValues] = useState<CommodityValues>({
    code: commodity?.code ?? '',
    name: commodity?.name ?? '',
    nameHi: commodity?.nameHi ?? '',
    unitId: commodity?.unit.id ?? '',
    isActive: commodity?.isActive ?? true,
  });
  const set = (patch: Partial<CommodityValues>) => setValues((old) => ({ ...old, ...patch }));

  // Only units that are on can be chosen. The unit the commodity already has stays in the list.
  const choices = units.filter((u) => u.isActive || u.id === commodity?.unit.id);

  const form = useAdminForm({
    boxes: ['code', 'name', 'nameHi', 'unitId'],
    validate: () => {
      const found: Record<string, string> = {};
      if (!commodity) {
        const code = values.code.trim();
        if (code === '') found.code = 'REQUIRED';
        else if (code.length < 2) found.code = 'TOO_SHORT';
        else if (code.length > 30) found.code = 'TOO_LONG';
        else if (!CODE.test(code)) found.code = 'INVALID';
      }
      const name = checkName(values.name);
      if (name) found.name = name;
      if (values.nameHi.trim().length > 100) found.nameHi = 'TOO_LONG';
      if (values.unitId === '') found.unitId = 'REQUIRED';
      return found;
    },
    submit: () => onSubmit(values),
  });
  const { fields } = form.problems;

  return (
    <FormFrame
      title={
        commodity
          ? t('commodities.commodity.editTitle', { name: commodity.name })
          : t('commodities.commodity.addTitle')
      }
      titleId={titleId}
      formRef={form.formRef}
      onSubmit={form.handleSubmit}
      other={form.problems.other}
      submitting={form.submitting}
      submitLabel={commodity ? t('commodities.save') : t('commodities.add')}
      onCancel={onCancel}
    >
      <TextField
        label={t('commodities.commodity.code')}
        hint={
          commodity ? t('commodities.commodity.codeLocked') : t('commodities.commodity.codeHint')
        }
        autoComplete="off"
        autoCapitalize="characters"
        value={values.code}
        readOnly={commodity !== null}
        onChange={(event) => {
          set({ code: event.target.value.toUpperCase() });
          form.clear('code');
        }}
        error={text.code(fields.code)}
      />
      <TextField
        label={t('commodities.name')}
        autoComplete="off"
        value={values.name}
        onChange={(event) => {
          set({ name: event.target.value });
          form.clear('name');
        }}
        error={text.code(fields.name)}
      />
      <TextField
        label={t('commodities.nameHi')}
        hint={t('commodities.nameHiHint')}
        lang="hi"
        autoComplete="off"
        value={values.nameHi}
        onChange={(event) => {
          set({ nameHi: event.target.value });
          form.clear('nameHi');
        }}
        error={text.code(fields.nameHi)}
      />

      <div>
        <label htmlFor={`${titleId}-unit`} className="block font-semibold">
          {t('commodities.commodity.unit')}
        </label>
        <select
          id={`${titleId}-unit`}
          value={values.unitId}
          onChange={(event) => {
            set({ unitId: event.target.value });
            form.clear('unitId');
          }}
          aria-invalid={fields.unitId ? true : undefined}
          aria-describedby={fields.unitId ? `${titleId}-unit-error` : undefined}
          className={`mt-1 min-h-11 w-full min-w-0 rounded-lg border bg-surface px-3 text-base focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
            fields.unitId ? 'border-danger' : 'border-edge'
          }`}
        >
          <option value="">{t('locations.select')}</option>
          {choices.map((unit) => (
            <option key={unit.id} value={unit.id}>
              {unitText(unit, i18n.language === 'hi')}
            </option>
          ))}
        </select>
        {fields.unitId && (
          <p id={`${titleId}-unit-error`} className="mt-1 text-sm font-semibold text-danger">
            {text.code(fields.unitId)}
          </p>
        )}
      </div>

      {commodity && (
        <ActiveBox
          checked={values.isActive}
          onChange={(isActive) => set({ isActive })}
          label={t('commodities.active')}
        />
      )}
    </FormFrame>
  );
}
