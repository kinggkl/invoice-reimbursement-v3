import { logger } from '@lark-apaas/client-toolkit/logger';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  CreateInvoiceDto,
  Invoice,
  InvoiceDuplicateResponse,
  InvoiceListQuery,
  InvoiceListResponse,
  InvoiceOcrRequestDto,
  InvoiceOcrResult,
  UpdateInvoiceDto,
} from '@shared/api.interface';

interface AxiosLikeError {
  message?: string;
  response?: { status?: number; data?: unknown };
}

function getErrorMessage(error: unknown): string {
  const candidate: AxiosLikeError =
    typeof error === 'object' && error !== null ? error : {};
  if (candidate.response?.status === 403) {
    return '无操作权限，请联系管理员分配角色';
  }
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
  method: 'GET' | 'POST' | 'PATCH';
  data?: unknown;
  params?: unknown;
}): Promise<T> {
  try {
    const response: { data: T } = await axiosForBackend(config);
    return response.data;
  } catch (error: unknown) {
    logger.error('发票接口请求失败', error);
    throw new Error(getErrorMessage(error));
  }
}

export function listInvoices(
  params: InvoiceListQuery,
): Promise<InvoiceListResponse> {
  return request<InvoiceListResponse>({
    url: '/api/invoices',
    method: 'GET',
    params,
  });
}

export function getInvoice(id: string): Promise<Invoice> {
  return request<Invoice>({ url: `/api/invoices/${id}`, method: 'GET' });
}

export function checkInvoiceDuplicate(
  keyword: string,
): Promise<InvoiceDuplicateResponse> {
  return request<InvoiceDuplicateResponse>({
    url: '/api/invoices/duplicate-check',
    method: 'GET',
    params: { keyword },
  });
}

export function recognizeInvoice(
  dto: InvoiceOcrRequestDto,
): Promise<InvoiceOcrResult> {
  return request<InvoiceOcrResult>({
    url: '/api/invoices/ocr',
    method: 'POST',
    data: dto,
  });
}

export function createInvoice(dto: CreateInvoiceDto): Promise<Invoice> {
  return request<Invoice>({ url: '/api/invoices', method: 'POST', data: dto });
}

export function updateInvoice(
  id: string,
  dto: UpdateInvoiceDto,
): Promise<Invoice> {
  return request<Invoice>({
    url: `/api/invoices/${id}`,
    method: 'PATCH',
    data: dto,
  });
}
