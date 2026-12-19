/**
 * Axios instance – base API client
 * All requests go through /api (proxied to http://localhost:4000 by Vite)
 */
import axios from 'axios';

const TOKEN_KEY = 'researchhub.token';

const api = axios.create({
  baseURL: '/api',
  timeout: 30000,
});

// ── Request interceptor: attach JWT ──────────────────────────────
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ── Response interceptor: unwrap { ok, data } or throw ───────────
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const status = error.response?.status;
    const serverMsg = error.response?.data?.error || error.message;

    if (status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      // Redirect to login only if not already there
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }

    return Promise.reject({
      ok: false,
      error: serverMsg,
      code: status,
    });
  }
);

export { TOKEN_KEY };
export default api;
