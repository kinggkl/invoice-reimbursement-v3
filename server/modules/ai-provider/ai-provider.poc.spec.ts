/**
 * POC 验证 spec：ai-provider 真实第三方 API 调用链路
 * 注意：真实网络调用；仅 POC 验证用。
 * 脱敏说明：公开仓库不含真实发票样本与票面真值，断言为格式/关系校验；
 * 样本文件存在时执行链路测试，缺失时自动跳过。
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import axios from 'axios';
import { HttpService } from '@nestjs/axios';
import { AiProviderService } from './ai-provider.service';
import type { JsonField } from './ai-provider.service';

const loadEnvLocal = (): void => {
  const filePath: string = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(filePath)) {
    return;
  }
  const raw: string = fs.readFileSync(filePath, 'utf-8');
  for (const line of raw.split('\n') as string[]) {
    const trimmed: string = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) {
      continue;
    }
    const index: number = trimmed.indexOf('=');
    if (index <= 0) {
      continue;
    }
    const key: string = trimmed.slice(0, index).trim();
    const value: string = trimmed.slice(index + 1).trim();
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
};

// 真实发票样本（仅内部环境存在；公开仓库无此文件，测试自动跳过）
const SAMPLE_IMAGE: string =
  '/home/debian/invoice-reimbursement/context/samples/invoice-sample-p1.png';
const hasSampleImage: boolean = fs.existsSync(SAMPLE_IMAGE);

const INVOICE_FIELDS: JsonField[] = [
  { name: 'invoiceNumber', type: 'String', description: '发票号码' },
  { name: 'invoiceCode', type: 'String', description: '发票代码，可能为空' },
  { name: 'invoiceDate', type: 'String', description: '开票日期，格式 YYYY-MM-DD' },
  { name: 'amount', type: 'Number', description: '价税合计金额，仅输出数字' },
  { name: 'taxAmount', type: 'Number', description: '税额，仅输出数字，无法识别则为0' },
  { name: 'sellerName', type: 'String', description: '销售方名称' },
  { name: 'buyerName', type: 'String', description: '购买方名称' },
  { name: 'category', type: 'String', description: '消费类别，取值仅限 transport/meal/accommodation/office/other' },
];

const CATEGORY_VALUES: string[] = [
  'transport',
  'meal',
  'accommodation',
  'office',
  'other',
];

describe('ai-provider POC 真实调用', () => {
  let service: AiProviderService;

  beforeAll(() => {
    loadEnvLocal();
    const httpService: HttpService = new HttpService(axios.create());
    service = new AiProviderService(httpService);
  });

  it(
    'completeText: 政策问答真实调用（ark/deepseek-v4-flash）',
    async () => {
      const answer: string = await service.completeText(
        'ark/deepseek-v4-flash',
        [
          {
            role: 'system',
            content:
              '你是企业费用报销政策问答助手，仅依据提供的政策内容回答，政策中未涉及的请说明不确定',
          },
          {
            role: 'user',
            content:
              '问题：出差住宿标准是多少？\n参考政策：【差旅管理办法】住宿费标准按城市分级执行。',
          },
        ],
      );
      expect(typeof answer).toBe('string');
      expect(answer.trim().length).toBeGreaterThan(0);
      expect(answer).toMatch(/住宿|差旅|标准/u);
    },
    120000,
  );

  (hasSampleImage ? it : it.skip)(
    'extractImageJson: 图片识别真实调用（ark/doubao-seed-2.0-lite）',
    async () => {
      const imageBytes: Buffer = fs.readFileSync(SAMPLE_IMAGE);
      const imageUrl: string =
        `data:image/png;base64,${imageBytes.toString('base64')}`;
      const result: Record<string, unknown> = await service.extractImageJson(
        'ark/doubao-seed-2.0-lite',
        imageUrl,
        '你是专业的财务发票识别助手。请仔细识别图片中的发票内容，准确提取各字段信息。金额类字段只输出数字。如果某字段无法从图片中识别，输出空字符串或0，不要编造数据。',
        INVOICE_FIELDS,
      );
      // 脱敏断言：格式与关系校验（票面真值不写入公开仓库）
      expect(typeof result.invoiceNumber).toBe('string');
      expect(result.invoiceNumber as string).toMatch(/^\d{15,25}$/u);
      expect(typeof result.invoiceDate).toBe('string');
      expect(result.invoiceDate as string).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
      expect(typeof result.amount).toBe('number');
      expect(typeof result.taxAmount).toBe('number');
      expect((result.amount as number) > (result.taxAmount as number)).toBe(
        true,
      );
      expect(typeof result.sellerName).toBe('string');
      expect((result.sellerName as string).length).toBeGreaterThan(0);
      expect(typeof result.buyerName).toBe('string');
      expect((result.buyerName as string).length).toBeGreaterThan(0);
      expect(CATEGORY_VALUES).toContain(result.category);
    },
    120000,
  );

  it(
    'extractJson: 文本结构化真实调用（ark/deepseek-v4-flash）',
    async () => {
      const result: Record<string, unknown> = await service.extractJson(
        'ark/deepseek-v4-flash',
        '请从以下文本提取信息：发票号码 12345678，金额 520.5 元',
        [
          { name: 'invoiceNumber', type: 'String', description: '发票号码' },
          { name: 'amount', type: 'Number', description: '金额' },
        ],
      );
      expect(result.invoiceNumber).toBe('12345678');
      expect(result.amount).toBe(520.5);
    },
    120000,
  );
});
