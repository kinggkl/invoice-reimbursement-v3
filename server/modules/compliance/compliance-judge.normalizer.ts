import {
  COMPLIANCE_SEVERITIES,
  PRECHECK_CONCLUSIONS,
  RISK_LEVELS,
  type ComplianceSeverity,
  type PrecheckConclusion,
  type PrecheckHitRule,
  type PrecheckResult,
  type PrecheckRiskItem,
  type RiskLevel,
} from '@shared/api.interface';

import type { CrossCheckItem } from './cross-check.service';

interface PluginObject {
  [key: string]: unknown;
}

const FALLBACK_OVERALL_ANALYSIS: string = 'AI 预审暂不可用，请人工复核';
const FALLBACK_CROSS_CHECK_SUMMARY: string = '确定性校验结果已附上';

const isPluginObject = (value: unknown): value is PluginObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const unwrapPluginResult = (result: unknown): PluginObject => {
  if (!isPluginObject(result)) {
    return {};
  }
  const output: unknown = result.output;
  return isPluginObject(output) ? output : result;
};

const readNonEmptyString = (
  value: PluginObject,
  key: string,
  fallback: string,
): string => {
  const field: unknown = value[key];
  return typeof field === 'string' && field.trim() ? field : fallback;
};

const readSeverity = (value: unknown): ComplianceSeverity =>
  typeof value === 'string' &&
  COMPLIANCE_SEVERITIES.includes(value as ComplianceSeverity)
    ? (value as ComplianceSeverity)
    : 'warn';

const readStringArray = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item: unknown): item is string => typeof item === 'string')
    : [];

const normalizeHitRules = (value: unknown): PrecheckHitRule[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  const hitRules: PrecheckHitRule[] = [];
  for (const item of value) {
    if (!isPluginObject(item)) {
      continue;
    }
    const ruleId: unknown = item.ruleId;
    const ruleName: unknown = item.ruleName;
    const matchReason: unknown = item.matchReason;
    if (
      typeof ruleId !== 'string' ||
      typeof ruleName !== 'string' ||
      typeof matchReason !== 'string'
    ) {
      continue;
    }
    hitRules.push({
      ruleId,
      ruleName,
      severity: readSeverity(item.severity),
      matchReason,
    });
  }
  return hitRules;
};

const normalizeRisks = (value: unknown): PrecheckRiskItem[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  const risks: PrecheckRiskItem[] = [];
  for (const item of value) {
    if (!isPluginObject(item)) {
      continue;
    }
    const code: unknown = item.code;
    const title: unknown = item.title;
    const evidence: unknown = item.evidence;
    const suggestion: unknown = item.suggestion;
    if (
      typeof code !== 'string' ||
      typeof title !== 'string' ||
      typeof evidence !== 'string' ||
      typeof suggestion !== 'string'
    ) {
      continue;
    }
    risks.push({
      code,
      title,
      severity: readSeverity(item.severity),
      evidence,
      relatedRuleIds: readStringArray(item.relatedRuleIds),
      suggestion,
    });
  }
  return risks;
};

const readConfidence = (value: PluginObject): number => {
  const rawConfidence: unknown = value.confidence;
  if (typeof rawConfidence !== 'number' && typeof rawConfidence !== 'string') {
    return 0;
  }
  const confidence: number = Number(rawConfidence);
  if (!Number.isFinite(confidence)) {
    return 0;
  }
  return Math.min(1, Math.max(0, confidence));
};

const hasCrossCheckError = (items: CrossCheckItem[]): boolean =>
  items.some((item: CrossCheckItem): boolean => item.severity === 'error');

const buildCrossCheckSummary = (items: CrossCheckItem[]): string => {
  if (items.length === 0) {
    return '未发现确定性校验问题';
  }

  let errorCount: number = 0;
  let warningCount: number = 0;
  let infoCount: number = 0;
  for (const item of items) {
    if (item.severity === 'error') {
      errorCount += 1;
    } else if (item.severity === 'warn') {
      warningCount += 1;
    } else {
      infoCount += 1;
    }
  }
  return `确定性校验发现 ${errorCount} 个错误、${warningCount} 个预警、${infoCount} 个提示`;
};

export const createFallbackPrecheckResult = (): PrecheckResult => ({
  conclusion: 'need_human_review',
  riskLevel: 'medium',
  overallAnalysis: FALLBACK_OVERALL_ANALYSIS,
  confidence: 0,
  hitRules: [],
  risks: [],
  crossCheckSummary: FALLBACK_CROSS_CHECK_SUMMARY,
});

export const normalizePrecheckResult = (
  result: unknown,
  crossCheckItems: CrossCheckItem[],
): PrecheckResult => {
  const value: PluginObject = unwrapPluginResult(result);
  const rawConclusion: unknown = value.conclusion;
  const conclusion: PrecheckConclusion =
    typeof rawConclusion === 'string' &&
    PRECHECK_CONCLUSIONS.includes(rawConclusion as PrecheckConclusion)
      ? (rawConclusion as PrecheckConclusion)
      : 'need_human_review';
  const rawRiskLevel: unknown = value.riskLevel;
  const riskLevel: RiskLevel =
    typeof rawRiskLevel === 'string' &&
    RISK_LEVELS.includes(rawRiskLevel as RiskLevel)
      ? (rawRiskLevel as RiskLevel)
      : 'medium';
  const crossCheckHasError: boolean = hasCrossCheckError(crossCheckItems);
  const rawCrossCheckSummary: string = readNonEmptyString(
    value,
    'crossCheckSummary',
    buildCrossCheckSummary(crossCheckItems),
  );

  return {
    conclusion: crossCheckHasError ? 'need_human_review' : conclusion,
    riskLevel,
    overallAnalysis: readNonEmptyString(
      value,
      'overallAnalysis',
      'AI 未提供总体分析，请人工复核',
    ),
    confidence: readConfidence(value),
    hitRules: normalizeHitRules(value.hitRules),
    risks: normalizeRisks(value.risks),
    crossCheckSummary: rawCrossCheckSummary,
  };
};
