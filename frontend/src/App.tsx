import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './auth/AuthProvider';
import { PushSync } from './push/PushSync';
import { AppRoutes } from './routes';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <PushSync />
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
