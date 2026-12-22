import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Attribute, Commodity } from '../../api/commodities';
import type { Location } from '../../api/locations';
import { BUSINESS_TYPES, type BusinessType, type Organisation } from '../../api/organisations';
import {
  FREQUENCIES,
  type CreateRequirementInput,
  type Frequency,
  type QualityInput,
  type Requirement,
  type RequirementInput,
} from '../../api/requirements';
import { useAuth } from '../../auth/AuthContext';
import { fieldMessage } from '../../auth/formErrors';
import { validatePhone } from '../../auth/validation';
import { addDays, MAX_REQUIREMENT_DAYS, todayInIndia } from '../../format/day';
import { checkName, useAdminForm } from '../commodities/useAdminForm';
import { FormBar, FormSection, PlaceSummary, usePlaceLine } from '../form/FormParts';
import { isComplete, LocationPicker } from '../form/LocationPicker';
import { useUnitName } from '../market/DetailParts';
import { PhoneField } from '../form/PhoneField';
import { TextField } from '../form/TextField';
import { Button } from '../ui/Button';
import { NotAnOrder, useRequirementText } from './requirementText';

interface CommonProps {
  commodities: Commodity[];
}

interface CreateProps extends CommonProps {
  mode: 'create';
  // My business, or null (it is then created with the first requirement).
  organisation: Organisation | null;
  onSubmit: (input: CreateRequirementInput) => Promise<void>;
  onCancel?: undefined;
}

interface EditProps extends CommonProps {
  mode: 'edit';
  requirement: Requirement;
  onSubmit: (input: Partial<RequirementInput>) => Promise<void>;
  onCancel: () => void;
}

interface Need {
  min: string;
  max: string;
  accepted: string[];
}

const BUSINESS_BOXES = [
  'business.name',
  'business.businessType',
  'business.phone',
  'business.locationId',
];

const SELECT_CLASS = (invalid: boolean) =>
  `mt-1 min-h-11 w-full min-w-0 rounded-lg border bg-surface px-3 text-base focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:opacity-70 ${
    invalid ? 'border-danger' : 'border-edge'
  }`;

const isNumberText = (text: string) => text.trim() !== '' && !Number.isNaN(Number(text));
const decimals = (text: string) => text.trim().split('.')[1]?.length ?? 0;
const emptyNeed = (): Need => ({ min: '', max: '', accepted: [] });

