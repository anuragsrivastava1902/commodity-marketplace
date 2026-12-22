import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Attribute, Commodity } from '../../api/commodities';
import type { Location } from '../../api/locations';
import type {
  CreateListingInput,
  Listing,
  UpdateListingInput,
  ValueInput,
} from '../../api/listings';
import { BUSINESS_TYPES, type BusinessType, type Organisation } from '../../api/organisations';
import { useAuth } from '../../auth/AuthContext';
import { fieldMessage } from '../../auth/formErrors';
import { validatePhone } from '../../auth/validation';
import { todayInIndia } from '../../format/day';
import { checkName, useAdminForm } from '../commodities/useAdminForm';
import { FormBar, FormSection, PlaceSummary, usePlaceLine } from '../form/FormParts';
import { isComplete, LocationPicker } from '../form/LocationPicker';
import { useUnitName } from '../market/DetailParts';
import { PhoneField } from '../form/PhoneField';
import { TextField } from '../form/TextField';
import { Button } from '../ui/Button';
import { useListingText } from './problems';

interface CommonProps {
  // The commodities that can be chosen (the active ones).
  commodities: Commodity[];
}

interface CreateProps extends CommonProps {
  mode: 'create';
  // My business, or null when I have none yet (it is then created with the first listing).
  organisation: Organisation | null;
  onSubmit: (input: CreateListingInput, publish: boolean) => Promise<void>;
  onCancel?: undefined;
}

interface EditProps extends CommonProps {
  mode: 'edit';
  listing: Listing;
  onSubmit: (input: UpdateListingInput) => Promise<void>;
  onCancel: () => void;
}

const BUSINESS_BOXES = ['business.name', 'business.businessType', 'business.phone'];

const SELECT_CLASS = (invalid: boolean) =>
  `mt-1 min-h-11 w-full min-w-0 rounded-lg border bg-surface px-3 text-base focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:opacity-70 ${
    invalid ? 'border-danger' : 'border-edge'
  }`;

// The range of a number as a short hint, for example "From 0 to 15 %".
function useRangeHint() {
  const { t } = useTranslation();
  return (a: Attribute) => {
    const label = a.unitLabel ? ` ${a.unitLabel}` : '';
    if (a.min !== null && a.max !== null) {
      return t('listings.form.range', { min: a.min, max: a.max }) + label;
    }
    if (a.min !== null) return t('listings.form.rangeFrom', { min: a.min }) + label;
    if (a.max !== null) return t('listings.form.rangeTo', { max: a.max }) + label;
    return '';
  };
}

const toText = (value: number | string) => String(value);
const isNumberText = (text: string) => text.trim() !== '' && !Number.isNaN(Number(text));

