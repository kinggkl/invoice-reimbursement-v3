import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  CapabilityService,
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import {
  APP_ROLES,
  INVOICE_CATEGORIES,
  type CreateInvoiceDto as CreateInvoiceContract,
  type Invoice,
  type InvoiceCategory,
  type InvoiceDuplicateResponse,
  type InvoiceListQuery,
  type InvoiceListResponse,
  type InvoiceOcrRequestDto,
  type InvoiceOcrResult,
  type UpdateInvoiceDto as UpdateInvoiceContract,
} from '@shared/api.interface';
import {
  and,
  count,
  desc,
  eq,
  ilike,
  isNotNull,
  isNull,
  or,
} from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import { invoice } from '@server/database/schema';
import { mapInvoiceRow, type InvoiceRow } from './invoices.mapper';

type PluginInput = Record<string, unknown>;
type PluginObject = Record<string, unknown>;

interface PluginFailureLog {
  pluginInstanceId: string;
  actionKey: string;
  outputMode: 'unary';
  inputKeys: string[];
  error: string;
}

interface ErrorDetails {
  code?: unknown;
  cause?: unknown;
  message?: unknown;
}

const isPluginObject = (value: unknown): value is PluginObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : '未知插件错误';

const isUniqueViolation = (error: unknown): boolean => {
  const details: ErrorDetails =
    typeof error === 'object' && error !== null ? error : {};
  const cause: ErrorDetails =
    typeof details.cause === 'object' && details.cause !== null
      ? details.cause
      : {};
  const nestedCause: ErrorDetails =
    typeof cause.cause === 'object' && cause.cause !== null
      ? cause.cause
      : {};

  const hasUniqueViolationCode: boolean =
    details.code === '23505' ||
    cause.code === '23505' ||
    nestedCause.code === '23505';
  const hasDuplicateKeyMessage: boolean =
    (typeof details.message === 'string' &&
      details.message.includes('duplicate key')) ||
    (typeof cause.message === 'string' &&
      cause.message.includes('duplicate key'));

  return hasUniqueViolationCode || hasDuplicateKeyMessage;
};

const isInvoiceCategory = (value: string): value is InvoiceCategory =>
  INVOICE_CATEGORIES.includes(value as InvoiceCategory);

const readPluginObject = (value: unknown): PluginObject => {
  if (!isPluginObject(value)) {
    return {};
  }

  const output: unknown = value.output;
  return isPluginObject(output) ? output : value;
};

const readStringField = (value: PluginObject, field: string): string => {
  const fieldValue: unknown = value[field];
  if (typeof fieldValue === 'string') {
    return fieldValue;
  }
  if (typeof fieldValue === 'number') {
    return String(fieldValue);
  }
  return '';
};

const readNumberField = (value: PluginObject, field: string): number => {
  const fieldValue: unknown = value[field];
  if (typeof fieldValue !== 'number' && typeof fieldValue !== 'string') {
    return 0;
  }

  const numberValue: number = Number(fieldValue);
  return Number.isFinite(numberValue) ? numberValue : 0;
};

@Injectable()
export class InvoicesService {
  private readonly logger = new Logger(InvoicesService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
    @Inject()
    private readonly capabilityService: CapabilityService,
  ) {}

  async list(
    query: InvoiceListQuery,
    userId: string,
    roles: string[],
  ): Promise<InvoiceListResponse> {
    const page: number = query.page ?? 1;
    const pageSize: number = query.pageSize ?? 20;
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 50
    ) {
      throw new BadRequestException('分页参数不合法');
    }
    const conditions: SQL[] = [];
    const rowLevelCondition: SQL | undefined = this.getRowLevelCondition(
      userId,
      roles,
    );
    if (rowLevelCondition !== undefined) {
      conditions.push(rowLevelCondition);
    }

