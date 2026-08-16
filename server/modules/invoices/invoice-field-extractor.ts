/**
 * 发票字段程序提取器 v2（第一层，零 AI）
 * 输入：anydoc 转出的发票 Markdown（或纯文本）
 * 输出：8 字段中可程序确定的字段；无法确定的值返回 null，
 *       由调用方把缺口字段清单交给 AI 复核补全。
 *
 * 设计原则：保守提取——宁可返回 null 也不猜错。金额必须满足
 * 会计恒等式（价税合计 = 各加数之和，0.01 容差）才返回。
 *
 * 实测样本版式（123 份真实发票）：
 * - 税局标准数电票：标签与值混排表格，¥ 序列 3 值恒等式
 * - 航空电子客票：CNY 前缀、多值合计、标签带 * 包裹
 * - 滴滴电子发票：¥ 序列仅 2 值（不含税+税额），合计无货币符号
 * - 部分样本标签与冒号之间有空格（"发票号码 : "）
 */

export interface ExtractedInvoiceFields {
  invoiceNumber: string | null;
  invoiceCode: string | null;
  invoiceDate: string | null;
  amount: number | null;
  taxAmount: number | null;
  sellerName: string | null;
  buyerName: string | null;
  /** 程序不做消费类别推断，恒为 null，由调用方处理 */
  category: null;
}

const parseNumber = (value: string): number | null => {
  const normalized: string = value.replace(/,/gu, '');
  const parsed: number = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
};

const extractInvoiceNumber = (text: string): string | null => {
  const match: RegExpMatchArray | null =
    /发票号码\s*[：:]\s*[\s*]*(\d{8,20})/u.exec(text);
  return match?.[1]?.trim() || null;
};

const extractInvoiceCode = (text: string): string | null => {
  const match: RegExpMatchArray | null =
    /发票代码\s*[：:]\s*[\s*]*(\d{8,20})/u.exec(text);
  return match?.[1]?.trim() || null;
};

const extractInvoiceDate = (text: string): string | null => {
  // 优先带"开票日期/填开日期"标签的日期
  const labeled: RegExpMatchArray | null =
    /(?:开票日期|填开日期)[\s*]*[：:][\s*]*(\d{4})年(\d{1,2})月(\d{1,2})日/u.exec(
      text,
    );
  if (labeled !== null) {
    return `${labeled[1]}-${(labeled[2] ?? '').padStart(2, '0')}-${(labeled[3] ?? '').padStart(2, '0')}`;
  }
  const labeledIso: RegExpMatchArray | null =
    /(?:开票日期|填开日期)[\s*]*[：:][\s*]*(\d{4})[-/](\d{1,2})[-/](\d{1,2})/u.exec(
      text,
    );
  if (labeledIso !== null) {
    return `${labeledIso[1]}-${(labeledIso[2] ?? '').padStart(2, '0')}-${(labeledIso[3] ?? '').padStart(2, '0')}`;
  }
  return null;
};

/** 提取所有货币金额：¥、￥、CNY、RMB 前缀 */
const extractCurrencyValues = (text: string): number[] => {
  const values: number[] = [];
  const pattern: RegExp = /(?:[¥￥]|CNY|RMB)\s*([\d,]+(?:\.\d{1,2})?)/gu;
  let match: RegExpMatchArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const parsed: number | null = parseNumber(match[1] ?? '');
    if (parsed !== null) {
      values.push(parsed);
    }
  }
  return values;
};

/**
 * 金额与税额：恒等式 价税合计(M) = 各加数之和
 * - 序列 3 值（标准票）：M=最大值，加数 2 个 → 税额=较小者
 * - 序列 2 值（滴滴票）：M=两值之和，税额=较小者
 * - 序列 >3 值（机票）：M=最大值，税额语义不可靠 → null 交 AI
 */
const extractAmountPair = (
  text: string,
): { amount: number | null; taxAmount: number | null } => {
  const values: number[] = extractCurrencyValues(text);
  if (values.length < 2) {
    return { amount: null, taxAmount: null };
  }
  if (values.length === 2) {
    const left: number = values[0] ?? 0;
    const right: number = values[1] ?? 0;
    return { amount: round2(left + right), taxAmount: Math.min(left, right) };
  }
  const maxValue: number = Math.max(...values);
  const maxIndex: number = values.indexOf(maxValue);
  const addends: number[] = values.filter(
    (_value: number, index: number): boolean => index !== maxIndex,
  );
  const addendsTotal: number = addends.reduce(
    (sum: number, value: number): number => sum + value,
    0,
  );
  if (Math.abs(addendsTotal - maxValue) > 0.01) {
    return { amount: null, taxAmount: null };
  }
  const taxAmount: number | null =
    addends.length === 2 ? Math.min(...addends) : null;
  return { amount: maxValue, taxAmount };
};

const round2 = (value: number): number => Math.round(value * 100) / 100;

