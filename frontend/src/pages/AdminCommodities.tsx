import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createAttribute,
  createCommodity,
  createUnit,
  updateAttribute,
  updateCommodity,
  updateUnit,
  type Attribute,
  type AttributeInput,
  type Commodity,
  type Unit,
} from '../api/commodities';
import { getErrorMessage } from '../api/errorMessage';
import { AttributeForm, type AttributeValues } from '../components/commodities/AttributeForm';
import { CommodityForm, type CommodityValues } from '../components/commodities/CommodityForm';
import { unitText, useShownName } from '../components/commodities/problems';
import { UnitForm, type UnitValues } from '../components/commodities/UnitForm';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useCommodityData } from '../hooks/useCommodityData';
import { usePageTitle } from '../hooks/usePageTitle';

const Badge = ({ children, danger = false }: { children: string; danger?: boolean }) => (
  <span
    className={`rounded-full px-2 py-0.5 text-sm font-semibold ${
      danger ? 'border border-danger text-danger' : 'bg-line text-muted'
    }`}
  >
    {children}
  </span>
);

// The saved values of a number or a choice, as a short line.
function AttributeSummary({ attribute }: { attribute: Attribute }) {
  const { t, i18n } = useTranslation();
  const hi = i18n.language === 'hi';
  const label = attribute.unitLabel ? ` ${attribute.unitLabel}` : '';

  if (attribute.type === 'CHOICE') {
    return (
      <p className="mt-1 break-words">
        {(attribute.options ?? []).map((o) => (hi && o.labelHi ? o.labelHi : o.label)).join(', ')}
      </p>
    );
  }
  const { min, max } = attribute;
  const range =
    min !== null && max !== null
      ? t('commodities.attribute.range', { min, max })
      : min !== null
        ? t('commodities.attribute.rangeFrom', { min })
        : max !== null
          ? t('commodities.attribute.rangeTo', { max })
          : '';
  return range ? <p className="mt-1">{`${range}${label}`}</p> : null;
}

type Notice = { scope: string } | null;