    if (query.usage === 'unused') {
      conditions.push(isNull(invoice.reimbursementId));
    }
    if (query.usage === 'used') {
      conditions.push(isNotNull(invoice.reimbursementId));
    }
    if (query.category) {
      conditions.push(eq(invoice.category, query.category));
    }
    if (query.keyword) {
      const keywordPattern: string = `%${query.keyword}%`;
      const keywordCondition = or(
        ilike(invoice.invoiceNumber, keywordPattern),
        ilike(invoice.sellerName, keywordPattern),
      );
      if (keywordCondition !== undefined) {
        conditions.push(keywordCondition);
      }
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const rows: InvoiceRow[] = await this.db
      .select()
      .from(invoice)
      .where(where)
      .orderBy(desc(invoice.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    const totalRows: Array<{ count: number | string }> = await this.db
      .select({ count: count() })
      .from(invoice)
      .where(where);
    const totalRow: { count: number | string } | undefined = totalRows[0];

    return {
      items: rows.map((row: InvoiceRow): Invoice => mapInvoiceRow(row)),
      total: totalRow === undefined ? 0 : Number(totalRow.count),
      page,
      pageSize,
    };
  }

  async getById(
    id: string,
    userId: string,
    roles: string[],
  ): Promise<Invoice> {
    const rowLevelCondition: SQL | undefined = this.getRowLevelCondition(
      userId,
      roles,
    );
    const rows: InvoiceRow[] = await this.db
      .select()
      .from(invoice)
      .where(
        rowLevelCondition === undefined
          ? eq(invoice.id, id)
          : and(eq(invoice.id, id), rowLevelCondition),
      )
      .limit(1);
    const row: InvoiceRow | undefined = rows[0];

    if (row === undefined) {
      throw new NotFoundException('发票不存在');
    }
    return mapInvoiceRow(row);
  }

  async create(dto: CreateInvoiceContract): Promise<Invoice> {
    this.validateCategory(dto.category);

    const values: typeof invoice.$inferInsert = {
      invoiceNumber: dto.invoiceNumber,
      invoiceCode: dto.invoiceCode ?? null,
      invoiceDate:
        dto.invoiceDate === undefined ? null : new Date(dto.invoiceDate),
      amount: String(dto.amount),
      taxAmount: dto.taxAmount === undefined ? null : String(dto.taxAmount),
      sellerName: dto.sellerName ?? null,
      buyerName: dto.buyerName ?? null,
      category: dto.category,
      fileUrl: dto.fileUrl,
      fileType: dto.fileType,
      ocrRawText: dto.ocrRawText ?? null,
      reimbursementId: null,
    };

    try {
      const rows: InvoiceRow[] = await this.db
        .insert(invoice)
        .values(values)
        .returning();
      const row: InvoiceRow | undefined = rows[0];
      if (row === undefined) {
        throw new BadRequestException('发票登记失败');
      }
      return mapInvoiceRow(row);
    } catch (error: unknown) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      if (isUniqueViolation(error)) {
        throw new ConflictException('该发票号已登记');
      }
      this.logDatabaseError('登记发票失败', error);
      throw new BadRequestException('发票登记失败，请稍后重试');
    }
  }

  async update(
    id: string,
    dto: UpdateInvoiceContract,
    userId: string,
  ): Promise<Invoice> {
    this.validateOptionalCategory(dto.category);

    const existingRows: InvoiceRow[] = await this.db
      .select()
      .from(invoice)
      .where(eq(invoice.id, id))
      .limit(1);
    const existing: InvoiceRow | undefined = existingRows[0];
    if (existing === undefined) {
      throw new NotFoundException('发票不存在');
    }
    if (existing.createdBy !== userId) {
      throw new ForbiddenException('仅创建人可修改发票');
    }
    if (existing.reimbursementId !== null) {
      throw new ConflictException('已占用的发票不能修改');
    }

    const values: Partial<typeof invoice.$inferInsert> = {};
    if (dto.invoiceNumber !== undefined) {
      values.invoiceNumber = dto.invoiceNumber;
    }
    if (dto.invoiceCode !== undefined) {
      values.invoiceCode = dto.invoiceCode;
    }
    if (dto.invoiceDate !== undefined) {
      values.invoiceDate = new Date(dto.invoiceDate);
    }
    if (dto.amount !== undefined) {
      values.amount = String(dto.amount);
    }
    if (dto.taxAmount !== undefined) {
      values.taxAmount = String(dto.taxAmount);
    }
    if (dto.sellerName !== undefined) {
      values.sellerName = dto.sellerName;
    }
    if (dto.buyerName !== undefined) {
      values.buyerName = dto.buyerName;
    }
    if (dto.category !== undefined) {
      values.category = dto.category;
    }

    if (Object.keys(values).length === 0) {
      throw new BadRequestException('至少提供一个可更新字段');
    }

    try {
      const rows: InvoiceRow[] = await this.db
        .update(invoice)
        .set(values)
        .where(and(eq(invoice.id, id), eq(invoice.createdBy, userId)))
        .returning();
      const row: InvoiceRow | undefined = rows[0];
      if (row === undefined) {
        throw new NotFoundException('发票不存在或已被删除');
      }
      return mapInvoiceRow(row);
    } catch (error: unknown) {
      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }
      if (isUniqueViolation(error)) {
        throw new ConflictException('该发票号已登记');
      }
      this.logDatabaseError('更新发票失败', error);
      throw new BadRequestException('发票更新失败，请稍后重试');
    }
  }

