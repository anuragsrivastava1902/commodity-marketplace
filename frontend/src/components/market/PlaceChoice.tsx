import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Organisation } from '../../api/organisations';
import { useAuth } from '../../auth/AuthContext';
import { useMyOrganisation } from '../../hooks/useMyOrganisation';
import { LocationPicker } from '../form/LocationPicker';
import { ChevronRightIcon } from '../ui/icons';

interface Pill {
  id: string;
  label: string;
}

// The Place part of the Filters sheet: one tap for "my village / block / district" or "all
// areas". The four boxes (state, district, block, village) open only on "Choose another place".
function PlacePills({
  draftPlaceId,
  onDraftPlace,
  mine,
  waiting,
}: {
  draftPlaceId: string;
  onDraftPlace: (id: string) => void;
  // The places of my business (village, block, district), when they are known.
  mine: Pill[];
  // The business is still loading: do not decide anything about the chosen place yet.
  waiting: boolean;
}) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  const pills: Pill[] = [...mine, { id: '', label: t('marketplace.areaAll') }];
  // A place that is none of the pills (another village, or a state) shows the boxes at once.
  const other = !waiting && !pills.some((p) => p.id === draftPlaceId);
  const open = opened || other;

  return (
    <div>
      <p className="font-semibold">{t('marketplace.place')}</p>
      <div role="group" aria-label={t('marketplace.place')} className="mt-2 flex flex-wrap gap-2">
        {pills.map((p) => {
          const active = !other && p.id === draftPlaceId;
          return (
            <button
              key={p.id || 'all'}
              type="button"
              aria-pressed={active}
              onClick={() => {
                onDraftPlace(p.id);
                setOpened(false);
              }}
              className={`min-h-11 rounded-full border px-4 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                active
                  ? 'border-primary-600 bg-primary-100 text-primary-700'
                  : 'border-line bg-surface text-ink'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="filter-place-boxes"
        onClick={() => setOpened(!open)}
        className="mt-2 inline-flex min-h-11 items-center gap-1 font-semibold text-primary-700"
      >
        {t('marketplace.anotherPlace')}
        <ChevronRightIcon size={18} className={open ? '-rotate-90' : 'rotate-90'} />
      </button>
      {open && (
        <div id="filter-place-boxes" className="mt-1">
          <p className="text-sm text-muted">{t('marketplace.stopAnyLevel')}</p>
          <div className="mt-1">
            <LocationPicker
              value={draftPlaceId || null}
              onChange={(id) => onDraftPlace(id ?? '')}
              requiredLevel={null}
            />
          </div>
        </div>
      )}
    </div>
  );
}

// My village, my block and my district come from the village of my business. A person who is
// not logged in, or has no business, has only "All areas" (we do not know their place).
function MyPlaces(props: { draftPlaceId: string; onDraftPlace: (id: string) => void }) {
  const { t } = useTranslation();
  const { loading, organisation } = useMyOrganisation();
  return <PlacePills {...props} mine={minePills(t, organisation)} waiting={loading} />;
}

function minePills(
  t: (
    key: 'marketplace.areaVillage' | 'marketplace.areaBlock' | 'marketplace.areaDistrict',
  ) => string,
  organisation: Organisation | null,
): Pill[] {
  if (!organisation) return [];
  const at = (type: string) => organisation.location.path.find((p) => p.type === type)?.id;
  const village = organisation.location.id;
  const block = at('BLOCK');
  const district = at('DISTRICT');
  return [
    { id: village, label: t('marketplace.areaVillage') },
    ...(block ? [{ id: block, label: t('marketplace.areaBlock') }] : []),
    ...(district ? [{ id: district, label: t('marketplace.areaDistrict') }] : []),
  ];
}

export function PlaceChoice(props: { draftPlaceId: string; onDraftPlace: (id: string) => void }) {
  const { status } = useAuth();
  if (status !== 'loggedIn') {
    return <PlacePills {...props} mine={[]} waiting={false} />;
  }
  return <MyPlaces {...props} />;
}
