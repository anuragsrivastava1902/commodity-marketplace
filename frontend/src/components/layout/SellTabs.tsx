import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';

// The two pages of the Sell menu item: My listings and My requirements. The tab is the address
// (/listings or /requirements), so a reload and the back button keep it.
export function SellTabs() {
  const { t } = useTranslation();
  const tabs = [
    { to: '/listings', label: t('sell.listings') },
    { to: '/requirements', label: t('sell.requirements') },
  ];

  return (
    <nav aria-label={t('sell.label')} className="mb-4 flex gap-2">
      {tabs.map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) =>
            `flex min-h-11 flex-1 items-center justify-center rounded-lg border px-3 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
              isActive
                ? 'border-primary-600 bg-primary-600 text-white'
                : 'border-line bg-surface text-primary-700'
            }`
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
