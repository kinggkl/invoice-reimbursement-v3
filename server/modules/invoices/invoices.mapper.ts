import {
  INVOICE_CATEGORIES,
  INVOICE_FILE_TYPES,
  type Invoice,
  type InvoiceCategory,
  type InvoiceFileType,
} from '@shared/api.interface';
import { invoice } from '@server/database/schema';

type InvoiceRow = typeof invoice.$inferSelect;

const toIsoString = (value: Date | null): string | null =>
  value === null ? null : value.toISOString();

const normalizeCategory = (value: string): InvoiceCategory => {
  return INVOICE_CATEGORIES.includes(value as InvoiceCategory)
    ? (value as InvoiceCategory)
    : 'other';
};

const normalizeFileType = (value: string): InvoiceFileType => {
  return INVOICE_FILE_TYPES.includes(value as InvoiceFileType)
    ? (value as InvoiceFileType)
    : 'image';
};

export const mapInvoiceRow = (row: InvoiceRow): Invoice => ({
  id: row.id,
  invoiceNumber: row.invoiceNumber,
  invoiceCode: row.invoiceCode,
  invoiceDate: toIsoString(row.invoiceDate),
  amount: Number(row.amount),
  taxAmount: row.taxAmount === null ? null : Number(row.taxAmount),
  sellerName: row.sellerName,
  buyerName: row.buyerName,
  category: normalizeCategory(row.category),
  fileUrl: row.fileUrl,
  fileType: normalizeFileType(row.fileType),
  ocrRawText: row.ocrRawText,
  reimbursementId: row.reimbursementId,
  createdBy: row.createdBy ?? '',
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export type { InvoiceRow };
