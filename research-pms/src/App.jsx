import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { Login, ForgotPassword } from '@/pages/auth/AuthPages';
import { PageRouter } from '@/pages/PageRouter';
import { LandingPage } from '@/pages/LandingPage';
import { NotFound } from '@/pages/shared/SharedPages';

export default function App() {
  const { isAuthenticated, homePath } = useAuth();
  return <Routes>
    <Route path="/" element={isAuthenticated ? <Navigate to={homePath} replace /> : <LandingPage />} />
    <Route path="/login" element={isAuthenticated ? <Navigate to={homePath} replace /> : <Login />} />
    <Route path="/signup" element={<Navigate to="/login" replace />} />
    <Route path="/forgot" element={<ForgotPassword />} />
    <Route element={<ProtectedRoute />}><Route path="/app" element={<AppLayout />}><Route index element={<Navigate to={homePath} replace />} /><Route path="*" element={<PageRouter />} /></Route></Route>
    <Route path="*" element={<NotFound />} />
  </Routes>;
}
