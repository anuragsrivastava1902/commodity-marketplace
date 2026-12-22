import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { getMarketplace, type Listing } from '../../api/listings';
import { getRequirements, type Requirement } from '../../api/requirements';
import { useListingText } from '../listings/problems';
import { useUnitName } from '../market/DetailParts';
import { OwnerCard } from '../market/OwnerCard';
import { ArrowRightIcon } from '../ui/icons';
import { useQuiet } from './useQuiet';

const SHOWN = 3;

type Deal =
  | { kind: 'stock'; at: string; item: Listing }
  | { kind: 'requirement'; at: string; item: Requirement };

// The newest stock and the newest requirements together, newest first. If one of the two
// cannot be loaded the other is still shown.
async function loadDeals(signal: AbortSignal): Promise<Deal[]> {
  const [stock, wanted] = await Promise.allSettled([
    getMarketplace({ page: 1, pageSize: SHOWN }, signal),
    getRequirements({ page: 1, pageSize: SHOWN }, signal),
  ]);
  const deals: Deal[] = [
    ...(stock.status === 'fulfilled'
      ? stock.value.listings.map((item): Deal => ({
          kind: 'stock',
          at: item.publishedAt ?? item.createdAt,
          item,
        }))
      : []),
    ...(wanted.status === 'fulfilled'
      ? wanted.value.requirements.map((item): Deal => ({
          kind: 'requirement',
          at: item.postedAt,
          item,
        }))
      : []),
  ];
  return deals.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, SHOWN);
}

export function LatestDeals() {
  const { t } = useTranslation();
  const text = useListingText();
  const unitName = useUnitName();
  const deals = useQuiet(loadDeals);
  if (!deals || deals.length === 0) return null;

  return (
    <section aria-labelledby="home-deals" className="mt-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="home-deals" className="text-lg font-bold">
          {t('home.latestDeals')}
        </h2>
        <Link
          to="/marketplace"
          className="inline-flex min-h-11 items-center gap-1 font-semibold text-primary-700"
        >
          {t('home.seeAll')} <ArrowRightIcon size={16} />
        </Link>
      </div>
      <ul className="mt-1 space-y-3">
        {deals.map((deal) => {
          if (deal.kind === 'stock') {
            const l = deal.item;
            const unit = unitName(l.unit);
            return (
              <OwnerCard
                key={`s-${l.id}`}
                to={`/marketplace/${l.id}`}
                code={l.commodity.code}
                name={text.name(l.commodity)}
                badge={
                  <span className="rounded-full bg-primary-100 px-2 py-0.5 text-sm font-semibold text-primary-700">
                    {t('home.stock')}
                  </span>
                }
                info={`${t('listings.quantityLine', { quantity: l.quantityAvailable, unit })} · ${t('listings.priceSlash', { price: l.pricePerUnit, unit })}`}
                place={text.place(l.location)}
                date={null}
              />
            );
          }
          const r = deal.item;
          const unit = unitName(r.unit);
          return (
            <OwnerCard
              key={`r-${r.id}`}
              to={`/marketplace/requirements/${r.id}`}
              code={r.commodity.code}
              name={text.name(r.commodity)}
              badge={
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-sm font-semibold text-accent-ink">
                  {t('home.requirement')}
                </span>
              }
              info={
                r.expectedPricePerUnit !== null
                  ? `${t('listings.quantityLine', { quantity: r.quantity, unit })} · ${t('listings.priceSlash', { price: r.expectedPricePerUnit, unit })}`
                  : `${t('listings.quantityLine', { quantity: r.quantity, unit })} · ${t(`requirements.frequency.${r.frequency}`)}`
              }
              place={text.place(r.location)}
              date={null}
            />
          );
        })}
      </ul>
    </section>
  );
}
