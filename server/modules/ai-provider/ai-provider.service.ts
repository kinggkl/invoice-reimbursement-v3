import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import type {
  ChatCompletionRequest,
  ChatCompletionResponse,
  ChatMessage,
  ImageUrlContentPart,
  TextContentPart,
} from '@server/modules/ai-provider/openai-chat-completions.adapter';
import {
  OpenAIChatCompletionsAdapter,
  RetryableError,
} from '@server/modules/ai-provider/openai-chat-completions.adapter';
import type {
  ModelConfig,
  ProviderConfig,
} from '@server/modules/ai-provider/ai-provider.config';
import {
  AI_PROVIDER_DEFAULT_TEMPERATURE,
  AI_PROVIDER_RETRY_BACKOFF_MS,
  AI_PROVIDER_RETRY_COUNT,
} from '@server/modules/ai-provider/ai-provider.config';
import { loadAiProviders } from '@server/modules/ai-provider/ai-provider.loader';

export interface JsonField {
  name: string;
  description: string;
  type: string;
}

interface ResolvedModel {
  provider: ProviderConfig;
  model: ModelConfig;
}

type ErrorCategory = 'retryable' | 'non_retryable';

const MODEL_REFERENCE_PATTERN: RegExp = /^([^/]+)\/([^/]+)$/u;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const getErrorCategory = (error: unknown): ErrorCategory => {
  if (error instanceof RetryableError) {
    return 'retryable';
  }
  if (error instanceof Error && error.message.startsWith('[retryable]')) {
    return 'retryable';
  }
  return 'non_retryable';
};

const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : '未知错误';

const withErrorCategory = (
  error: unknown,
  category: ErrorCategory,
): Error => {
  const message: string = getErrorMessage(error);
  const prefix: string = `[${category}]`;
  return message.startsWith(prefix)
    ? new Error(message)
    : new Error(`${prefix} ${message}`);
};

const delay = async (milliseconds: number): Promise<void> => {
  await new Promise<void>((resolve: () => void): void => {
    setTimeout(resolve, milliseconds);
  });
};

const buildJsonExtractionPrompt = (jsonStructure: JsonField[]): string => {
  const fields: string = jsonStructure
    .map(
      (field: JsonField): string =>
        `- ${field.name}（${field.type}）：${field.description}`,
    )
    .join('\n');
  return [
    '你是专业的结构化信息提取助手。',
    '请根据用户输入提取信息，并只返回一个合法的 JSON 对象。',
    '期望字段：',
    fields || '- 无额外字段说明',
  ].join('\n');
};

const findClosingBrace = (
  content: string,
  startIndex: number,
): number | undefined => {
  let depth: number = 0;
  let inString: boolean = false;
  let escaped: boolean = false;

  for (
    let index: number = startIndex;
    index < content.length;
    index += 1
  ) {
    const character: string = content[index] ?? '';
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (character === '\\') {
        escaped = true;
      } else if (character === '"') {
        inString = false;
      }
      continue;
    }

    if (character === '"') {
      inString = true;
    } else if (character === '{') {
      depth += 1;
    } else if (character === '}') {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }

  return undefined;
};

const findFirstJsonObject = (content: string): string | undefined => {
  for (let index: number = 0; index < content.length; index += 1) {
    if (content[index] !== '{') {
      continue;
    }
    const endIndex: number | undefined = findClosingBrace(content, index);
    if (endIndex !== undefined) {
      return content.slice(index, endIndex + 1);
    }
  }
  return undefined;
};

const parseJsonObject = (content: string): Record<string, unknown> => {
  try {
    const parsed: unknown = JSON.parse(content);
    if (isRecord(parsed)) {
      return parsed;
    }
  } catch (_error: unknown) {
    // 尝试从 Markdown 或附加说明中提取 JSON 对象。
  }

  const jsonBlock: string | undefined = findFirstJsonObject(content);
  if (jsonBlock !== undefined) {
    try {
      const parsedBlock: unknown = JSON.parse(jsonBlock);
      if (isRecord(parsedBlock)) {
        return parsedBlock;
      }
    } catch (_error: unknown) {
      // 统一转换为结构化解析错误，避免回显模型响应正文。
    }
  }

  throw new Error('模型响应无法解析为 JSON 对象');
};

@Injectable()
export class AiProviderService {
  private readonly logger: Logger = new Logger(AiProviderService.name);
  private readonly adapter: OpenAIChatCompletionsAdapter;
  private readonly providers: ProviderConfig[];

  public constructor(http: HttpService) {
    this.adapter = new OpenAIChatCompletionsAdapter(http);
    this.providers = loadAiProviders();
  }

  public getProviderCount(): number {
    return this.providers.length;
  }

