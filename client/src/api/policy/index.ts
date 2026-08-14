import { logger } from '@lark-apaas/client-toolkit/logger';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  PolicyAskDto,
  PolicyAskResponse,
  PolicyDocListResponse,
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
    logger.error('政策接口请求失败', error);
    throw new Error(getErrorMessage(error));
  }
}
export function listPolicyDocs(
  page?: number,
  pageSize?: number,
): Promise<PolicyDocListResponse> {
  return request({
    url: '/api/policy/docs',
    method: 'GET',
    params: { page, pageSize },
  });
}
export function askPolicy(dto: PolicyAskDto): Promise<PolicyAskResponse> {
  return request({ url: '/api/policy/ask', method: 'POST', data: dto });
}
