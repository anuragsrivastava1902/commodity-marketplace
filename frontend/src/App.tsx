import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from './components/layout/LanguageSwitcher';
import { Button } from './components/ui/Button';
import { Card } from './components/ui/Card';

// All visible text comes from src/locales/*.json. Step S3 moves the header into a layout.
function App() {
  const { t } = useTranslation();

  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 p-4">
          <p className="text-lg font-bold text-primary-700">{t('app.name')}</p>
          <LanguageSwitcher />
        </div>
      </header>
      <main className="mx-auto max-w-3xl p-4">
        <h1 className="text-2xl font-bold">{t('app.name')}</h1>
        <Card className="mt-4">
          <p className="text-muted">{t('home.intro')}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button>{t('home.browse')}</Button>
            <Button variant="secondary" disabled>
              {t('common.comingSoon')}
            </Button>
          </div>
        </Card>
      </main>
    </>
  );
}

export default App;
