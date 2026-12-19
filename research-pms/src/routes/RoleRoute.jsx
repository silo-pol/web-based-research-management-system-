import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { ROLE_HOME } from '@/data/constants';
import { useToast } from '@/context/ToastContext';
export function RoleRoute({ allowed }) { const { currentUser } = useAuth(); const toast = useToast(); if (!allowed.includes(currentUser?.role)) { toast.info("You don't have access to that page."); return <Navigate to={ROLE_HOME[currentUser?.role] ?? '/app'} replace />; } return <Outlet />; }
export default RoleRoute;
