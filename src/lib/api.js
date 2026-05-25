import axios from 'axios';
import toast from 'react-hot-toast';

// Create central API client pointing to our API Gateway or dynamic fallback
const API_URL = import.meta.env.VITE_API_GATEWAY_URL || 'http://localhost:3000/api';

const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// Request Interceptor: Attach Auth tokens
api.interceptors.request.use(
  async (config) => {
    const token = localStorage.getItem('auth_token') || '';
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response Interceptor: Global Error Handling + JWT Silent Refresh
api.interceptors.response.use(
  (response) => {
    // Return raw response data — components handle their own success toasts
    return response.data;
  },
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const errorData = error.response?.data;
    const isTokenExpired = errorData?.error?.code === 'TOKEN_EXPIRED';

    // Avoid infinite loop on refresh route or duplicate retries
    if (status === 401 && isTokenExpired && !originalRequest._retry && originalRequest.url !== '/auth/refresh') {
      originalRequest._retry = true;

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers['Authorization'] = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      isRefreshing = true;

      try {
        const storedRefreshToken = localStorage.getItem('refresh_token');
        // Call refresh endpoint
        const res = await axios.post(`${API_URL}/auth/refresh`, {
          refreshToken: storedRefreshToken
        }, {
          withCredentials: true // For HttpOnly cookie support
        });

        // The endpoint returns { success: true, accessToken: ..., refreshToken: ... }
        const { accessToken, refreshToken: newRefreshToken } = res.data;

        localStorage.setItem('auth_token', accessToken);
        if (newRefreshToken) {
          localStorage.setItem('refresh_token', newRefreshToken);
        }

        api.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`;
        originalRequest.headers['Authorization'] = `Bearer ${accessToken}`;

        processQueue(null, accessToken);
        isRefreshing = false;

        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        isRefreshing = false;

        toast.error('Session expired. Please log in again.', { id: 'auth-error' });
        localStorage.removeItem('auth_token');
        localStorage.removeItem('refresh_token');
        
        // Dispatch custom event so AuthContext can clean up user session state
        window.dispatchEvent(new Event('auth_session_expired'));
        
        return Promise.reject(refreshError);
      }
    }

    const message = errorData?.message || errorData?.error?.message || error.message || 'Something went wrong';

    switch (status) {
      case 401:
        // If it was a TOKEN_EXPIRED error, it was already handled above by the refresh logic
        if (isTokenExpired) {
          // Already handled above
          break;
        }
        // For other 401 errors, don't immediately clear the token
        // This could be a transient service error or authorization issue
        // Only log the error and let the user retry
        console.warn('[API] Received 401 error:', message);
        // Only clear token on explicit "invalid token" or "unauthorized" messages from auth service
        const isAuthServiceError = originalRequest.url?.includes('/auth/');
        if (isAuthServiceError) {
          const hasToken = !!localStorage.getItem('auth_token');
          if (hasToken) {
            toast.error('Your session has expired. Please log in again.', { id: 'auth-error' });
            localStorage.removeItem('auth_token');
            localStorage.removeItem('refresh_token');
            window.dispatchEvent(new Event('auth_session_expired'));
          }
        } else {
          // For non-auth service 401s, just show a warning toast
          toast.error('You need to be logged in to perform this action.', { id: 'auth-error' });
        }
        break;
      case 403:
        toast.error('You do not have permission to access this resource.', { id: 'forbidden-error' });
        break;
      case 404:
        toast.error('Requested resource not found.', { id: 'notfound-error' });
        break;
      case 422:
        toast.error(message, { id: 'validation-error' });
        break;
      case 500:
        toast.error('Internal Server Error. Please try again later.', { id: 'server-error' });
        break;
      default:
        toast.error(message, { id: 'general-error' });
    }

    return Promise.reject(error);
  }
);

export default api;
