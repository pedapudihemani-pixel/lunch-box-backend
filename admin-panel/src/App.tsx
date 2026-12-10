import { AuthProvider, useAuth } from './context/AuthContext';
import { RealtimeProvider } from './context/RealtimeContext';
import { ToastProvider } from './context/ToastContext';
import { AppShell } from './components/layout/AppShell';
import { BrandMark } from './components/layout/BrandMark';
import { LoginPage } from './pages/LoginPage';

function Root() {
  const { status, token } = useAuth();

  if (status === 'checking') {
    return (
      <div className="boot-screen">
        <BrandMark size={56} />
        <div className="boot-screen__bar" />
        <span>Loading Lunch Box Vizag Admin…</span>
      </div>
    );
  }

  if (status === 'anonymous' || !token) return <LoginPage />;

  return (
    <RealtimeProvider token={token}>
      <AppShell />
    </RealtimeProvider>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Root />
      </AuthProvider>
    </ToastProvider>
  );
}
