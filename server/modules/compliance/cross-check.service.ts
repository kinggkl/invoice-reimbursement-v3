import { Inject, Injectable } from '@nestjs/common';
import {
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, inArray, isNotNull, sum } from 'drizzle-orm';

import { appConfig, invoice } from '@server/database/schema';

export interface PrecheckInvoiceInput {
  id: string;
  invoiceNumber: string;
  category: string;
  amount: number;
  invoiceDate: string | null;
}

export interface PrecheckParams {
  title: string;
  reason: string | null;
  totalAmount: number;
  departmentId: string;
  departmentName: string;
  invoices: PrecheckInvoiceInput[];
}

export type CrossCheckSeverity = 'error' | 'warn' | 'info';

export interface CrossCheckItem {
  code: string;
  severity: CrossCheckSeverity;
  message: string;
  expected?: string | number;
  actual?: string | number;
}

export interface CrossCheckResult {
  items: CrossCheckItem[];
}

interface AppConfigRow {
  configValue: string;
}

interface InvoiceAmountRow {
  totalAmount: string | null;
}

interface InvoiceNumberRow {
  invoiceNumber: string;
}

const DEFAULT_LARGE_AMOUNT_THRESHOLD: number = 10000;

@Injectable()
export class CrossCheckService {
  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
  ) {}

  async check(params: PrecheckParams): Promise<CrossCheckResult> {
    const items: CrossCheckItem[] = [];
    const invoiceNumbers: string[] = params.invoices.map(
      (invoiceItem: PrecheckInvoiceInput): string => invoiceItem.invoiceNumber,
    );
    const uniqueInvoiceNumbers: string[] = Array.from(
      new Set<string>(invoiceNumbers),
    );

    const registeredRows: InvoiceNumberRow[] =
      uniqueInvoiceNumbers.length === 0
        ? []
        : await this.db
            .select({ invoiceNumber: invoice.invoiceNumber })
            .from(invoice)
            .where(
              and(
                inArray(invoice.invoiceNumber, uniqueInvoiceNumbers),
                isNotNull(invoice.reimbursementId),
              ),
            );

    for (const row of registeredRows) {
      items.push({
        code: 'invoice_already_registered',
        severity: 'error',
        message: `发票号 ${row.invoiceNumber} 已被其他报销单登记`,
        expected: '未被报销单占用',
        actual: row.invoiceNumber,
      });
    }

    const invoiceNumberCounts: Map<string, number> = new Map<string, number>();
    for (const invoiceNumber of invoiceNumbers) {
      const count: number = invoiceNumberCounts.get(invoiceNumber) ?? 0;
      invoiceNumberCounts.set(invoiceNumber, count + 1);
    }
    for (const [invoiceNumber, count] of invoiceNumberCounts.entries()) {
      if (count > 1) {
        items.push({
          code: 'duplicate_invoice_number',
          severity: 'error',
          message: `同一报销单内发票号 ${invoiceNumber} 重复`,
          expected: 1,
          actual: count,
        });
      }
    }

    const databaseTotalAmount: number =
      await this.getInvoiceTotalAmount(uniqueInvoiceNumbers);
    if (Math.abs(databaseTotalAmount - params.totalAmount) > 0.01) {
      items.push({
        code: 'invoice_amount_mismatch',
        severity: 'error',
        message: '发票金额合计与报销单总额不一致',
        expected: params.totalAmount,
        actual: databaseTotalAmount,
      });
    }

    const largeAmountThreshold: number = await this.getLargeAmountThreshold();
    if (params.totalAmount >= largeAmountThreshold) {
      items.push({
        code: 'large_amount_warning',
        severity: 'warn',
        message: '报销总额达到大额预警阈值，请重点复核',
        expected: largeAmountThreshold,
        actual: params.totalAmount,
      });
    }

    if (params.invoices.length === 0) {
      items.push({
        code: 'no_invoices',
        severity: 'error',
        message: '报销单至少需要包含一张发票',
        expected: 1,
        actual: 0,
      });
    }

    return { items };
  }

  private async getInvoiceTotalAmount(
    invoiceNumbers: string[],
  ): Promise<number> {
    if (invoiceNumbers.length === 0) {
      return 0;
    }

    const rows: InvoiceAmountRow[] = await this.db
      .select({ totalAmount: sum(invoice.amount) })
      .from(invoice)
      .where(inArray(invoice.invoiceNumber, invoiceNumbers));
    const totalAmount: string | null = rows[0]?.totalAmount ?? null;
    const numericTotalAmount: number = Number(totalAmount ?? 0);
    return Number.isFinite(numericTotalAmount) ? numericTotalAmount : 0;
  }

  private async getLargeAmountThreshold(): Promise<number> {
    const rows: AppConfigRow[] = await this.db
      .select({ configValue: appConfig.configValue })
      .from(appConfig)
      .where(eq(appConfig.configKey, 'large_amount_threshold'))
      .limit(1);
    const configuredValue: string | undefined = rows[0]?.configValue;
    if (configuredValue === undefined) {
      return DEFAULT_LARGE_AMOUNT_THRESHOLD;
    }

    const threshold: number = Number(configuredValue);
    return Number.isFinite(threshold) && threshold >= 0
      ? threshold
      : DEFAULT_LARGE_AMOUNT_THRESHOLD;
  }
}
