import type { ApiResponse } from '../../types';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '';

export const isBackendConfigured = (): boolean => Boolean(API_BASE_URL);

export const getApiBaseUrl = (): string => API_BASE_URL;

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  if (!API_BASE_URL) {
    return {
      ok: false,
      isBackendConnected: false,
      error: {
        code: 'BACKEND_NOT_CONFIGURED',
        message: 'FastAPI backend endpoint is not configured yet.',
      },
    };
  }

  try {
    const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });

    if (!response.ok) {
      return {
        ok: false,
        isBackendConnected: true,
        error: {
          code: `HTTP_${response.status}`,
          status: response.status,
          message: response.statusText || 'Request failed',
        },
      };
    }

    const data = (await response.json()) as T;
    return {
      ok: true,
      data,
      isBackendConnected: true,
    };
  } catch (err) {
    return {
      ok: false,
      isBackendConnected: true,
      error: {
        code: 'NETWORK_ERROR',
        message: err instanceof Error ? err.message : 'Network error occurred',
      },
    };
  }
}
