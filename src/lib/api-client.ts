import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";

const env = import.meta.env as Record<string, string | undefined>;

export const getApiBaseUrl = (): string => {
  let base = (env["VITE_API_BASE_URL"] || "http://127.0.0.1:8000/api/v1")
    .trim()
    .replace(/\/+$/, "");
  if (!base.endsWith("/api/v1")) {
    base = `${base}/api/v1`;
  }
  return base;
};

export const getPublicDomain = (): string => {
  return (env["VITE_PUBLIC_DOMAIN"] || "localhost:8082")
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");
};

export const getPublicPortfolioUrl = (subdomain?: string | null): string | undefined => {
  const clean = (subdomain || "").trim().toLowerCase();
  if (!clean) return undefined;
  const domain = getPublicDomain();
  const protocol =
    domain.startsWith("localhost") || domain.startsWith("127.0.0.1") ? "http" : "https";
  return `${protocol}://${clean}.${domain}`;
};

export const getCdnBaseUrl = (): string => {
  return (env["VITE_CDN_BASE_URL"] || "").trim().replace(/\/+$/, "");
};

const API_BASE_URL = getApiBaseUrl();

function clearStoredAuth() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  localStorage.removeItem("ic_admin_session");
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000,
});

apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem("access_token");
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: AxiosError) => Promise.reject(error),
);

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
}> = [];

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else if (token) {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as
      (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      const currentUrl = originalRequest.url || "";
      if (currentUrl.includes("/auth/token/")) {
        return Promise.reject(error);
      }

      const refreshToken = localStorage.getItem("refresh_token");
      if (!refreshToken) {
        clearStoredAuth();
        if (window.location.pathname !== "/login") {
          window.location.href = "/login";
        }
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise<string>((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return apiClient(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const res = await axios.post(`${API_BASE_URL}/auth/token/refresh/`, {
          refresh: refreshToken,
        });
        const newAccess = res.data.access;
        localStorage.setItem("access_token", newAccess);
        if (res.data.refresh) {
          localStorage.setItem("refresh_token", res.data.refresh);
        }
        processQueue(null, newAccess);
        originalRequest.headers.Authorization = `Bearer ${newAccess}`;
        return apiClient(originalRequest);
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        clearStoredAuth();
        if (window.location.pathname !== "/login") {
          window.location.href = "/login";
        }
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  },
);
