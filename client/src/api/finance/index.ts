import { logger } from '@lark-apaas/client-toolkit/logger';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  FinanceMarkPaidDto,
  FinanceQueueCountsResponse,
  FinanceQueueQuery,
  FinanceReturnDto,
  FinanceReviewPassDto,
  ReimbursementDetail,
  ReimbursementListResponse,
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
async function request<T>(config: {
  url: string;
  method: 'GET' | 'POST';
  data?: unknown;
  params?: unknown;
}): Promise<T> {
  try {
    const response: { data: T } = await axiosForBackend(config);
    return response.data;
  } catch (error: unknown) {
    logger.error('财务接口请求失败', error);
    throw new Error(getErrorMessage(error));
  }
}
export function getFinanceQueue(
  params: FinanceQueueQuery,
): Promise<ReimbursementListResponse> {
  return request({ url: '/api/finance/queue', method: 'GET', params });
}
export function getFinanceQueueCounts(): Promise<FinanceQueueCountsResponse> {
  return request({ url: '/api/finance/counts', method: 'GET' });
}
export function financeReviewPass(
  id: string,
  dto: FinanceReviewPassDto,
): Promise<ReimbursementDetail> {
  return request({
    url: `/api/finance/${id}/review-pass`,
    method: 'POST',
    data: dto,
  });
}
export function returnFinanceReimbursement(
  id: string,
  dto: FinanceReturnDto,
): Promise<ReimbursementDetail> {
  return request({
    url: `/api/finance/${id}/return`,
    method: 'POST',
    data: dto,
  });
}
export function markReimbursementPaid(
  id: string,
  dto: FinanceMarkPaidDto,
): Promise<ReimbursementDetail> {
  return request({
    url: `/api/finance/${id}/mark-paid`,
    method: 'POST',
    data: dto,
  });
}