  public async completeText(
    modelRef: string,
    messages: ChatMessage[],
  ): Promise<string> {
    const startedAt: number = Date.now();
    let errorCategory: ErrorCategory | null = null;

    try {
      const resolvedModel: ResolvedModel = this.resolveModel(modelRef);
      let retryIndex: number = 0;

      while (true) {
        try {
          const request: ChatCompletionRequest = {
            provider: resolvedModel.provider,
            modelId: resolvedModel.model.id,
            messages,
            maxTokens: resolvedModel.model.maxTokens,
            temperature:
              resolvedModel.model.temperature ?? AI_PROVIDER_DEFAULT_TEMPERATURE,
            jsonMode: resolvedModel.model.jsonMode,
          };
          const response: ChatCompletionResponse =
            await this.adapter.complete(request);
          return response.content;
        } catch (error: unknown) {
          const category: ErrorCategory = getErrorCategory(error);
          if (
            !(error instanceof RetryableError) ||
            retryIndex >= AI_PROVIDER_RETRY_COUNT
          ) {
            errorCategory = category;
            throw withErrorCategory(error, category);
          }

          const backoffIndex: number = Math.min(
            retryIndex,
            Math.max(AI_PROVIDER_RETRY_BACKOFF_MS.length - 1, 0),
          );
          const backoffMs: number =
            AI_PROVIDER_RETRY_BACKOFF_MS[backoffIndex] ?? 0;
          retryIndex += 1;
          this.logger.warn(
            JSON.stringify({
              modelRef,
              errorCategory: category,
            }),
          );
          await delay(backoffMs);
        }
      }
    } catch (error: unknown) {
      errorCategory = getErrorCategory(error);
      throw withErrorCategory(error, errorCategory);
    } finally {
      this.logger.log(
        JSON.stringify({
          modelRef,
          durationMs: Date.now() - startedAt,
          errorCategory,
        }),
      );
    }
  }

  public async extractJson(
    modelRef: string,
    prompt: string,
    jsonStructure: JsonField[],
  ): Promise<Record<string, unknown>> {
    const startedAt: number = Date.now();
    let errorCategory: ErrorCategory | null = null;

    try {
      const messages: ChatMessage[] = [
        {
          role: 'system',
          content: buildJsonExtractionPrompt(jsonStructure),
        },
        { role: 'user', content: prompt },
      ];
      const content: string = await this.completeText(modelRef, messages);
      return parseJsonObject(content);
    } catch (error: unknown) {
      errorCategory = getErrorCategory(error);
      throw withErrorCategory(error, errorCategory);
    } finally {
      this.logger.log(
        JSON.stringify({
          modelRef,
          durationMs: Date.now() - startedAt,
          errorCategory,
        }),
      );
    }
  }

  public async extractImageJson(
    modelRef: string,
    imageUrl: string,
    prompt: string,
    jsonStructure: JsonField[],
  ): Promise<Record<string, unknown>> {
    const startedAt: number = Date.now();
    let errorCategory: ErrorCategory | null = null;

    try {
      const userContent: Array<TextContentPart | ImageUrlContentPart> = [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: imageUrl } },
      ];
      const messages: ChatMessage[] = [
        {
          role: 'system',
          content: buildJsonExtractionPrompt(jsonStructure),
        },
        { role: 'user', content: userContent },
      ];
      const content: string = await this.completeText(modelRef, messages);
      return parseJsonObject(content);
    } catch (error: unknown) {
      errorCategory = getErrorCategory(error);
      throw withErrorCategory(error, errorCategory);
    } finally {
      this.logger.log(
        JSON.stringify({
          modelRef,
          durationMs: Date.now() - startedAt,
          errorCategory,
        }),
      );
    }
  }

  private resolveModel(modelRef: string): ResolvedModel {
    const match: RegExpMatchArray | null = modelRef.match(
      MODEL_REFERENCE_PATTERN,
    );
    if (match === null) {
      throw new Error('模型引用格式无效，应为 providerId/modelId');
    }

    const providerId: string = match[1] ?? '';
    const modelId: string = match[2] ?? '';
    const provider: ProviderConfig | undefined = this.providers.find(
      (item: ProviderConfig): boolean => item.id === providerId,
    );
    if (provider === undefined) {
      throw new Error(`未找到模型提供商 ${providerId}`);
    }

    const model: ModelConfig | undefined = provider.models.find(
      (item: ModelConfig): boolean => item.id === modelId,
    );
    if (model === undefined) {
      throw new Error(`未找到模型 ${modelRef}`);
    }

    return { provider, model };
  }
}

export type { ChatMessage } from '@server/modules/ai-provider/openai-chat-completions.adapter';
