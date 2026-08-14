import { logger } from '@lark-apaas/client-toolkit/logger';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  ApprovalRule,
  ApprovalRuleListResponse,
  CreateApprovalRuleDto,
  CreateDepartmentConfigDto,
  CreatePolicyDocDto,
  ComplianceRule,
  ComplianceRuleListResponse,
  CreateComplianceRuleDto,
  DepartmentConfig,
  DepartmentConfigListResponse,
  ActiveDepartmentsResponse,
  PolicyDoc,
  PolicyDocListResponse,
  ReorderApprovalRulesDto,
  UpdateApprovalRuleDto,
  UpdateDepartmentConfigDto,
  UpdatePolicyDocDto,
  ReorderComplianceRulesDto,
  UpdateComplianceRuleDto,
  AppSettings,
  UpdateAppSettingsDto,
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
    logger.error('管理员接口请求失败', error);
    throw new Error(getErrorMessage(error));
  }
}

export function listApprovalRules(): Promise<ApprovalRuleListResponse> {
  return request({ url: '/api/admin/approval-rules', method: 'GET' });
}
export function createApprovalRule(
  dto: CreateApprovalRuleDto,
): Promise<ApprovalRule> {
  return request({
    url: '/api/admin/approval-rules',
    method: 'POST',
    data: dto,
  });
}
export function updateApprovalRule(
  id: string,
  dto: UpdateApprovalRuleDto,
): Promise<ApprovalRule> {
  return request({
    url: `/api/admin/approval-rules/${id}`,
    method: 'PATCH',
    data: dto,
  });
}
export function reorderApprovalRules(
  dto: ReorderApprovalRulesDto,
): Promise<ApprovalRuleListResponse> {
  return request({
    url: '/api/admin/approval-rules/reorder',
    method: 'POST',
    data: dto,
  });
}

export function listDepartmentConfigs(): Promise<DepartmentConfigListResponse> {
  return request({ url: '/api/admin/departments', method: 'GET' });
}
export function listActiveDepartments(): Promise<ActiveDepartmentsResponse> {
  return request({ url: '/api/admin/departments/active', method: 'GET' });
}
export function createDepartmentConfig(
  dto: CreateDepartmentConfigDto,
): Promise<DepartmentConfig> {
  return request({ url: '/api/admin/departments', method: 'POST', data: dto });
}
export function updateDepartmentConfig(
  id: string,
  dto: UpdateDepartmentConfigDto,
): Promise<DepartmentConfig> {
  return request({
    url: `/api/admin/departments/${id}`,
    method: 'PATCH',
    data: dto,
  });
}
export function deleteDepartmentConfig(id: string): Promise<void> {
  return request({ url: `/api/admin/departments/${id}`, method: 'DELETE' });
}

export function listPolicyDocs(): Promise<PolicyDocListResponse> {
  return request({ url: '/api/admin/policy-docs', method: 'GET' });
}
export function createPolicyDoc(dto: CreatePolicyDocDto): Promise<PolicyDoc> {
  return request({ url: '/api/admin/policy-docs', method: 'POST', data: dto });
}
export function updatePolicyDoc(
  id: string,
  dto: UpdatePolicyDocDto,
): Promise<PolicyDoc> {
  return request({
    url: `/api/admin/policy-docs/${id}`,
    method: 'PATCH',
    data: dto,
  });
}
export function deletePolicyDoc(id: string): Promise<void> {
  return request({ url: `/api/admin/policy-docs/${id}`, method: 'DELETE' });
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

export function getAppSettings(): Promise<AppSettings> {
  return request({ url: '/api/admin/settings', method: 'GET' });
}
export function updateAppSettings(
  dto: UpdateAppSettingsDto,
): Promise<AppSettings> {
  return request({ url: '/api/admin/settings', method: 'PATCH', data: dto });
}