  async checkDuplicate(
    keyword: string,
    userId: string,
    roles: string[],
  ): Promise<InvoiceDuplicateResponse> {
    const rowLevelCondition: SQL | undefined = this.getRowLevelCondition(
      userId,
      roles,
    );
    const rows: InvoiceRow[] = await this.db
      .select()
      .from(invoice)
      .where(
        rowLevelCondition === undefined
          ? eq(invoice.invoiceNumber, keyword)
          : and(eq(invoice.invoiceNumber, keyword), rowLevelCondition),
      );

    return {
      duplicates: rows.map((row: InvoiceRow): Invoice => mapInvoiceRow(row)),
    };
  }

  async recognize(dto: InvoiceOcrRequestDto): Promise<InvoiceOcrResult> {
    if (dto.fileType === 'image') {
      const result: unknown = await this.callPlugin(
        'invoice-ocr',
        'imageToJson',
        { images: [dto.fileUrl] },
      );
      return this.normalizeOcrResult(result);
    }

    const parsedDocument: unknown = await this.callPlugin(
      'invoice-doc-parser',
      'parseDocToMarkdown',
      { fileUrl: [dto.fileUrl] },
    );
    const invoiceText: string = readStringField(
      readPluginObject(parsedDocument),
      'content',
    );
    if (!invoiceText.trim()) {
      this.logger.error('发票 PDF 文本解析结果为空');
      throw new BadRequestException('发票文档解析失败，请改用人工填写');
    }

    const result: unknown = await this.callPlugin(
      'invoice-text-to-json',
      'textToJson',
      { invoiceText },
    );
    return this.normalizeOcrResult(result);
  }

  private validateCategory(category: InvoiceCategory): void {
    if (!isInvoiceCategory(category)) {
      throw new BadRequestException('发票类别不合法');
    }
  }

  private getRowLevelCondition(
    userId: string,
    roles: string[],
  ): SQL | undefined {
    const hasGlobalAccess: boolean =
      roles.includes(APP_ROLES.finance) || roles.includes(APP_ROLES.admin);
    return hasGlobalAccess ? undefined : eq(invoice.createdBy, userId);
  }

  private validateOptionalCategory(
    category: InvoiceCategory | undefined,
  ): void {
    if (category !== undefined) {
      this.validateCategory(category);
    }
  }

  private async callPlugin(
    pluginInstanceId: string,
    actionKey: string,
    input: PluginInput,
  ): Promise<unknown> {
    try {
      return await this.capabilityService
        .load(pluginInstanceId)
        .call(actionKey, input);
    } catch (error: unknown) {
      const failure: PluginFailureLog = {
        pluginInstanceId,
        actionKey,
        outputMode: 'unary',
        inputKeys: Object.keys(input),
        error: getErrorMessage(error),
      };
      this.logger.error(
        JSON.stringify(failure),
        error instanceof Error ? error.stack : undefined,
      );
      throw new BadRequestException('发票识别失败，请改用人工填写');
    }
  }

  private normalizeOcrResult(result: unknown): InvoiceOcrResult {
    const value: PluginObject = readPluginObject(result);
    const categoryValue: string = readStringField(value, 'category');

    return {
      invoiceNumber: readStringField(value, 'invoiceNumber'),
      invoiceCode: readStringField(value, 'invoiceCode'),
      invoiceDate: readStringField(value, 'invoiceDate'),
      amount: readNumberField(value, 'amount'),
      taxAmount: readNumberField(value, 'taxAmount'),
      sellerName: readStringField(value, 'sellerName'),
      buyerName: readStringField(value, 'buyerName'),
      category: isInvoiceCategory(categoryValue) ? categoryValue : 'other',
    };
  }

  private logDatabaseError(message: string, error: unknown): void {
    this.logger.error(
      message,
      error instanceof Error ? error.stack : JSON.stringify(error),
    );
  }
}
