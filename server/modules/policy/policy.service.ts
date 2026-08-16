import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import {
  CapabilityService,
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { and, desc, eq, ilike, or } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import { policyDoc } from '@server/database/schema';
import {
  type PolicyAskResponse,
  type PolicyDocListResponse,
} from '@shared/api.interface';
import { mapPolicyDoc } from '../admin/admin.mapper';
import { AiProviderService } from '@server/modules/ai-provider/ai-provider.service';

type AiProviderErrorCategory = 'retryable' | 'non_retryable';

type PolicyDocRow = typeof policyDoc.$inferSelect;

const MAX_POLICY_QUESTION_LENGTH: number = 500;

const getAiProviderErrorCategory = (error: unknown): AiProviderErrorCategory =>
  error instanceof Error && error.message.startsWith('[retryable]')
    ? 'retryable'
    : 'non_retryable';

@Injectable()
export class PolicyService {
  private readonly logger = new Logger(PolicyService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
    @Inject()
    private readonly capabilityService: CapabilityService,
    @Inject()
    private readonly aiProvider: AiProviderService,
  ) {}

  async list(page: number, pageSize: number): Promise<PolicyDocListResponse> {
    const safePage: number = page > 0 ? page : 1;
    const safeSize: number =
      pageSize > 0 && pageSize <= 100 ? pageSize : 20;
    const rows: PolicyDocRow[] = await this.db
      .select()
      .from(policyDoc)
      .where(eq(policyDoc.isActive, true))
      .orderBy(desc(policyDoc.createdAt))
      .limit(safeSize)
      .offset((safePage - 1) * safeSize);
    const all: Array<{ id: string }> = await this.db
      .select({ id: policyDoc.id })
      .from(policyDoc)
      .where(eq(policyDoc.isActive, true));
    return {
      items: rows.map(mapPolicyDoc),
      total: all.length,
      page: safePage,
      pageSize: safeSize,
    };
  }

  async ask(question: string): Promise<PolicyAskResponse> {
    const normalizedQuestion: string =
      typeof question === 'string' ? question.trim() : '';
    if (
      normalizedQuestion.length === 0 ||
      normalizedQuestion.length > MAX_POLICY_QUESTION_LENGTH
    ) {
      throw new BadRequestException('问题不能为空且不能超过500字');
    }

    const words: string[] = normalizedQuestion
      .split(/\s+/u)
      .filter((word: string): boolean => word.length > 0);
    const conditions: Array<SQL | undefined> = words.map(
      (word: string): SQL | undefined =>
        or(
          ilike(policyDoc.title, `%${word}%`),
          ilike(policyDoc.content, `%${word}%`),
        ),
    );
    const matched: PolicyDocRow[] =
      conditions.length > 0
        ? await this.db
            .select()
            .from(policyDoc)
            .where(and(eq(policyDoc.isActive, true), or(...conditions)))
            .orderBy(desc(policyDoc.createdAt))
            .limit(10)
        : [];
    const rows: PolicyDocRow[] =
      matched.length > 0
        ? matched
        : await this.db
            .select()
            .from(policyDoc)
            .where(eq(policyDoc.isActive, true))
            .orderBy(desc(policyDoc.createdAt))
            .limit(3);
    const sources: Array<{ id: string; title: string }> = rows.map(
      (row: PolicyDocRow): { id: string; title: string } => ({
        id: row.id,
        title: row.title,
      }),
    );
    const context: string = rows
      .map(
        (row: PolicyDocRow): string =>
          `【${row.title}】\n${row.content.slice(0, 1200)}`,
      )
      .join('\n\n')
      .slice(0, 4000);
    let answer: string = 'AI 服务暂不可用，请稍后重试或咨询财务部';
    if (
      process.env.AI_ROUTING_POLICY === 'third_party' &&
      this.hasConfiguredProviders()
    ) {
      const modelRef: string =
        process.env.AI_PROVIDER_MODEL_POLICY ?? 'deepseek/deepseek-chat';
      try {
        const thirdPartyAnswer: string = await this.aiProvider.completeText(
          modelRef,
          [
            {
              role: 'system',
              content:
                '你是企业费用报销政策问答助手，仅依据提供的政策内容回答，政策中未涉及的请说明不确定',
            },
            {
              role: 'user',
              content: `问题：${normalizedQuestion}\n参考政策：${context}`,
            },
          ],
        );
        return { answer: thirdPartyAnswer, sources };
      } catch (error: unknown) {
        this.logger.warn(
          JSON.stringify({
            modelRef,
            errorCategory: getAiProviderErrorCategory(error),
          }),
        );
      }
    }
    try {
      const streamResult: unknown = this.capabilityService
        .load('policy-qa')
        .callStream('textGenerate', {
          question: normalizedQuestion,
          policyContext: context,
        });
      const stream: AsyncIterable<Record<string, unknown>> =
        this.normalizeStream(await streamResult);
      const chunks: string[] = [];
      for await (const chunk of stream as AsyncIterable<Record<string, unknown>>) {
        if (typeof chunk.content === 'string') {
          chunks.push(chunk.content);
        }
      }
      answer = chunks.join('');
    } catch (error: unknown) {
      this.logger.warn(
        `政策问答插件调用失败：${
          error instanceof Error ? error.stack ?? error.message : String(error)
        }`,
      );
    }
    return { answer, sources };
  }

  private hasConfiguredProviders(): boolean {
    return this.aiProvider.getProviderCount() > 0;
  }

  private normalizeStream(
    value: unknown,
  ): AsyncIterable<Record<string, unknown>> {
    if (
      value &&
      typeof value === 'object' &&
      Symbol.asyncIterator in value
    ) {
      return value as AsyncIterable<Record<string, unknown>>;
    }
    if (value && typeof value === 'object' && 'output' in value) {
      const output: unknown = value.output;
      if (
        output &&
        typeof output === 'object' &&
        Symbol.asyncIterator in output
      ) {
        return output as AsyncIterable<Record<string, unknown>>;
      }
    }
    throw new Error('政策问答流式结果无效');
  }
}
