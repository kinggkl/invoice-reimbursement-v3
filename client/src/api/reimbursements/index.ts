import { logger } from '@lark-apaas/client-toolkit/logger';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  ApprovalActionDto,
  ApproverListResponse,
  PreviewChainDto,
  PreviewChainResponse,
  ReimbursementDetail,
  ReimbursementListQuery,
  ReimbursementListResponse,
  SmartSubmitDto,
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
    logger.error('报销接口请求失败', error);
    throw new Error(getErrorMessage(error));
  }
}
export function listReimbursements(
  params: ReimbursementListQuery,
): Promise<ReimbursementListResponse> {
  return request({ url: '/api/reimbursements', method: 'GET', params });
}
export function getReimbursement(id: string): Promise<ReimbursementDetail> {
  return request({ url: `/api/reimbursements/${id}`, method: 'GET' });
}
export function listApprovers(): Promise<ApproverListResponse> {
  return request({ url: '/api/reimbursements/approvers', method: 'GET' });
}
export function previewApprovalChain(
  dto: PreviewChainDto,
): Promise<PreviewChainResponse> {
  return request({
    url: '/api/reimbursements/preview-chain',
    method: 'POST',
    data: dto,
  });
}
export function smartSubmitReimbursement(
  dto: SmartSubmitDto,
): Promise<ReimbursementDetail> {
  return request({
    url: '/api/reimbursements/smart-submit',
    method: 'POST',
    data: dto,
  });
}
export function approveReimbursement(
  id: string,
  dto: ApprovalActionDto,
): Promise<ReimbursementDetail> {
  return request({
    url: `/api/reimbursements/${id}/approve`,
    method: 'POST',
    data: dto,
  });
}
export function rejectReimbursement(
  id: string,
  dto: ApprovalActionDto,
): Promise<ReimbursementDetail> {
  return request({
    url: `/api/reimbursements/${id}/reject`,
    method: 'POST',
    data: dto,
  });
}
export function withdrawReimbursement(
  id: string,
): Promise<ReimbursementDetail> {
  return request({ url: `/api/reimbursements/${id}/withdraw`, method: 'POST' });
}
