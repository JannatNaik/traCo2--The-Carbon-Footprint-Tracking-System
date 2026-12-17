import axios from 'axios';

// Use the Vite proxy in local development (empty base URL) and VITE_API_URL in deployed environments.
export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export function resolveApiUrl(path = '') {
  if (!path) return API_URL;
  if (/^https?:\/\//i.test(path)) return path;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return API_URL ? `${API_URL}${cleanPath}` : cleanPath;
}

const client = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  timeout: 15000,
});

// Attach access token
client.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auto-refresh on 401 and surface clear API unreachable errors
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => (error ? prom.reject(error) : prom.resolve(token)));
  failedQueue = [];
};

client.interceptors.response.use(
  (response) => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('traco2:api-status', { detail: { reachable: true } }));
    }
    return response;
  },
  async (error) => {
    if (!error.response) {
      const msg = 'Unable to reach the TraCO2 API server. Please check your connection or backend service.';
      error.userMessage = msg;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('traco2:api-status', { detail: { reachable: false, message: msg } }));
      }
      return Promise.reject(error);
    }

    const originalRequest = error.config;
    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return client(originalRequest);
        });
      }
      originalRequest._retry = true;
      isRefreshing = true;
      try {
        const { data } = await axios.post(`${API_URL}/api/auth/refresh`, {}, { withCredentials: true });
        localStorage.setItem('accessToken', data.accessToken);
        processQueue(null, data.accessToken);
        originalRequest.headers.Authorization = `Bearer ${data.accessToken}`;
        return client(originalRequest);
      } catch (err) {
        processQueue(err, null);
        localStorage.removeItem('accessToken');
        localStorage.removeItem('user');
        return Promise.reject(err);
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  }
);

export default client;
