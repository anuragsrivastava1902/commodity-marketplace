import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getChildren,
  getLocation,
  LOCATION_LEVELS,
  type Location,
  type LocationType,
} from '../../api/locations';
import { getErrorMessage } from '../../api/errorMessage';
import { Button } from '../ui/Button';

// The places the person chose, from the state down. Each item has at least its type.
type PathLike = ReadonlyArray<{ type: LocationType }>;

// True when the path reaches `requiredLevel` (or deeper). Forms use it so they do not repeat this.
export function isComplete(path: PathLike, requiredLevel: LocationType = 'VILLAGE') {
  const deepest = path.reduce((max, item) => Math.max(max, LOCATION_LEVELS.indexOf(item.type)), -1);
  return deepest >= LOCATION_LEVELS.indexOf(requiredLevel);
}

interface LocationPickerProps {
  // The id of the deepest chosen place, or null. A value at the start fills the boxes.
  value: string | null;
  // The id of the deepest chosen place (null when everything is cleared) and the chosen path.
  onChange: (id: string | null, path: Location[]) => void;
  // The deepest level the person must choose. It marks those boxes as required.
  // `null` = no box is required (a filter).
  requiredLevel?: LocationType | null;
  // The deepest level that is shown.
  maxLevel?: LocationType;
  // Admin only: also list places that are switched off.
  includeInactive?: boolean;
  disabled?: boolean;
  // Change `count` to ask the server again for the children of `parentId` (null = the states),
  // for example after the admin page added a place there.
  reload?: { parentId: string | null; count: number };
  // Text shown under the boxes when the choice is wrong. Marks the last box as invalid.
  error?: string;
}

type Entry = { status: 'ok'; places: Location[] } | { status: 'error'; error: unknown };

const rootKey = 'root';
const LEVEL_LABEL = {
  STATE: 'locations.level.STATE',
  DISTRICT: 'locations.level.DISTRICT',
  BLOCK: 'locations.level.BLOCK',
  VILLAGE: 'locations.level.VILLAGE',
} as const;