// Admin only: units, commodities and the quality details of each commodity.
export function AdminCommodities() {
  const { t, i18n } = useTranslation();
  usePageTitle(t('commodities.title'));
  const shown = useShownName();
  const hi = i18n.language === 'hi';
  const { loading, error, units, commodities, reload, retry } = useCommodityData();

  const [openId, setOpenId] = useState<string | null>(null);
  // What is being changed: 'c:<id>' a commodity, 'a:<id>' an attribute, 'u:<id>' a unit.
  const [editing, setEditing] = useState<string | null>(null);
  const [addingAttributeTo, setAddingAttributeTo] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  // Changes after each add, so the add forms start empty again.
  const [addCount, setAddCount] = useState(0);

  const done = (scope: string, stopEditing = true) => {
    if (stopEditing) {
      setEditing(null);
      setAddingAttributeTo(null);
    }
    setNotice({ scope });
    setAddCount((n) => n + 1);
    reload();
  };

  async function addUnit(v: UnitValues) {
    await createUnit({
      name: v.name.trim(),
      nameHi: v.nameHi.trim() || null,
      symbol: v.symbol.trim(),
    });
    done('add-unit', false);
  }

  async function changeUnit(unit: Unit, v: UnitValues) {
    const input: Parameters<typeof updateUnit>[1] = {};
    if (v.name.trim() !== unit.name) input.name = v.name.trim();
    if (v.nameHi.trim() !== (unit.nameHi ?? '')) input.nameHi = v.nameHi.trim() || null;
    if (v.symbol.trim() !== unit.symbol) input.symbol = v.symbol.trim();
    if (v.isActive !== unit.isActive) input.isActive = v.isActive;
    if (Object.keys(input).length > 0) await updateUnit(unit.id, input);
    done(`u:${unit.id}`);
  }

  async function addCommodity(v: CommodityValues) {
    const created = await createCommodity({
      code: v.code.trim(),
      name: v.name.trim(),
      nameHi: v.nameHi.trim() || null,
      unitId: v.unitId,
    });
    setOpenId(created.id);
    done('add-commodity', false);
  }

  async function changeCommodity(c: Commodity, v: CommodityValues) {
    const input: Parameters<typeof updateCommodity>[1] = {};
    if (v.name.trim() !== c.name) input.name = v.name.trim();
    if (v.nameHi.trim() !== (c.nameHi ?? '')) input.nameHi = v.nameHi.trim() || null;
    if (v.unitId !== c.unit.id) input.unitId = v.unitId;
    if (v.isActive !== c.isActive) input.isActive = v.isActive;
    if (Object.keys(input).length > 0) await updateCommodity(c.id, input);
    done(`c:${c.id}`);
  }

  async function addAttribute(commodityId: string, v: AttributeValues) {
    const input: AttributeInput = {
      key: v.key,
      name: v.name,
      type: v.type,
      isRequired: v.isRequired,
      ...(v.nameHi ? { nameHi: v.nameHi } : {}),
      ...(v.sortOrder ? { sortOrder: Number(v.sortOrder) } : {}),
    };
    if (v.type === 'NUMBER') {
      if (v.unitLabel) input.unitLabel = v.unitLabel;
      if (v.min !== '') input.min = Number(v.min);
      if (v.max !== '') input.max = Number(v.max);
    } else {
      input.options = v.options;
    }
    await createAttribute(commodityId, input);
    done(`add-attribute:${commodityId}`);
  }

  async function changeAttribute(commodityId: string, a: Attribute, v: AttributeValues) {
    const input: Parameters<typeof updateAttribute>[2] = {};
    if (v.name !== a.name) input.name = v.name;
    if (v.nameHi !== (a.nameHi ?? '')) input.nameHi = v.nameHi || null;
    if (v.isRequired !== a.isRequired) input.isRequired = v.isRequired;
    if (v.isActive !== a.isActive) input.isActive = v.isActive;
    if (v.sortOrder !== '' && Number(v.sortOrder) !== a.sortOrder) {
      input.sortOrder = Number(v.sortOrder);
    }
    if (a.type === 'NUMBER') {
      if (v.unitLabel !== (a.unitLabel ?? '')) input.unitLabel = v.unitLabel || null;
      const min = v.min === '' ? null : Number(v.min);
      const max = v.max === '' ? null : Number(v.max);
      if (min !== a.min) input.min = min;
      if (max !== a.max) input.max = max;
    } else if (JSON.stringify(v.options) !== JSON.stringify(a.options ?? [])) {
      input.options = v.options;
    }
    if (Object.keys(input).length > 0) await updateAttribute(commodityId, a.id, input);
    done(`a:${a.id}`);
  }

  const savedNote = (scope: string, text: string) =>
    notice?.scope === scope && (
      <p role="status" className="mt-3 font-semibold text-primary-700">
        {text}
      </p>
    );

  return (
    <>
      <h1 className="text-2xl font-bold">{t('commodities.title')}</h1>
      <p className="mt-1 text-muted">{t('commodities.intro')}</p>

      {loading && (
        <p role="status" className="mt-4 text-muted">
          {t('common.loading')}
        </p>
      )}

      {error != null && (
        <Card className="mt-4" role="alert">
          <p className="font-semibold">{getErrorMessage(t, error)}</p>
          <div className="mt-3">
            <Button variant="secondary" onClick={retry}>
              {t('commodities.tryAgain')}
            </Button>
          </div>
        </Card>
      )}

      {!loading && error == null && (
        <>
          <h2 className="mt-6 text-xl font-bold">{t('commodities.commoditiesTitle')}</h2>
          {commodities.length === 0 ? (
            <p role="status" className="mt-3 text-muted">
              {t('commodities.empty')}
            </p>
          ) : (
            <ul aria-label={t('commodities.commoditiesTitle')} className="mt-3 space-y-3">
              {commodities.map((c) => {
                const open = openId === c.id;
                return (
                  <li key={c.id}>
                    <Card>
                      {editing === `c:${c.id}` ? (
                        <CommodityForm
                          key={c.id}
                          commodity={c}
                          units={units}
                          onSubmit={(v) => changeCommodity(c, v)}
                          onCancel={() => setEditing(null)}
                        />
                      ) : (
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-lg font-semibold break-words">{shown(c)}</p>
                            {hi && c.nameHi && <p className="break-words text-muted">{c.name}</p>}
                            <div className="mt-1 flex flex-wrap gap-2">
                              <Badge>{c.code}</Badge>
                              <Badge>{unitText(c.unit, hi)}</Badge>
                              {!c.isActive && <Badge danger>{t('commodities.off')}</Badge>}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              variant="secondary"
                              aria-expanded={open}
                              aria-label={
                                t(open ? 'commodities.close' : 'commodities.open') + `: ${c.name}`
                              }
                              onClick={() => {
                                setOpenId(open ? null : c.id);
                                setEditing(null);
                                setAddingAttributeTo(null);
                                setNotice(null);
                              }}
                            >
                              {t(open ? 'commodities.close' : 'commodities.open')}
                            </Button>
                            <Button
                              variant="secondary"
                              aria-label={t('commodities.commodity.editLabel', { name: c.name })}
                              onClick={() => {
                                setEditing(`c:${c.id}`);
                                setNotice(null);
                              }}
                            >
                              {t('commodities.edit')}
                            </Button>
                          </div>
                        </div>
                      )}
                      {editing !== `c:${c.id}` && savedNote(`c:${c.id}`, t('commodities.saved'))}

                      {open && (
                        <section
                          aria-label={t('commodities.commodity.detailsLabel', { name: c.name })}
                          className="mt-4 border-t border-line pt-4"
                        >
                          <h3 className="text-lg font-semibold">
                            {t('commodities.commodity.attributesTitle')}
                          </h3>
                          {c.attributes.length === 0 ? (
                            <p role="status" className="mt-2 text-muted">
                              {t('commodities.commodity.noAttributes')}
                            </p>
                          ) : (
                            <ul className="mt-2 space-y-3">
                              {c.attributes.map((a) => (
                                <li key={a.id} className="rounded-lg border border-line p-3">
                                  {editing === `a:${a.id}` ? (
                                    <AttributeForm
                                      key={a.id}
                                      attribute={a}
                                      onSubmit={(v) => changeAttribute(c.id, a, v)}
                                      onCancel={() => setEditing(null)}
                                    />
                                  ) : (
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                      <div className="min-w-0">
                                        <p className="font-semibold break-words">{shown(a)}</p>
                                        <div className="mt-1 flex flex-wrap gap-2">
                                          <Badge>{a.key}</Badge>
                                          <Badge>
                                            {t(`commodities.attribute.types.${a.type}`)}
                                          </Badge>
                                          {a.isRequired && (
                                            <Badge>
                                              {t('commodities.attribute.requiredBadge')}
                                            </Badge>
                                          )}
                                          {!a.isActive && (
                                            <Badge danger>{t('commodities.off')}</Badge>
                                          )}
                                        </div>
                                        <AttributeSummary attribute={a} />
                                      </div>
                                      <Button
                                        variant="secondary"
                                        aria-label={t('commodities.attribute.editLabel', {
                                          name: a.name,
                                        })}
                                        onClick={() => {
                                          setEditing(`a:${a.id}`);
                                          setAddingAttributeTo(null);
                                          setNotice(null);
                                        }}
                                      >
                                        {t('commodities.edit')}
                                      </Button>
                                    </div>
                                  )}
                                  {editing !== `a:${a.id}` &&
                                    savedNote(`a:${a.id}`, t('commodities.saved'))}
                                </li>
                              ))}
                            </ul>
                          )}

                          <div className="mt-4">
                            {addingAttributeTo === c.id ? (
                              <AttributeForm
                                key={`add-${c.id}-${addCount}`}
                                attribute={null}
                                onSubmit={(v) => addAttribute(c.id, v)}
                                onCancel={() => setAddingAttributeTo(null)}
                              />
                            ) : (
                              <Button
                                variant="secondary"
                                className="w-full"
                                onClick={() => {
                                  setAddingAttributeTo(c.id);
                                  setEditing(null);
                                  setNotice(null);
                                }}
                              >
                                {t('commodities.commodity.addAttribute')}
                              </Button>
                            )}
                            {savedNote(`add-attribute:${c.id}`, t('commodities.added'))}
                          </div>
                        </section>
                      )}
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}

          <Card className="mt-4">
            <CommodityForm
              key={`add-commodity-${addCount}`}
              commodity={null}
              units={units}
              onSubmit={addCommodity}
            />
            {savedNote('add-commodity', t('commodities.added'))}
          </Card>

          <h2 className="mt-8 text-xl font-bold">{t('commodities.unitsTitle')}</h2>
          {units.length === 0 ? (
            <p role="status" className="mt-3 text-muted">
              {t('commodities.empty')}
            </p>
          ) : (
            <ul aria-label={t('commodities.unitsTitle')} className="mt-3 space-y-3">
              {units.map((u) => (
                <li key={u.id}>
                  <Card>
                    {editing === `u:${u.id}` ? (
                      <UnitForm
                        key={u.id}
                        unit={u}
                        onSubmit={(v) => changeUnit(u, v)}
                        onCancel={() => setEditing(null)}
                      />
                    ) : (
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-lg font-semibold break-words">{unitText(u, hi)}</p>
                          {hi && u.nameHi && <p className="break-words text-muted">{u.name}</p>}
                          {!u.isActive && (
                            <div className="mt-1">
                              <Badge danger>{t('commodities.off')}</Badge>
                            </div>
                          )}
                        </div>
                        <Button
                          variant="secondary"
                          aria-label={t('commodities.unit.editLabel', { name: u.name })}
                          onClick={() => {
                            setEditing(`u:${u.id}`);
                            setNotice(null);
                          }}
                        >
                          {t('commodities.edit')}
                        </Button>
                      </div>
                    )}
                    {editing !== `u:${u.id}` && savedNote(`u:${u.id}`, t('commodities.saved'))}
                  </Card>
                </li>
              ))}
            </ul>
          )}

          <Card className="mt-4">
            <UnitForm key={`add-unit-${addCount}`} unit={null} onSubmit={addUnit} />
            {savedNote('add-unit', t('commodities.added'))}
          </Card>
        </>
      )}
    </>
  );
}
