/**
 * POC 验证 spec：PDF 第三方链路（anydoc 转换 + 程序字段提取，零 AI 路径）
 * 脱敏说明：公开仓库不含真实发票样本，票面真值断言已移除，改为格式/关系校验；
 * 样本 PDF 存在时执行测试，缺失时自动跳过。
 */
import * as fs from 'node:fs';
import { toMarkdownBytes } from '@firecrawl/anydoc';
import {
  classifyCategoryByKeywords,
  extractInvoiceFields,
  missingFieldNames,
} from './invoice-field-extractor';
import type { ExtractedInvoiceFields } from './invoice-field-extractor';

const SAMPLE_PDF: string =
  '/home/debian/invoice-reimbursement/context/samples/34074535_1785601180898.pdf';
const hasSamplePdf: boolean = fs.existsSync(SAMPLE_PDF);

const CATEGORY_VALUES: string[] = [
  'transport',
  'meal',
  'accommodation',
  'office',
  'other',
];

(hasSamplePdf ? describe : describe.skip)(
  'PDF 第三方链路（anydoc + 程序提取器，零 AI）',
  () => {
    it('anydoc 转换 + 程序提取字段（格式与关系校验）', async () => {
      const bytes: Buffer = fs.readFileSync(SAMPLE_PDF);
      const markdown: string = await toMarkdownBytes(bytes);
      expect(markdown.trim().length).toBeGreaterThan(0);

      const fields: ExtractedInvoiceFields = extractInvoiceFields(markdown);
      const missing: string[] = missingFieldNames(fields);
      const category: string | null = classifyCategoryByKeywords(markdown);

      // 脱敏断言：格式/关系校验（票面真值不写入公开仓库）
      expect(fields.invoiceNumber ?? '').toMatch(/^\d{15,25}$/u);
      expect(fields.invoiceDate ?? '').toMatch(/^\d{4}-\d{2}-\d{2}$/u);
      expect(typeof fields.amount).toBe('number');
      expect(typeof fields.taxAmount).toBe('number');
      expect((fields.amount ?? 0) > (fields.taxAmount ?? 0)).toBe(true);
      expect(typeof fields.sellerName).toBe('string');
      expect((fields.sellerName ?? '').length).toBeGreaterThan(0);
      expect(typeof fields.buyerName).toBe('string');
      expect((fields.buyerName ?? '').length).toBeGreaterThan(0);
      if (category !== null) {
        expect(CATEGORY_VALUES).toContain(category);
      }
      // 除 invoiceCode（正常可为空）外无缺口 → 纯程序路径可达
      expect(missing.length).toBe(0);
    }, 60000);
  },
);