// Four dropdowns: State, District, Block, Village. A box appears when the one above has a value.
export function LocationPicker({
  value,
  onChange,
  requiredLevel = 'VILLAGE',
  maxLevel = 'VILLAGE',
  includeInactive = false,
  disabled = false,
  reload,
  error,
}: LocationPickerProps) {
  const { t, i18n } = useTranslation();
  const baseId = useId();
  const maxIndex = LOCATION_LEVELS.indexOf(maxLevel);
  const requiredIndex = requiredLevel === null ? -1 : LOCATION_LEVELS.indexOf(requiredLevel);

  // The ids chosen so far, from the state down.
  const [chosen, setChosen] = useState<string[]>([]);
  // The children of every place we have already asked for, kept so we never ask twice.
  const [cache, setCache] = useState<Record<string, Entry>>({});
  // Follows `value`. A change from outside (not made by the person) fills the boxes again.
  const [syncedValue, setSyncedValue] = useState<string | null>(null);
  const [pathTarget, setPathTarget] = useState<string | null>(value);
  const [pathAttempt, setPathAttempt] = useState(0);
  const [pathError, setPathError] = useState<unknown>(null);
  const [pathLoading, setPathLoading] = useState(value !== null);

  // A newer `reload.count` forgets the saved list of that parent, so it is asked for again.
  const [reloadSeen, setReloadSeen] = useState(reload?.count ?? 0);
  if (reload && reload.count !== reloadSeen) {
    setReloadSeen(reload.count);
    const key = reload.parentId ?? rootKey;
    setCache((old) => {
      const copy = { ...old };
      delete copy[key];
      return copy;
    });
  }

  if (value !== syncedValue) {
    setSyncedValue(value);
    if (value === null) {
      setChosen([]);
      setPathTarget(null);
      setPathLoading(false);
    } else if (value !== chosen[chosen.length - 1]) {
      setPathTarget(value);
      setPathLoading(true);
      setPathError(null);
    }
  }

  // The names of the chosen places (also from the cache, so Hindi can show without a new request).
  const byId = new Map<string, Location>();
  for (const entry of Object.values(cache)) {
    if (entry.status === 'ok') for (const place of entry.places) byId.set(place.id, place);
  }

  // Fill the boxes from `value`: ONE request for the path.
  useEffect(() => {
    if (pathTarget === null) return;
    const controller = new AbortController();
    getLocation(pathTarget, controller.signal)
      .then(({ path }) => {
        if (controller.signal.aborted) return;
        setChosen(path.slice(0, maxIndex + 1).map((item) => item.id));
        setPathLoading(false);
        setPathError(null);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setPathLoading(false);
        setPathError(reason);
      });
    return () => controller.abort();
  }, [pathTarget, pathAttempt, maxIndex]);

  // The boxes on screen: one for each level that has a parent chosen, down to maxLevel.
  const visible = Math.min(chosen.length + 1, maxIndex + 1);
  const parentKeys = Array.from({ length: visible }, (_, i) => (i === 0 ? rootKey : chosen[i - 1]));
  const missing = parentKeys.filter((key) => !(key in cache));
  const missingSignature = missing.join(',');

  const inflight = useRef(new Set<string>());
  const controllers = useRef(new Set<AbortController>());

  useEffect(() => {
    // Not while the path is being loaded: the right children are asked for after it.
    if (pathLoading || pathError) return;
    for (const key of missingSignature ? missingSignature.split(',') : []) {
      if (inflight.current.has(key)) continue;
      inflight.current.add(key);
      const controller = new AbortController();
      controllers.current.add(controller);
      getChildren(key === rootKey ? null : key, { includeInactive }, controller.signal)
        .then((places) => {
          if (controller.signal.aborted) return;
          setCache((old) => ({ ...old, [key]: { status: 'ok', places } }));
        })
        .catch((reason: unknown) => {
          if (controller.signal.aborted) return;
          setCache((old) => ({ ...old, [key]: { status: 'error', error: reason } }));
        })
        .finally(() => {
          inflight.current.delete(key);
          controllers.current.delete(controller);
        });
    }
  }, [missingSignature, includeInactive, pathLoading, pathError]);

  // When the picker goes away, cancel the requests that are still running.
  useEffect(() => {
    const running = controllers.current;
    const asked = inflight.current;
    return () => {
      for (const controller of running) controller.abort();
      running.clear();
      asked.clear();
    };
  }, []);

  function choose(level: number, id: string) {
    const next = id ? [...chosen.slice(0, level), id] : chosen.slice(0, level);
    setChosen(next);
    const deepest = next.length > 0 ? next[next.length - 1] : null;
    setSyncedValue(deepest); // This change comes from the person, so it is not "from outside".
    const path = next.flatMap((chosenId) => byId.get(chosenId) ?? []);
    onChange(deepest, path);
  }

  function retry(key: string) {
    setCache((old) => {
      const copy = { ...old };
      delete copy[key];
      return copy;
    });
  }

  function name(place: { name: string; nameHi: string | null }) {
    return i18n.language === 'hi' && place.nameHi ? place.nameHi : place.name;
  }

  const errorId = `${baseId}-error`;

  return (
    <div className="space-y-4">
      {pathError !== null && (
        <div role="alert">
          <p className="font-semibold text-danger">{getErrorMessage(t, pathError)}</p>
          <div className="mt-2">
            <Button
              variant="secondary"
              onClick={() => {
                setPathError(null);
                setPathLoading(true);
                setPathAttempt((n) => n + 1);
              }}
            >
              {t('common.tryAgain')}
            </Button>
          </div>
        </div>
      )}

      {pathError === null &&
        parentKeys.map((key, level) => {
          const type = LOCATION_LEVELS[level];
          const entry = cache[key];
          const selectId = `${baseId}-${type}`;
          const messageId = `${selectId}-message`;
          const loading = pathLoading || entry === undefined;
          const places = entry?.status === 'ok' ? entry.places : [];
          const isLast = level === visible - 1;
          const invalid = Boolean(error) && isLast;
          const empty = entry?.status === 'ok' && places.length === 0;
          const hasMessage = entry?.status === 'error' || empty;
          const describedBy =
            [hasMessage ? messageId : null, invalid ? errorId : null].filter(Boolean).join(' ') ||
            undefined;

          return (
            <div key={`${type}`}>
              <label htmlFor={selectId} className="block font-semibold">
                {t(LEVEL_LABEL[type])}
              </label>
              <select
                id={selectId}
                value={chosen[level] ?? ''}
                disabled={disabled || loading || entry?.status === 'error'}
                required={level <= requiredIndex}
                aria-invalid={invalid ? true : undefined}
                aria-describedby={describedBy}
                aria-busy={loading}
                onChange={(event) => choose(level, event.target.value)}
                className={`mt-1 min-h-11 w-full min-w-0 rounded-lg border bg-surface px-3 text-base focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:opacity-60 ${
                  invalid ? 'border-danger' : 'border-line'
                }`}
              >
                <option value="">{loading ? t('common.loading') : t('locations.select')}</option>
                {places.map((place) => (
                  <option key={place.id} value={place.id}>
                    {name(place)}
                  </option>
                ))}
              </select>

              {empty && (
                <p id={messageId} role="status" className="mt-1 text-sm text-muted">
                  {t('locations.empty')}
                </p>
              )}
              {entry?.status === 'error' && (
                <div id={messageId} role="alert" className="mt-1">
                  <p className="text-sm font-semibold text-danger">
                    {getErrorMessage(t, entry.error)}
                  </p>
                  <div className="mt-2">
                    <Button variant="secondary" onClick={() => retry(key)}>
                      {t('common.tryAgain')}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

      {error && (
        <p id={errorId} role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