// One form to post a requirement and to change one. The quality boxes come from the attributes of
// the chosen commodity. A quality need is optional: nothing typed = no need.
export function RequirementForm(props: CreateProps | EditProps) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const text = useRequirementText();
  const formId = useId();
  const editing = props.mode === 'edit' ? props.requirement : null;
  const organisation = props.mode === 'create' ? props.organisation : null;
  const newBusiness = props.mode === 'create' && props.organisation === null;

  const [commodityId, setCommodityId] = useState(editing?.commodity.id ?? '');
  const [quantity, setQuantity] = useState(editing ? String(editing.quantity) : '');
  const [frequency, setFrequency] = useState<Frequency | ''>(editing?.frequency ?? '');
  const [price, setPrice] = useState(
    editing?.expectedPricePerUnit != null ? String(editing.expectedPricePerUnit) : '',
  );
  const [description, setDescription] = useState(editing?.description ?? '');
  const [validUntil, setValidUntil] = useState(editing?.validUntil ?? '');
  const [locationId, setLocationId] = useState<string | null>(editing?.location.id ?? null);
  const [placeComplete, setPlaceComplete] = useState(editing !== null);
  // A place that is already saved shows as one line with a Change button (when editing).
  const placeLine = usePlaceLine();
  const startLine = editing ? placeLine(editing.location.path) : '';
  const [changingPlace, setChangingPlace] = useState(false);
  const unitName = useUnitName();
  const collapsed =
    !changingPlace && startLine !== '' && locationId === (editing?.location.id ?? null);
  const [needs, setNeeds] = useState<Record<string, Need>>(() =>
    Object.fromEntries(
      (editing?.qualityRequirements ?? []).map((q) => [
        q.key,
        {
          min: q.min !== null ? String(q.min) : '',
          max: q.max !== null ? String(q.max) : '',
          accepted: q.accepted.map((a) => a.value),
        },
      ]),
    ),
  );

  // A person with no business: the business box.
  const [bName, setBName] = useState(user?.name ?? '');
  const [bType, setBType] = useState<BusinessType>('DAIRY');
  const [bPhone, setBPhone] = useState(user?.phone ?? '');
  const [bVillage, setBVillage] = useState<string | null>(null);
  const [bVillageComplete, setBVillageComplete] = useState(false);

  const commodity = props.commodities.find((c) => c.id === commodityId);
  const attributes = (commodity?.attributes ?? []).filter((a) => a.isActive);
  const unit = commodity?.unit ?? editing?.unit ?? null;
  const maxDay = addDays(todayInIndia(), MAX_REQUIREMENT_DAYS);

  const needBoxes = attributes.flatMap((a) => [
    `qualityRequirements.${a.key}`,
    `qualityRequirements.${a.key}.min`,
    `qualityRequirements.${a.key}.max`,
    `qualityRequirements.${a.key}.accepted`,
  ]);
  const boxes = [
    'commodityId',
    'quantity',
    'frequency',
    'expectedPricePerUnit',
    'locationId',
    'description',
    'validUntil',
    'qualityRequirements',
    ...BUSINESS_BOXES,
    ...needBoxes,
  ];

  // The needs the person filled in, as the server wants them.
  const qualityInputs = (): QualityInput[] =>
    attributes.flatMap((a) => {
      const n = needs[a.key] ?? emptyNeed();
      if (a.type === 'CHOICE')
        return n.accepted.length > 0 ? [{ key: a.key, accepted: n.accepted }] : [];
      const input: QualityInput = { key: a.key };
      if (n.min.trim() !== '') input.min = Number(n.min);
      if (n.max.trim() !== '') input.max = Number(n.max);
      return input.min !== undefined || input.max !== undefined ? [input] : [];
    });

  const { formRef, problems, submitting, handleSubmit, clear } = useAdminForm({
    boxes,
    validate: () => {
      const found: Record<string, string> = {};
      if (props.mode === 'create' && commodityId === '') found.commodityId = 'REQUIRED';
      const q = quantity.trim();
      if (q === '') found.quantity = 'REQUIRED';
      else if (!isNumberText(q)) found.quantity = 'INVALID';
      else if (Number(q) <= 0) found.quantity = 'TOO_LOW';
      else if (decimals(q) > 3) found.quantity = 'TOO_MANY_DECIMALS';
      if (frequency === '') found.frequency = 'REQUIRED';
      const p = price.trim();
      if (p !== '') {
        if (!isNumberText(p)) found.expectedPricePerUnit = 'INVALID';
        else if (Number(p) <= 0) found.expectedPricePerUnit = 'TOO_LOW';
        else if (decimals(p) > 2) found.expectedPricePerUnit = 'TOO_MANY_DECIMALS';
      }
      if (!placeComplete || !locationId) found.locationId = 'REQUIRED';
      if (description.trim().length > 500) found.description = 'TOO_LONG';
      if (validUntil === '') found.validUntil = 'REQUIRED';
      else if (validUntil < todayInIndia()) found.validUntil = 'DATE_IN_PAST';
      else if (validUntil > maxDay) found.validUntil = 'DATE_TOO_FAR';
      for (const a of attributes) {
        if (a.type !== 'NUMBER') continue;
        const n = needs[a.key] ?? emptyNeed();
        const base = `qualityRequirements.${a.key}`;
        for (const side of ['min', 'max'] as const) {
          const raw = n[side].trim();
          if (raw === '') continue;
          const value = Number(raw);
          if (!isNumberText(raw)) found[`${base}.${side}`] = 'INVALID';
          else if (decimals(raw) > 4) found[`${base}.${side}`] = 'TOO_MANY_DECIMALS';
          else if (a.min !== null && value < a.min) found[`${base}.${side}`] = 'TOO_LOW';
          else if (a.max !== null && value > a.max) found[`${base}.${side}`] = 'TOO_HIGH';
        }
        if (
          !found[`${base}.min`] &&
          !found[`${base}.max`] &&
          n.min.trim() !== '' &&
          n.max.trim() !== '' &&
          Number(n.min) > Number(n.max)
        ) {
          found[`${base}.min`] = 'MIN_ABOVE_MAX';
        }
      }
      if (newBusiness) {
        const name = checkName(bName);
        if (name) found['business.name'] = name;
        const phone = validatePhone(bPhone);
        if (phone) found['business.phone'] = phone;
        if (!bVillageComplete || !bVillage)
          found['business.locationId'] = 'LOCATION_MUST_BE_VILLAGE';
      }
      return found;
    },
    submit: async () => {
      const common = {
        quantity: Number(quantity),
        frequency: frequency as Frequency,
        locationId: locationId!,
        validUntil,
        qualityRequirements: qualityInputs(),
      };
      if (props.mode === 'create') {
        await props.onSubmit({
          ...common,
          commodityId,
          ...(price.trim() ? { expectedPricePerUnit: Number(price) } : {}),
          ...(description.trim() ? { description: description.trim() } : {}),
          ...(newBusiness
            ? {
                business: {
                  name: bName.trim(),
                  businessType: bType,
                  phone: bPhone,
                  locationId: bVillage!,
                },
              }
            : {}),
        });
        return;
      }
      const saved = props.requirement;
      const input: Partial<RequirementInput> = {};
      if (common.quantity !== saved.quantity) input.quantity = common.quantity;
      if (common.frequency !== saved.frequency) input.frequency = common.frequency;
      if (locationId !== saved.location.id) input.locationId = locationId!;
      if (validUntil !== saved.validUntil) input.validUntil = validUntil;
      if ((price.trim() ? Number(price) : null) !== saved.expectedPricePerUnit) {
        input.expectedPricePerUnit = price.trim() ? Number(price) : null;
      }
      if (description.trim() !== (saved.description ?? '')) {
        input.description = description.trim() || null;
      }
      const before = JSON.stringify(
        saved.qualityRequirements.map((q) =>
          q.type === 'CHOICE'
            ? { key: q.key, accepted: q.accepted.map((a) => a.value) }
            : {
                key: q.key,
                ...(q.min !== null ? { min: q.min } : {}),
                ...(q.max !== null ? { max: q.max } : {}),
              },
        ),
      );
      if (JSON.stringify(qualityInputs()) !== before)
        input.qualityRequirements = common.qualityRequirements;
      await props.onSubmit(input);
    },
  });
  const { fields } = problems;

  function setNeed(key: string, change: Partial<Need>, ...cleared: string[]) {
    setNeeds((old) => ({ ...old, [key]: { ...(old[key] ?? emptyNeed()), ...change } }));
    for (const c of cleared) clear(c);
  }

  const typeName = (type: BusinessType) => t(`business.types.${type}`);
  const rangeHint = (a: Attribute) => {
    const label = a.unitLabel ? ` ${a.unitLabel}` : '';
    if (a.min !== null && a.max !== null) {
      return t('listings.form.range', { min: a.min, max: a.max }) + label;
    }
    return '';
  };

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby={`${formId}-title`}
      className="space-y-4"
    >
      <h2 id={`${formId}-title`} className="text-xl font-bold">
        {props.mode === 'create'
          ? t('requirements.form.postTitle')
          : t('requirements.form.editTitle')}
      </h2>
      <NotAnOrder />

      {problems.other != null && (
        <p
          role="alert"
          tabIndex={-1}
          className="rounded-lg border border-danger p-3 font-semibold text-danger"
        >
          {text.other(problems.other)}
        </p>
      )}

      {props.mode === 'create' && !newBusiness && (
        // A small tag under the title, not a box that looks like something to type in.
        <p className="inline-flex rounded-full border border-line bg-surface px-3 py-1 text-sm text-muted">
          {t('requirements.form.buyingAs', { name: organisation?.name })}
        </p>
      )}

      {props.mode === 'create' && newBusiness && (
        <section className="rounded-card border border-line bg-surface p-4 shadow-card">
          {newBusiness ? (
            <div className="space-y-3">
              <p className="font-semibold">{t('requirements.form.businessTitle')}</p>
              <p className="text-sm text-muted">{t('requirements.form.businessNote')}</p>
              <TextField
                label={t('listings.seller.name')}
                autoComplete="organization"
                value={bName}
                onChange={(event) => {
                  setBName(event.target.value);
                  clear('business.name');
                }}
                error={text.code(fields['business.name'])}
              />
              <div>
                <label htmlFor={`${formId}-type`} className="block font-semibold">
                  {t('listings.seller.type')}
                </label>
                <select
                  id={`${formId}-type`}
                  value={bType}
                  onChange={(event) => setBType(event.target.value as BusinessType)}
                  className={SELECT_CLASS(false)}
                >
                  {BUSINESS_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {typeName(type)}
                    </option>
                  ))}
                </select>
              </div>
              <PhoneField
                label={t('listings.seller.phone')}
                countryCode={t('auth.countryCode')}
                value={bPhone}
                onValueChange={(value) => {
                  setBPhone(value);
                  clear('business.phone');
                }}
                error={
                  fields['business.phone']
                    ? fieldMessage(t, 'phone', fields['business.phone'])
                    : undefined
                }
              />
              <div>
                <p className="font-semibold">{t('requirements.form.businessVillage')}</p>
                <div className="mt-1">
                  <LocationPicker
                    value={bVillage}
                    onChange={(id, path) => {
                      setBVillage(id);
                      setBVillageComplete(isComplete(path, 'VILLAGE'));
                      clear('business.locationId');
                    }}
                    requiredLevel="VILLAGE"
                    error={text.code(fields['business.locationId'])}
                  />
                </div>
              </div>
            </div>
          ) : null}
        </section>
      )}

      <FormSection title={t('requirements.form.sectionWhat')}>
        <div>
          <label htmlFor={`${formId}-commodity`} className="block font-semibold">
            {t('listings.form.commodity')}
          </label>
          {editing ? (
            <>
              <p className="mt-1 min-h-11 py-2">{text.name(editing.commodity)}</p>
              <p className="text-sm text-muted">{t('listings.form.commodityLocked')}</p>
            </>
          ) : (
            <>
              <select
                id={`${formId}-commodity`}
                value={commodityId}
                onChange={(event) => {
                  setCommodityId(event.target.value);
                  setNeeds({});
                  clear('commodityId');
                }}
                aria-invalid={fields.commodityId ? true : undefined}
                className={SELECT_CLASS(Boolean(fields.commodityId))}
              >
                <option value="">{t('listings.form.chooseCommodity')}</option>
                {props.commodities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {text.name(c)}
                  </option>
                ))}
              </select>
              {fields.commodityId && (
                <p className="mt-1 text-sm font-semibold text-danger">
                  {text.code(fields.commodityId)}
                </p>
              )}
            </>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <TextField
            label={
              unit
                ? t('requirements.form.quantityWith', { unit: unitName(unit) })
                : t('requirements.form.quantity')
            }
            inputMode="decimal"
            autoComplete="off"
            value={quantity}
            trailing={unit ? <span className="pr-3 text-muted">{unit.symbol}</span> : undefined}
            onChange={(event) => {
              setQuantity(event.target.value);
              clear('quantity');
            }}
            error={text.code(fields.quantity)}
          />

          <TextField
            label={
              unit
                ? t('requirements.form.priceWith', { unit: unitName(unit) })
                : t('requirements.form.price')
            }
            inputMode="decimal"
            autoComplete="off"
            prefix="₹"
            value={price}
            onChange={(event) => {
              setPrice(event.target.value);
              clear('expectedPricePerUnit');
            }}
            error={text.code(fields.expectedPricePerUnit)}
          />
        </div>
        <div>
          <label htmlFor={`${formId}-frequency`} className="block font-semibold">
            {t('requirements.form.frequency')}
          </label>
          <select
            id={`${formId}-frequency`}
            value={frequency}
            onChange={(event) => {
              setFrequency(event.target.value as Frequency | '');
              clear('frequency');
            }}
            aria-invalid={fields.frequency ? true : undefined}
            className={SELECT_CLASS(Boolean(fields.frequency))}
          >
            <option value="">{t('requirements.form.chooseFrequency')}</option>
            {FREQUENCIES.map((f) => (
              <option key={f} value={f}>
                {t(`requirements.frequency.${f}`)}
              </option>
            ))}
          </select>
          {fields.frequency && (
            <p className="mt-1 text-sm font-semibold text-danger">{text.code(fields.frequency)}</p>
          )}
        </div>

        {(commodity || editing) && attributes.length > 0 && (
          <fieldset className="space-y-4 rounded-lg border border-line p-3">
            <legend className="px-1 font-semibold">{t('requirements.form.qualityTitle')}</legend>
            <p className="text-sm text-muted">{t('requirements.form.qualityHint')}</p>
            {attributes.map((a) => {
              const base = `qualityRequirements.${a.key}`;
              const shownName = text.name(a);
              const label =
                a.unitLabel && !shownName.includes(a.unitLabel)
                  ? `${shownName} (${a.unitLabel})`
                  : shownName;
              const n = needs[a.key] ?? emptyNeed();
              if (a.type === 'NUMBER') {
                return (
                  <fieldset key={a.id}>
                    <legend className="font-semibold">{label}</legend>
                    {rangeHint(a) && <p className="text-sm text-muted">{rangeHint(a)}</p>}
                    <div className="mt-1 grid grid-cols-2 gap-3">
                      <TextField
                        label={t('requirements.form.lowest')}
                        inputMode="decimal"
                        autoComplete="off"
                        value={n.min}
                        onChange={(event) =>
                          setNeed(a.key, { min: event.target.value }, `${base}.min`, base)
                        }
                        error={text.code(fields[`${base}.min`] ?? fields[base])}
                      />
                      <TextField
                        label={t('requirements.form.highest')}
                        inputMode="decimal"
                        autoComplete="off"
                        value={n.max}
                        onChange={(event) =>
                          setNeed(a.key, { max: event.target.value }, `${base}.max`, base)
                        }
                        error={text.code(fields[`${base}.max`])}
                      />
                    </div>
                  </fieldset>
                );
              }
              const err = fields[base] ?? fields[`${base}.accepted`];
              return (
                <fieldset key={a.id}>
                  <legend className="font-semibold">{label}</legend>
                  <div className="mt-1">
                    {(a.options ?? []).map((o) => (
                      <label key={o.value} className="flex min-h-11 items-center gap-3">
                        <input
                          type="checkbox"
                          className="size-6 shrink-0 accent-primary-600"
                          checked={n.accepted.includes(o.value)}
                          onChange={(event) =>
                            setNeed(
                              a.key,
                              {
                                accepted: event.target.checked
                                  ? [...n.accepted, o.value]
                                  : n.accepted.filter((v) => v !== o.value),
                              },
                              base,
                              `${base}.accepted`,
                            )
                          }
                        />
                        {i18n.language === 'hi' && o.labelHi ? o.labelHi : o.label}
                      </label>
                    ))}
                  </div>
                  {err && (
                    <p className="mt-1 text-sm font-semibold text-danger">{text.code(err)}</p>
                  )}
                </fieldset>
              );
            })}
          </fieldset>
        )}
      </FormSection>

      <FormSection title={t('requirements.form.sectionWhere')}>
        {collapsed ? (
          <PlaceSummary line={startLine} onChange={() => setChangingPlace(true)} />
        ) : (
          <div>
            <p className="text-sm text-muted">{t('requirements.form.placeHint')}</p>
            <div className="mt-1">
              <LocationPicker
                value={locationId}
                onChange={(id: string | null, path: Location[]) => {
                  setLocationId(id);
                  setPlaceComplete(isComplete(path, 'STATE'));
                  clear('locationId');
                }}
                requiredLevel="STATE"
                error={text.code(fields.locationId)}
              />
            </div>
          </div>
        )}
      </FormSection>

      <FormSection title={t('requirements.form.sectionExtra')}>
        <TextField
          label={t('requirements.form.validUntil')}
          hint={t('requirements.form.validUntilHint')}
          type="date"
          min={todayInIndia()}
          max={maxDay}
          value={validUntil}
          onChange={(event) => {
            setValidUntil(event.target.value);
            clear('validUntil');
          }}
          error={
            fields.validUntil === 'DATE_TOO_FAR'
              ? t('requirements.errors.dateTooFar')
              : text.code(fields.validUntil)
          }
        />

        <TextField
          label={t('listings.form.description')}
          hint={
            description !== ''
              ? t('listings.form.descriptionCount', { count: description.length })
              : undefined
          }
          autoComplete="off"
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
            clear('description');
          }}
          error={text.code(fields.description)}
        />
      </FormSection>

      <FormBar>
        <Button type="submit" disabled={submitting} className="flex-1">
          {submitting
            ? t('auth.pleaseWait')
            : props.mode === 'create'
              ? t('requirements.form.submit')
              : t('listings.form.save')}
        </Button>
        {props.mode === 'edit' && (
          <Button
            variant="secondary"
            disabled={submitting}
            onClick={props.onCancel}
            className="flex-1"
          >
            {t('listings.form.cancel')}
          </Button>
        )}
      </FormBar>
    </form>
  );
}