// One form to post stock and to change a listing. The quality fields are built from the
// attributes of the chosen commodity, so a new commodity needs no new code.
export function ListingForm(props: CreateProps | EditProps) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const text = useListingText();
  const rangeHint = useRangeHint();
  const formId = useId();
  const editing = props.mode === 'edit' ? props.listing : null;
  const organisation = props.mode === 'create' ? props.organisation : null;
  // Which of the two save buttons was pressed. The ref is read when the form is sent (the click
  // and the send can come before the screen is drawn again); the state is for the button texts.
  const publishRef = useRef(false);
  const [wantsPublish, setWantsPublish] = useState(false);
  const choosePublish = (value: boolean) => {
    publishRef.current = value;
    setWantsPublish(value);
  };

  const [commodityId, setCommodityId] = useState(editing?.commodity.id ?? '');
  const [quantity, setQuantity] = useState(editing ? toText(editing.quantityTotal) : '');
  const [price, setPrice] = useState(editing ? toText(editing.pricePerUnit) : '');
  const [description, setDescription] = useState(editing?.description ?? '');
  // The last day the listing is open, as YYYY-MM-DD ('' = no date).
  const [availableUntil, setAvailableUntil] = useState(editing?.availableUntil ?? '');
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries((editing?.attributes ?? []).map((a) => [a.key, toText(a.value)])),
  );
  // The village: the business village at the start, or the saved one when editing.
  const startPlace = editing?.location.id ?? organisation?.location.id ?? null;
  const [locationId, setLocationId] = useState<string | null>(startPlace);
  const [placeComplete, setPlaceComplete] = useState(startPlace !== null);
  // A village that is already known shows as one line with a Change button.
  const placeLine = usePlaceLine();
  const startPath = editing?.location.path ?? organisation?.location.path ?? null;
  const startLine = startPath ? placeLine(startPath) : '';
  const [changingPlace, setChangingPlace] = useState(false);
  const unitName = useUnitName();

  // The seller box (only for a person with no business yet).
  const newSeller = props.mode === 'create' && props.organisation === null;
  const [changingSeller, setChangingSeller] = useState(false);
  const [sellerName, setSellerName] = useState(user?.name ?? '');
  const [sellerType, setSellerType] = useState<BusinessType>('FARMER');
  const [sellerPhone, setSellerPhone] = useState(user?.phone ?? '');

  const collapsed = !changingPlace && startLine !== '' && locationId === startPlace;
  const commodity = props.commodities.find((c) => c.id === commodityId);
  const attributes = (commodity?.attributes ?? []).filter((a) => a.isActive);
  const unit = commodity?.unit ?? null;

  const boxes = [
    'commodityId',
    'quantity',
    'pricePerUnit',
    'locationId',
    'description',
    'availableUntil',
    'attributes',
    ...BUSINESS_BOXES,
    ...attributes.map((a) => `attributes.${a.key}`),
  ];

  // What the person typed for the quality values, as the server wants them.
  const valueInputs = (): ValueInput[] =>
    attributes.flatMap((a) => {
      const raw = (values[a.key] ?? '').trim();
      if (raw === '') return [];
      return [{ key: a.key, value: a.type === 'NUMBER' ? Number(raw) : raw }];
    });

  const { formRef, problems, submitting, handleSubmit, clear } = useAdminForm({
    boxes,
    validate: () => {
      const found: Record<string, string> = {};
      if (props.mode === 'create' && commodityId === '') found.commodityId = 'REQUIRED';
      const q = quantity.trim();
      if (q === '') found.quantity = 'REQUIRED';
      else if (Number.isNaN(Number(q))) found.quantity = 'INVALID';
      else if (Number(q) <= 0) found.quantity = 'TOO_LOW';
      const p = price.trim();
      if (p === '') found.pricePerUnit = 'REQUIRED';
      else if (Number.isNaN(Number(p))) found.pricePerUnit = 'INVALID';
      else if (Number(p) <= 0) found.pricePerUnit = 'TOO_LOW';
      if (!placeComplete || !locationId) found.locationId = 'REQUIRED';
      if (description.trim().length > 500) found.description = 'TOO_LONG';
      if (availableUntil !== '' && availableUntil < todayInIndia()) {
        found.availableUntil = 'DATE_IN_PAST';
      }
      for (const a of attributes) {
        const raw = (values[a.key] ?? '').trim();
        if (raw === '') {
          if (a.isRequired) found[`attributes.${a.key}`] = 'REQUIRED';
        } else if (a.type === 'NUMBER' && !isNumberText(raw)) {
          found[`attributes.${a.key}`] = 'INVALID';
        }
      }
      if (newSeller && changingSeller) {
        const name = checkName(sellerName);
        if (name) found['business.name'] = name;
        const phone = validatePhone(sellerPhone);
        if (phone) found['business.phone'] = phone;
      }
      return found;
    },
    submit: async () => {
      if (props.mode === 'create') {
        const input: CreateListingInput = {
          commodityId,
          quantity: Number(quantity),
          pricePerUnit: Number(price),
          attributes: valueInputs(),
          ...(description.trim() ? { description: description.trim() } : {}),
          ...(availableUntil ? { availableUntil } : {}),
          // A person with a business sends the village only when it is another one.
          ...(newSeller || locationId !== organisation?.location.id
            ? { locationId: locationId! }
            : {}),
          ...(newSeller
            ? {
                business: {
                  name: sellerName.trim(),
                  businessType: sellerType,
                  phone: sellerPhone,
                },
              }
            : {}),
        };
        await props.onSubmit(input, publishRef.current);
        return;
      }
      const saved = props.listing;
      const input: UpdateListingInput = {};
      if (Number(quantity) !== saved.quantityTotal) input.quantity = Number(quantity);
      if (Number(price) !== saved.pricePerUnit) input.pricePerUnit = Number(price);
      if (locationId !== saved.location.id) input.locationId = locationId!;
      if (description.trim() !== (saved.description ?? '')) {
        input.description = description.trim() || null;
      }
      if (availableUntil !== (saved.availableUntil ?? '')) {
        input.availableUntil = availableUntil || null;
      }
      const sent = valueInputs();
      const before = saved.attributes
        .filter((a) => attributes.some((x) => x.key === a.key))
        .map((a) => ({ key: a.key, value: a.value }));
      if (JSON.stringify(sent) !== JSON.stringify(before)) input.attributes = sent;
      await props.onSubmit(input);
    },
  });
  const { fields } = problems;

  const changed =
    props.mode === 'create' ||
    Number(quantity) !== props.listing.quantityTotal ||
    Number(price) !== props.listing.pricePerUnit ||
    locationId !== props.listing.location.id ||
    description.trim() !== (props.listing.description ?? '') ||
    availableUntil !== (props.listing.availableUntil ?? '') ||
    JSON.stringify(valueInputs()) !==
      JSON.stringify(
        props.listing.attributes
          .filter((a) => attributes.some((x) => x.key === a.key))
          .map((a) => ({ key: a.key, value: a.value })),
      );

  function onPlaceChange(id: string | null, path: Location[]) {
    setLocationId(id);
    setPlaceComplete(isComplete(path, 'VILLAGE'));
    clear('locationId');
  }

  const typeName = (type: BusinessType) => t(`business.types.${type}`);

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby={`${formId}-title`}
      className="space-y-4"
    >
      <h2
        id={`${formId}-title`}
        className={props.mode === 'create' ? 'sr-only' : 'text-xl font-bold'}
      >
        {props.mode === 'create' ? t('listings.form.postTitle') : t('listings.form.editTitle')}
      </h2>

      {problems.other != null && (
        <p
          role="alert"
          tabIndex={-1}
          className="rounded-lg border border-danger p-3 font-semibold text-danger"
        >
          {text.other(problems.other)}
        </p>
      )}

      {props.mode === 'create' && !newSeller && (
        // A small tag under the title, not a box that looks like something to type in.
        <p className="inline-flex rounded-full border border-line bg-surface px-3 py-1 text-sm text-muted">
          {t('listings.seller.sellingAs', { name: organisation?.name })}
        </p>
      )}

      {props.mode === 'create' && newSeller && (
        <section className="rounded-card border border-line bg-surface p-4 shadow-card">
          {newSeller ? (
            <>
              <p>
                {t('listings.seller.willSellAs', {
                  name: sellerName || user?.name,
                  type: typeName(sellerType),
                  phone: `${t('auth.countryCode')} ${sellerPhone}`,
                })}
              </p>
              <p className="mt-1 text-sm text-muted">{t('listings.seller.note')}</p>
              {changingSeller ? (
                <div className="mt-3 space-y-3">
                  <TextField
                    label={t('listings.seller.name')}
                    autoComplete="organization"
                    value={sellerName}
                    onChange={(event) => {
                      setSellerName(event.target.value);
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
                      value={sellerType}
                      onChange={(event) => setSellerType(event.target.value as BusinessType)}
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
                    value={sellerPhone}
                    onValueChange={(value) => {
                      setSellerPhone(value);
                      clear('business.phone');
                    }}
                    error={
                      fields['business.phone']
                        ? fieldMessage(t, 'phone', fields['business.phone'])
                        : undefined
                    }
                  />
                  <Button variant="secondary" onClick={() => setChangingSeller(false)}>
                    {t('listings.seller.keep')}
                  </Button>
                </div>
              ) : (
                <div className="mt-2">
                  <Button variant="secondary" onClick={() => setChangingSeller(true)}>
                    {t('listings.seller.change')}
                  </Button>
                </div>
              )}
            </>
          ) : null}
        </section>
      )}

      <FormSection title={t('listings.form.sectionWhat')}>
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
                  setValues({});
                  clear('commodityId');
                }}
                aria-invalid={fields.commodityId ? true : undefined}
                aria-describedby={fields.commodityId ? `${formId}-commodity-error` : undefined}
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
                <p
                  id={`${formId}-commodity-error`}
                  className="mt-1 text-sm font-semibold text-danger"
                >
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
                ? t('listings.form.quantityWith', { unit: unitName(unit) })
                : t('listings.form.quantity')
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
                ? t('listings.form.priceWith', { unit: unitName(unit) })
                : t('listings.form.price')
            }
            inputMode="decimal"
            autoComplete="off"
            prefix="₹"
            value={price}
            onChange={(event) => {
              setPrice(event.target.value);
              clear('pricePerUnit');
            }}
            error={text.code(fields.pricePerUnit)}
          />
        </div>

        {commodity && attributes.length > 0 && (
          <fieldset className="space-y-4 rounded-lg border border-line p-3">
            <legend className="px-1 font-semibold">{t('listings.form.qualityTitle')}</legend>
            {attributes.map((a) => {
              const key = `attributes.${a.key}`;
              // Some names already have the unit ("Fat %"): then it is not added again.
              const shownName = text.name(a);
              const label =
                a.unitLabel && !shownName.includes(a.unitLabel)
                  ? `${shownName} (${a.unitLabel})`
                  : shownName;
              const hint = [
                a.isRequired ? t('listings.form.required') : t('listings.form.optional'),
                a.type === 'NUMBER' ? rangeHint(a) : '',
              ]
                .filter(Boolean)
                .join('. ');
              const change = (value: string) => {
                setValues((old) => ({ ...old, [a.key]: value }));
                clear(key);
              };
              if (a.type === 'NUMBER') {
                return (
                  <TextField
                    key={a.id}
                    label={label}
                    hint={hint}
                    inputMode="decimal"
                    autoComplete="off"
                    value={values[a.key] ?? ''}
                    onChange={(event) => change(event.target.value)}
                    error={text.code(fields[key])}
                  />
                );
              }
              return (
                <div key={a.id}>
                  <label htmlFor={`${formId}-${a.key}`} className="block font-semibold">
                    {label}
                  </label>
                  <select
                    id={`${formId}-${a.key}`}
                    value={values[a.key] ?? ''}
                    onChange={(event) => change(event.target.value)}
                    aria-invalid={fields[key] ? true : undefined}
                    aria-describedby={`${formId}-${a.key}-hint`}
                    className={SELECT_CLASS(Boolean(fields[key]))}
                  >
                    <option value="">{t('listings.form.notGiven')}</option>
                    {(a.options ?? []).map((o) => (
                      <option key={o.value} value={o.value}>
                        {i18n.language === 'hi' && o.labelHi ? o.labelHi : o.label}
                      </option>
                    ))}
                  </select>
                  <p id={`${formId}-${a.key}-hint`} className="mt-1 text-sm text-muted">
                    {hint}
                    {fields[key] && (
                      <span className="block font-semibold text-danger">
                        {text.code(fields[key])}
                      </span>
                    )}
                  </p>
                </div>
              );
            })}
          </fieldset>
        )}
      </FormSection>

      <FormSection title={t('listings.form.sectionWhere')}>
        {collapsed ? (
          <PlaceSummary line={startLine} onChange={() => setChangingPlace(true)} />
        ) : (
          <div>
            <p className="font-semibold">{t('listings.form.place')}</p>
            <p className="text-sm text-muted">{t('listings.form.placeHint')}</p>
            <div className="mt-1">
              <LocationPicker
                value={locationId}
                onChange={onPlaceChange}
                requiredLevel="VILLAGE"
                error={text.code(fields.locationId)}
              />
            </div>
          </div>
        )}
      </FormSection>

      <FormSection title={t('listings.form.sectionExtra')}>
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

        <div>
          <TextField
            label={t('listings.form.availableUntil')}
            hint={t('listings.form.availableUntilHint')}
            type="date"
            min={todayInIndia()}
            value={availableUntil}
            onChange={(event) => {
              setAvailableUntil(event.target.value);
              clear('availableUntil');
            }}
            error={text.code(fields.availableUntil)}
          />
          {availableUntil !== '' && (
            <div className="mt-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setAvailableUntil('');
                  clear('availableUntil');
                }}
              >
                {t('listings.form.removeDate')}
              </Button>
            </div>
          )}
        </div>
      </FormSection>

      <FormBar>
        {props.mode === 'create' ? (
          <>
            <Button
              type="submit"
              variant="secondary"
              disabled={submitting}
              className="flex-1"
              onClick={() => {
                choosePublish(false);
              }}
            >
              {submitting && !wantsPublish ? t('auth.pleaseWait') : t('listings.form.saveDraft')}
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="flex-1"
              onClick={() => {
                choosePublish(true);
              }}
            >
              {submitting && wantsPublish ? t('auth.pleaseWait') : t('listings.form.savePublish')}
            </Button>
          </>
        ) : (
          <>
            <Button type="submit" disabled={submitting || !changed} className="flex-1">
              {submitting ? t('auth.pleaseWait') : t('listings.form.save')}
            </Button>
            <Button
              variant="secondary"
              disabled={submitting}
              onClick={props.onCancel}
              className="flex-1"
            >
              {t('listings.form.cancel')}
            </Button>
          </>
        )}
      </FormBar>
    </form>
  );
}
