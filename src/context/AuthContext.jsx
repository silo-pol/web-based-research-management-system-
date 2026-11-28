import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { DEMO_PASSWORD, MAX_LOGIN_ATTEMPTS, ROLE_HOME, ROLES, USER_STATUS } from '@/data/constants';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';

const SESSION_KEY = 'researchhub.session';
const LOCK_KEY = 'researchhub.login-locks';
const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
const AuthContext = createContext(null);

function safeRead(key, fallback) {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : fallback; }
  catch { return fallback; }
}
function safeWrite(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* best effort */ }
}

export function AuthProvider({ children }) {
  const { users, updateProfile } = useData();
  const toast = useToast();
  const initial = safeRead(SESSION_KEY, null);
  const [session, setSession] = useState(initial);
  const [authLoading, setAuthLoading] = useState(false);
  const lastActivity = useRef(Date.now());

  const currentUser = users.find((user) => user.id === session?.userId && user.status === USER_STATUS.ACTIVE) ?? null;

  const finishLogin = useCallback((user, remember = true) => {
    const next = { userId: user.id, createdAt: Date.now(), remember };
    setSession(next);
    lastActivity.current = Date.now();
    if (remember) safeWrite(SESSION_KEY, next);
    else { try { localStorage.removeItem(SESSION_KEY); } catch { /* best effort */ } }
  }, []);

  const login = useCallback(async ({ email, password, remember = true } = {}) => {
    setAuthLoading(true);
    try {
      const locks = safeRead(LOCK_KEY, {});
      const normalizedEmail = (email ?? '').trim().toLowerCase();
      if (locks[normalizedEmail] && locks[normalizedEmail] > Date.now()) return { ok: false, error: 'Too many attempts. Try again later.', code: 'ACCOUNT_LOCKED' };
      const user = users.find((item) => item.email.toLowerCase() === normalizedEmail);
      if (!user || user.password !== password || user.status !== USER_STATUS.ACTIVE) {
        const attempts = (locks[`${normalizedEmail}:attempts`] ?? 0) + 1;
        locks[`${normalizedEmail}:attempts`] = attempts;
        if (attempts >= MAX_LOGIN_ATTEMPTS) { locks[normalizedEmail] = Date.now() + 15 * 60 * 1000; locks[`${normalizedEmail}:attempts`] = 0; }
        safeWrite(LOCK_KEY, locks);
        return { ok: false, error: 'Email or password is incorrect.', code: 'INVALID_CREDENTIALS' };
      }
      delete locks[normalizedEmail]; delete locks[`${normalizedEmail}:attempts`]; safeWrite(LOCK_KEY, locks);
      finishLogin(user, remember);
      await updateProfile(user.id, { lastLogin: new Date().toISOString() });
      return { ok: true, data: user };
    } finally { setAuthLoading(false); }
  }, [users, finishLogin, updateProfile]);

  const loginAs = useCallback(async (role) => {
    const user = users.find((item) => item.role === role && item.status === USER_STATUS.ACTIVE);
    if (!user) { toast.error('No active demo account exists for that role.'); return { ok: false, error: 'Demo account not found.' }; }
    finishLogin(user);
    await updateProfile(user.id, { lastLogin: new Date().toISOString() });
    return { ok: true, data: user };
  }, [users, finishLogin, updateProfile, toast]);

  const logout = useCallback(() => {
    setSession(null);
    try { localStorage.removeItem(SESSION_KEY); } catch { /* best effort */ }
  }, []);

  useEffect(() => {
    const check = () => {
      if (!currentUser) return;
      if (Date.now() - lastActivity.current >= SESSION_TIMEOUT_MS) {
        logout();
        toast.info('Your session expired after inactivity. Please sign in again.');
      }
    };
    const activity = () => { lastActivity.current = Date.now(); };
    const timer = window.setInterval(check, 60_000);
    window.addEventListener('pointerdown', activity, { passive: true });
    window.addEventListener('keydown', activity);
    return () => { window.clearInterval(timer); window.removeEventListener('pointerdown', activity); window.removeEventListener('keydown', activity); };
  }, [currentUser, logout, toast]);

  const value = useMemo(() => ({ currentUser, isAuthenticated: Boolean(currentUser), authLoading, login, loginAs, logout, demoPassword: DEMO_PASSWORD, homePath: currentUser ? ROLE_HOME[currentUser.role] : '/login' }), [currentUser, authLoading, login, loginAs, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}

export { AuthContext };
