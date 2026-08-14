import { logger } from '@lark-apaas/client-toolkit/logger';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  ComplianceRule,
  ComplianceRuleListResponse,
  CreateComplianceRuleDto,
  ReorderComplianceRulesDto,
  UpdateComplianceRuleDto,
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
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  data?: unknown;
}): Promise<T> {
  try {
    const response: { data: T } = await axiosForBackend(config);
    return response.data;
  } catch (error: unknown) {
    logger.error('合规规则接口请求失败', error);
    throw new Error(getErrorMessage(error));
  }
}
export function listComplianceRules(): Promise<ComplianceRuleListResponse> {
  return request({ url: '/api/admin/compliance-rules', method: 'GET' });
}
export function createComplianceRule(
  dto: CreateComplianceRuleDto,
): Promise<ComplianceRule> {
  return request({
    url: '/api/admin/compliance-rules',
    method: 'POST',
    data: dto,
  });
}
export function updateComplianceRule(
  id: string,
  dto: UpdateComplianceRuleDto,
): Promise<ComplianceRule> {
  return request({
    url: `/api/admin/compliance-rules/${id}`,
    method: 'PATCH',
    data: dto,
  });
}
export function deleteComplianceRule(id: string): Promise<void> {
  return request({
    url: `/api/admin/compliance-rules/${id}`,
    method: 'DELETE',
  });
}
export function reorderComplianceRules(
  dto: ReorderComplianceRulesDto,
): Promise<ComplianceRuleListResponse> {
  return request({
    url: '/api/admin/compliance-rules/reorder',
    method: 'POST',
    data: dto,
  });
}
