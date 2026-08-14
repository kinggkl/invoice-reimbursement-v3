import { logger } from '@lark-apaas/client-toolkit/logger';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  AnomalyListResponse,
  DashboardStatsResponse,
  NavCountsResponse,
} from '@shared/api.interface';

interface AxiosLikeError {
  message?: string;
  response?: { status?: number; data?: unknown };
}
function getErrorMessage(error: unknown): string {
  const candidate: AxiosLikeError =
    typeof error === 'object' && error !== null ? error : {};
  if (candidate.response?.status === 403)
    return '无操作权限，请联系管理员分配角色';
  const data: unknown = candidate.response?.data;
  if (typeof data === 'string' && data.length > 0) return data;
  if (typeof data === 'object' && data !== null && 'message' in data) {
    const message: unknown = data.message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.join('；');
  }
  return candidate.message ?? '请求失败，请稍后重试';
}
async function request<T>(url: string): Promise<T> {
  try {
    const response: { data: T } = await axiosForBackend({ url, method: 'GET' });
    return response.data;
  } catch (error: unknown) {
    logger.error('看板接口请求失败', error);
    throw new Error(getErrorMessage(error));
  }
}
export function getDashboardStats(): Promise<DashboardStatsResponse> {
  return request('/api/dashboard/stats');
}
export function getDashboardAnomalies(): Promise<AnomalyListResponse> {
  return request('/api/dashboard/anomalies');
}
export function getNavCounts(): Promise<NavCountsResponse> {
  return request('/api/dashboard/nav-counts');
}
