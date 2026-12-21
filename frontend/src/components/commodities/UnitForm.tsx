import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Unit } from '../../api/commodities';
import { TextField } from '../form/TextField';
import { useProblemText } from './problems';
import { ActiveBox, checkName, FormFrame, useAdminForm } from './useAdminForm';

export interface UnitValues {
  name: string;
  nameHi: string;
  symbol: string;
  isActive: boolean;
}

interface Props {
  unit: Unit | null;
  onSubmit: (values: UnitValues) => Promise<void>;
  onCancel?: () => void;
}

// One form to add a unit and to change one.
export function UnitForm({ unit, onSubmit, onCancel }: Props) {
  const { t } = useTranslation();
  const text = useProblemText();
  const titleId = useId();
  const [values, setValues] = useState<UnitValues>({
    name: unit?.name ?? '',
    nameHi: unit?.nameHi ?? '',
    symbol: unit?.symbol ?? '',
    isActive: unit?.isActive ?? true,
  });
  const set = (patch: Partial<UnitValues>) => setValues((old) => ({ ...old, ...patch }));

  const form = useAdminForm({
    boxes: ['name', 'nameHi', 'symbol'],
    validate: () => {
      const found: Record<string, string> = {};
      const name = checkName(values.name);
      if (name) found.name = name;
      if (values.nameHi.trim().length > 100) found.nameHi = 'TOO_LONG';
      const symbol = values.symbol.trim();
      if (symbol === '') found.symbol = 'REQUIRED';
      else if (symbol.length > 10) found.symbol = 'TOO_LONG';
      return found;
    },
    submit: () => onSubmit(values),
  });
  const { fields } = form.problems;

  return (
    <FormFrame
      title={
        unit ? t('commodities.unit.editTitle', { name: unit.name }) : t('commodities.unit.addTitle')
      }
      titleId={titleId}
      formRef={form.formRef}
      onSubmit={form.handleSubmit}
      other={form.problems.other}
      submitting={form.submitting}
      submitLabel={unit ? t('commodities.save') : t('commodities.add')}
      onCancel={onCancel}
    >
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
      <TextField
        label={t('commodities.unit.symbol')}
        hint={t('commodities.unit.symbolHint')}
        autoComplete="off"
        value={values.symbol}
        onChange={(event) => {
          set({ symbol: event.target.value });
          form.clear('symbol');
        }}
        error={text.code(fields.symbol)}
      />
      {unit && (
        <ActiveBox
          checked={values.isActive}
          onChange={(isActive) => set({ isActive })}
          label={t('commodities.active')}
        />
      )}
    </FormFrame>
  );
}
