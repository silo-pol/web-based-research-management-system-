import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ROLE_HOME } from '@/data/constants';
import { useToast } from '@/context/ToastContext';
import { authService } from '@/lib/apiService';
import { TOKEN_KEY } from '@/lib/api';

const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const toast = useToast();
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const lastActivity = useRef(Date.now());

  // ── On mount & profile updates: restore session from stored JWT ─
  useEffect(() => {
    const syncUser = () => {
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) { setAuthLoading(false); return; }
      authService.me().then((res) => {
        if (res.ok) setCurrentUser(res.data);
        else localStorage.removeItem(TOKEN_KEY);
      }).catch(() => localStorage.removeItem(TOKEN_KEY))
        .finally(() => setAuthLoading(false));
    };
    syncUser();
    window.addEventListener('researchhub:user-updated', syncUser);
    return () => window.removeEventListener('researchhub:user-updated', syncUser);
  }, []);

  // ── Session timeout ───────────────────────────────────────────
  useEffect(() => {
    const check = () => {
      if (!currentUser) return;
      if (Date.now() - lastActivity.current >= SESSION_TIMEOUT_MS) {
        setCurrentUser(null);
        localStorage.removeItem(TOKEN_KEY);
        toast.info('Your session expired after inactivity. Please sign in again.');
      }
    };
    const activity = () => { lastActivity.current = Date.now(); };
    const timer = window.setInterval(check, 60_000);
    window.addEventListener('pointerdown', activity, { passive: true });
    window.addEventListener('keydown', activity);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pointerdown', activity);
      window.removeEventListener('keydown', activity);
    };
  }, [currentUser, toast]);

  // ── login ─────────────────────────────────────────────────────
  const login = useCallback(async ({ email, password } = {}) => {
    setAuthLoading(true);
    try {
      const res = await authService.login(email?.trim(), password);
      if (!res.ok) return { ok: false, error: res.error || 'Email or password is incorrect.', code: 'INVALID_CREDENTIALS' };
      localStorage.setItem(TOKEN_KEY, res.data.token);
      lastActivity.current = Date.now();
      setCurrentUser(res.data.user);
      window.dispatchEvent(new Event('researchhub:auth-changed'));
      return { ok: true, data: res.data.user };
    } catch (err) {
      return { ok: false, error: 'Login failed. Please try again.', code: 'NETWORK_ERROR' };
    } finally {
      setAuthLoading(false);
    }
  }, []);

  // ── loginAs (demo quick-switch by role) ───────────────────────
  const DEMO_ACCOUNTS = {
    student: 'yohannes.gebre@student.smu.edu.et',
    advisor: 'alemayehu.tesfaye@smu.edu.et',
    examiner: 'samuel.wolde@smu.edu.et',
    admin: 'rahel.mekonnen@smu.edu.et',
    sysadmin: 'kidus.abera@smu.edu.et',
  };
  const loginAs = useCallback(async (role) => {
    const email = DEMO_ACCOUNTS[role];
    if (!email) { toast.error('No demo account exists for that role.'); return { ok: false, error: 'Demo account not found.' }; }
    return login({ email, password: 'Demo@1234' });
  }, [login, toast]);

  // ── logout ────────────────────────────────────────────────────
  const logout = useCallback(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) authService.logout(token).catch(() => {});
    localStorage.removeItem(TOKEN_KEY);
    setCurrentUser(null);
  }, []);

  const value = useMemo(() => ({
    currentUser,
    isAuthenticated: Boolean(currentUser),
    authLoading,
    login,
    loginAs,
    logout,
    demoPassword: 'Demo@1234',
    homePath: currentUser ? ROLE_HOME[currentUser.role] : '/login',
  }), [currentUser, authLoading, login, loginAs, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}

export { AuthContext };
