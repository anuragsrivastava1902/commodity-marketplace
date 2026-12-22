import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';

// The two pages of the Sell menu item: My listings and My requirements, as one grey pill with
// the open page in white (so it is not a second pair of green buttons). The tab is the address
// (/listings or /requirements), so a reload and the back button keep it.
export function SellTabs() {
  const { t } = useTranslation();
  const tabs = [
    { to: '/listings', label: t('sell.listings') },
    { to: '/requirements', label: t('sell.requirements') },
  ];

  return (
    <nav aria-label={t('sell.label')} className="mb-4 flex gap-1 rounded-full bg-line p-1">
      {tabs.map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) =>
            `flex min-h-11 flex-1 items-center justify-center rounded-full px-3 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
              isActive ? 'bg-surface text-ink shadow-card' : 'text-muted'
            }`
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
