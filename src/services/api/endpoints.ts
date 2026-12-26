import { apiRequest } from './client';
import type { ApiResponse } from '../../types';

export interface HealthResponse {
  status: string;
  version?: string;
}

export const fileMasterApi = {
  health: (): Promise<ApiResponse<HealthResponse>> =>
    apiRequest<HealthResponse>('/health', { method: 'GET' }),

  listModules: (): Promise<ApiResponse<{ modules: string[] }>> =>
    apiRequest<{ modules: string[] }>('/api/v1/modules', { method: 'GET' }),

  uploadFilePlaceholder: (fileName: string): Promise<ApiResponse<{ jobId: string }>> =>
    apiRequest<{ jobId: string }>('/api/v1/files/upload', {
      method: 'POST',
      body: JSON.stringify({ fileName }),
    }),
};