/** 名称提取 v4：两遍扫描，竖排交叉版式整篇放弃（交 AI） */
const extractPartyNames = (
  text: string,
): { buyerName: string | null; sellerName: string | null } => {
  interface NameMatch {
    index: number;
    prefix: string | undefined;
    name: string;
  }
  const matches: NameMatch[] = [];
  const inferContextPrefix = (index: number): string | undefined => {
    const context: string = text.slice(Math.max(0, index - 20), index);
    if (/购\s*买\s*方\s*信\s*息\s*\|\s*$/u.test(context)) {
      return '购';
    }
    if (/销\s*售\s*方\s*信\s*息\s*\|\s*$/u.test(context)) {
      return '销';
    }
    return undefined;
  };
  const pattern: RegExp =
    /(购|买|销|售)?\s*名\s*称[\s*]*[：:]\s*([^|\n]+?)(?=统一社会信用代码|售\s*(?:方|名)|买\s*(?:方|名)|方\s*方|开\s*票|项\s*目|单\s*位)/gu;
  let match: RegExpMatchArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const name: string = (match[2] ?? '').trim().replace(/^\*+\s*/u, '');
    if (name === '') {
      continue;
    }
    matches.push({
      index: match.index,
      prefix: match[1] ?? inferContextPrefix(match.index),
      name,
    });
  }

  // 交叉版式检测：任一名称前窗口（含匹配起点字符）出现 ≥2 个不同买卖
  // 标记字 → 整篇放弃。实测：3 月滴滴「购 销 名称：A 名称：B」版式下
  // 前缀与顺序均会归错方向；前缀字「销」常恰好位于窗口外，必须纳入起点。
  const hasCross: boolean = matches.some((item: NameMatch): boolean => {
    const window: string = text.slice(
      Math.max(0, item.index - 8),
      item.index + 1,
    );
    const markers: string[] = window.match(/[购买销售]/gu) ?? [];
    return new Set(markers).size >= 2;
  });
  if (hasCross) {
    return { buyerName: null, sellerName: null };
  }

  let buyerName: string | null = null;
  let sellerName: string | null = null;
  for (const item of matches as NameMatch[]) {
    if (item.prefix === '购' || item.prefix === '买') {
      buyerName = item.name;
    } else if (item.prefix === '销' || item.prefix === '售') {
      sellerName = item.name;
    }
  }
  return { buyerName, sellerName };
};

const extractAirTicketSeller = (text: string): string | null => {
  if (!/电子客票|航空运输电子客票行程单/u.test(text)) {
    return null;
  }
  const match: RegExpMatchArray | null =
    /填开单位[：:]?\s*([^|\n]+?)(?=[（(]国内官方网站|$)/u.exec(text);
  return match?.[1]?.trim() || null;
};

export const extractInvoiceFields = (
  markdown: string,
): ExtractedInvoiceFields => {
  const amountPair: { amount: number | null; taxAmount: number | null } =
    extractAmountPair(markdown);
  const partyNames: { buyerName: string | null; sellerName: string | null } =
    extractPartyNames(markdown);
  const airSeller: string | null = extractAirTicketSeller(markdown);
  return {
    invoiceNumber: extractInvoiceNumber(markdown),
    invoiceCode: extractInvoiceCode(markdown),
    invoiceDate: extractInvoiceDate(markdown),
    amount: amountPair.amount,
    taxAmount: amountPair.taxAmount,
    sellerName: partyNames.sellerName ?? airSeller,
    buyerName: partyNames.buyerName,
    category: null,
  };
};

/** 缺失字段清单（用于决定是否调用 AI 复核） */
export const missingFieldNames = (
  fields: ExtractedInvoiceFields,
): string[] => {
  const missing: string[] = [];
  if (fields.invoiceNumber === null) missing.push('invoiceNumber');
  if (fields.invoiceDate === null) missing.push('invoiceDate');
  if (fields.amount === null) missing.push('amount');
  if (fields.taxAmount === null) missing.push('taxAmount');
  if (fields.sellerName === null) missing.push('sellerName');
  if (fields.buyerName === null) missing.push('buyerName');
  // invoiceCode 经常为空属正常，不作为缺口
  return missing;
};

/** 消费类别关键词规则（零 AI 分类；匹配不到返回 null） */
export const classifyCategoryByKeywords = (
  markdown: string,
): string | null => {
  const normalized: string = markdown.replace(/\s+/gu, '');
  if (/住宿|酒店|宾馆|民宿|客房/u.test(normalized)) {
    return 'accommodation';
  }
  if (/餐饮|餐费|食品|外卖|饭店|餐厅/u.test(normalized)) {
    return 'meal';
  }
  if (/交通|打车|滴滴|出租|火车|高铁|机票|航空|客运|旅客运输/u.test(normalized)) {
    return 'transport';
  }
  if (/办公|文具|打印|耗材|电脑|设备/u.test(normalized)) {
    return 'office';
  }
  return null;
};
