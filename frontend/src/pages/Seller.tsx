import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getErrorMessage } from '../api/errorMessage';
import { getMarketplace, type Listing } from '../api/listings';
import { getSeller, type Seller as SellerData } from '../api/sellers';
import { useAuth } from '../auth/AuthContext';
import { MarketCard } from '../components/listings/MarketCard';
import { BusinessRequirements } from '../components/requirements/SellerRequirements';
import { PhoneBlock } from '../components/listings/PhoneBlock';
import { useListingText } from '../components/listings/problems';
import { Button } from '../components/ui/Button';
import { ButtonLink } from '../components/ui/ButtonLink';
import { Card } from '../components/ui/Card';
import { usePageTitle } from '../hooks/usePageTitle';

const PAGE_SIZE = 12;

type SellerResult =
  | { key: string; status: 'ok'; seller: SellerData }
  | { key: string; status: 'error'; error: unknown };

type ListResult =
  | { key: string; status: 'ok'; listings: Listing[]; total: number }
  | { key: string; status: 'error'; error: unknown };

// The public page of one seller (no login needed): who the seller is, the phone for logged-in
// people, and all the open listings of this business.
export function Seller() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const text = useListingText();
  const { status: authStatus } = useAuth();

  // ---- the seller (asked again after a login, so the phone shows up) ----
  const [attempt, setAttempt] = useState(0);
  const [sellerResult, setSellerResult] = useState<SellerResult | null>(null);
  const sellerKey = `${id}|${authStatus}|${attempt}`;
  useEffect(() => {
    // Wait until we know if the person is logged in, or a logged-in person would first be
    // treated as a visitor.
    if (authStatus === 'loading') return;
    const controller = new AbortController();
    getSeller(id, controller.signal)
      .then((seller) => {
        if (!controller.signal.aborted) setSellerResult({ key: sellerKey, status: 'ok', seller });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setSellerResult({ key: sellerKey, status: 'error', error });
      });
    return () => controller.abort();
  }, [id, sellerKey, authStatus]);

  // ---- the open listings, "Show more" adds the next page ----
  const [page, setPage] = useState({ id, number: 1 });
  const pageNumber = page.id === id ? page.number : 1;
  const [listAttempt, setListAttempt] = useState(0);
  const [listResult, setListResult] = useState<ListResult | null>(null);
  const listKey = `${id}|${pageNumber}|${listAttempt}`;
  useEffect(() => {
    const controller = new AbortController();
    getMarketplace({ page: pageNumber, pageSize: PAGE_SIZE, sellerId: id }, controller.signal)
      .then((answer) => {
        if (controller.signal.aborted) return;
        setListResult((old) => ({
          key: listKey,
          status: 'ok',
          listings:
            pageNumber > 1 && old?.status === 'ok' && old.key.startsWith(`${id}|`)
              ? [...old.listings, ...answer.listings]
              : answer.listings,
          total: answer.meta.total,
        }));
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setListResult({ key: listKey, status: 'error', error });
      });
    return () => controller.abort();
  }, [id, listKey, pageNumber]);

  const current = sellerResult !== null && sellerResult.key === sellerKey ? sellerResult : null;
  const seller = current?.status === 'ok' ? current.seller : null;
  usePageTitle(seller ? seller.name : t('seller.title'));

  // "Back" goes to the page the person came from. If the page was opened directly (a shared
  // link), there is nothing to go back to, so it goes to the marketplace.
  const cameFromHere = location.key !== 'default';
  const back = cameFromHere ? (
    <button
      type="button"
      onClick={() => navigate(-1)}
      className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline"
    >
      {t('seller.back')}
    </button>
  ) : (
    <Link
      to="/marketplace"
      className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline"
    >
      {t('marketplace.detail.back')}
    </Link>
  );

  if (current === null) {
    return (
      <>
        {back}
        <p role="status" className="mt-4 text-muted">
          {t('common.loading')}
        </p>
      </>
    );
  }

  if (current.status === 'error') {
    const missing = current.error instanceof ApiError && current.error.status === 404;
    return (
      <>
        {back}
        <Card className="mt-4" role="alert">
          {missing ? (
            <>
              <h1 className="text-xl font-bold">{t('seller.notFound')}</h1>
              <p className="mt-1">{t('seller.notFoundText')}</p>
            </>
          ) : (
            <>
              <p className="font-semibold">{getErrorMessage(t, current.error)}</p>
              <div className="mt-3">
                <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
                  {t('common.tryAgain')}
                </Button>
              </div>
            </>
          )}
        </Card>
      </>
    );
  }

  const data = current.seller;
  const since = new Intl.DateTimeFormat(i18n.language, { month: 'long', year: 'numeric' }).format(
    new Date(data.memberSince),
  );
  const listCurrent = listResult !== null && listResult.key === listKey ? listResult : null;
  const sameSeller = listResult !== null && listResult.key.startsWith(`${id}|`);
  const shown = listResult?.status === 'ok' && sameSeller ? listResult.listings : [];
  const total = listResult?.status === 'ok' && sameSeller ? listResult.total : 0;
  const listFailed = listCurrent?.status === 'error' ? listCurrent.error : null;
  const listLoading = listCurrent === null && !(shown.length > 0 && pageNumber > 1);

  return (
    <>
      {back}
      <Card className="mt-4">
        <h1 className="text-2xl font-bold break-words">{data.name}</h1>
        <p className="text-sm text-muted">{t(`business.types.${data.businessType}`)}</p>
        <p className="mt-2">
          {t('marketplace.detail.sellerPlace')}: {text.place(data.location)}
        </p>
        <p className="mt-1 text-sm text-muted">{t('seller.memberSince', { date: since })}</p>
        <p className="mt-1 text-sm text-muted">
          {t('seller.openCount', { count: data.openListingsCount })}
        </p>

        {data.isMine ? (
          <div className="mt-3">
            <p className="font-semibold">{t('seller.mine')}</p>
            <div className="mt-2">
              <ButtonLink to="/listings" variant="secondary">
                {t('seller.manage')}
              </ButtonLink>
            </div>
          </div>
        ) : (
          <PhoneBlock phone={data.phone} source={{ type: 'SELLER', id: data.id }} />
        )}
      </Card>

      <h2 className="mt-6 text-xl font-bold">{t('seller.listingsTitle')}</h2>

      {listLoading && listFailed === null && (
        <p role="status" className="mt-2 text-muted">
          {t('common.loading')}
        </p>
      )}

      {listFailed !== null && (
        <Card className="mt-2" role="alert">
          <p className="font-semibold">{getErrorMessage(t, listFailed)}</p>
          <div className="mt-3">
            <Button variant="secondary" onClick={() => setListAttempt((n) => n + 1)}>
              {t('common.tryAgain')}
            </Button>
          </div>
        </Card>
      )}

      {!listLoading && listFailed === null && shown.length === 0 && (
        <p className="mt-2 text-muted">{t('seller.noListings')}</p>
      )}

      {shown.length > 0 && (
        <ul className="mt-2 space-y-3">
          {shown.map((listing) => (
            <MarketCard key={listing.id} listing={listing} showSeller={false} />
          ))}
        </ul>
      )}

      {shown.length > 0 && shown.length < total && (
        <div className="mt-4">
          <Button
            variant="secondary"
            disabled={listCurrent === null}
            onClick={() => setPage({ id, number: pageNumber + 1 })}
            className="w-full"
          >
            {listCurrent === null ? t('auth.pleaseWait') : t('marketplace.showMore')}
          </Button>
        </div>
      )}
      <BusinessRequirements businessId={data.id} />
    </>
  );
}
