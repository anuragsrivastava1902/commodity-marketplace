import { Button } from './components/ui/Button';
import { Card } from './components/ui/Card';

// Temporary text. Step S2 moves all text into the translation files.
function App() {
  return (
    <main className="mx-auto max-w-3xl p-4">
      <h1 className="text-2xl font-bold">Village Commodity Marketplace</h1>
      <Card className="mt-4">
        <p className="text-muted">Buy and sell milk and other farm products near your village.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button>Browse the marketplace</Button>
          <Button variant="secondary" disabled>
            Coming soon
          </Button>
        </div>
      </Card>
    </main>
  );
}

export default App;
