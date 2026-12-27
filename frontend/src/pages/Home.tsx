import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { ActivityStrip } from '../components/home/ActivityStrip';
import { Categories } from '../components/home/Categories';
import { EnquiriesBanner } from '../components/home/EnquiriesBanner';
import { PushBanner } from '../components/home/PushBanner';
import { LatestDeals } from '../components/home/LatestDeals';
import { usePlaceLine } from '../components/form/FormParts';
import { ButtonLink } from '../components/ui/ButtonLink';
import { PinIcon, PlusCircleIcon } from '../components/ui/icons';
import { useMyOrganisation } from '../hooks/useMyOrganisation';
import { usePageTitle } from '../hooks/usePageTitle';

// "Namaste, Anurag" and the village of the business (only when there is a business).
function Welcome({ name }: { name: string }) {
  const { t } = useTranslation();
  const { organisation } = useMyOrganisation();
  const placeLine = usePlaceLine();
  return (
    <>
      <h1 className="text-2xl font-bold break-words">{t('home.hello', { name })}</h1>
      {organisation && (
        <p className="mt-2 inline-flex items-start gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-sm text-muted">
          <PinIcon size={16} className="mt-0.5 shrink-0" />
          <span>{placeLine(organisation.location.path)}</span>
        </p>
      )}
    </>
  );
}

// Home: a greeting, the two things to do, what is open for me, categories and the newest posts.
// Every part that needs data hides itself when it cannot load.
export function Home() {
  const { t } = useTranslation();
  usePageTitle(t('home.pageTitle'));
  const { status, user } = useAuth();
  const loggedIn = status === 'loggedIn' && user !== null;

  return (
    <>
      {loggedIn ? (
        <Welcome name={user.name} />
      ) : (
        <>
          <h1 className="text-2xl font-bold">{t('home.helloVisitor')}</h1>
          <p className="mt-1 text-muted">{t('home.intro')}</p>
        </>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <ButtonLink to="/listings/new" className="min-h-12 gap-2 px-2 text-center leading-tight">
          <PlusCircleIcon size={20} className="shrink-0" />
          {t('home.sellStock')}
        </ButtonLink>
        <ButtonLink
          to="/requirements/new"
          variant="wantedOutline"
          className="min-h-12 gap-2 px-2 text-center leading-tight"
        >
          <PlusCircleIcon size={20} className="shrink-0" />
          {t('requirements.postShort')}
        </ButtonLink>
      </div>

      {loggedIn && <EnquiriesBanner />}
      {loggedIn && <PushBanner />}
      {loggedIn && <ActivityStrip />}
      <Categories />
      <LatestDeals />
      <p className="mt-6 text-center">
        <Link
          to="/feedback"
          state={{ from: '/' }}
          className="inline-flex min-h-11 items-center px-3 font-semibold text-primary-700 underline"
        >
          {t('home.feedbackLink')}
        </Link>
      </p>
    </>
  );
}
