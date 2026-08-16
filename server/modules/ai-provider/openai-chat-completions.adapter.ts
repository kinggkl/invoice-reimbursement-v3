import { Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { isAxiosError, type AxiosResponse } from 'axios';
import type { ProviderConfig } from '@server/modules/ai-provider/ai-provider.config';
import {
  AI_PROVIDER_TIMEOUT_MS,
} from '@server/modules/ai-provider/ai-provider.config';

const API_KEY_REFERENCE_PATTERN: RegExp =
  /^\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))$/u;

const resolveApiKeyValue = (reference: string): string => {
  if (reference === '') {
    return reference;
  }
  const match: RegExpMatchArray | null = reference.match(
    API_KEY_REFERENCE_PATTERN,
  );
  if (match === null) {
    throw new Error('provider apiKey 必须是 $VAR 或 ${VAR} 引用或空字符串');
  }
  const variableName: string | undefined = match[1] ?? match[2];
  if (variableName === undefined) {
    throw new Error('provider apiKey 环境变量名无效');
  }
  const value: string | undefined = process.env[variableName];
  if (value === undefined) {
    throw new Error(`provider apiKey 环境变量 ${variableName} 未配置`);
  }
  return value;
};

export interface TextContentPart {
  type: 'text';
  text: string;
}

export interface ImageUrlContentPart {
  type: 'image_url';
  image_url: {
    url: string;
  };
}

export type ChatMessageContent =
  | string
  | Array<TextContentPart | ImageUrlContentPart>;

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: ChatMessageContent;
}

export interface ChatCompletionRequest {
  provider: ProviderConfig;
  modelId: string;
  messages: ChatMessage[];
  maxTokens: number;
  temperature: number;
  jsonMode: boolean;
}

export interface ChatCompletionUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface ChatCompletionResponse {
  content: string;
  usage?: ChatCompletionUsage;
}

export interface OpenAiChatCompletionRequestBody {
  model: string;
  messages: ChatMessage[];
  max_tokens: number;
  temperature: number;
  response_format?: {
    type: 'json_object';
  };
}

export interface OpenAiChatCompletionResponseBody {
  choices: Array<{
    message: {
      content: string | null;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

export class RetryableError extends Error {
  public readonly category = 'retryable' as const;
  public readonly statusCode?: number;

  public constructor(message: string, statusCode?: number) {
    super(message);
    this.name = RetryableError.name;
    this.statusCode = statusCode;
  }
}

export class NonRetryableError extends Error {
  public readonly category = 'non_retryable' as const;
  public readonly statusCode?: number;
  public readonly responseSummary?: string;

  public constructor(
    message: string,
    statusCode?: number,
    responseSummary?: string,
  ) {
    super(message);
    this.name = NonRetryableError.name;
    this.statusCode = statusCode;
    this.responseSummary = responseSummary;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const valueToSummary = (value: unknown): string | undefined => {
  if (typeof value === 'string' && value.trim() !== '') {
    return value.slice(0, 200);
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return undefined;
};

const responseSummary = (data: unknown): string => {
  if (typeof data === 'string') {
    return data.slice(0, 200);
  }
  if (!isRecord(data)) {
    return '无响应摘要';
  }

  const directMessage: string | undefined = valueToSummary(data.message);
  if (directMessage !== undefined) {
    return directMessage;
  }

  const directError: string | undefined = valueToSummary(data.error);
  if (directError !== undefined) {
    return directError;
  }

  if (isRecord(data.error)) {
    const nestedMessage: string | undefined = valueToSummary(data.error.message);
    if (nestedMessage !== undefined) {
      return nestedMessage;
    }
    const nestedCode: string | undefined = valueToSummary(data.error.code);
    if (nestedCode !== undefined) {
      return nestedCode;
    }
  }

  const code: string | undefined = valueToSummary(data.code);
  return code ?? '无响应摘要';
};

const readUsage = (value: unknown): ChatCompletionUsage | undefined => {
  if (!isRecord(value)) {
    return undefined;
  }

  const usage: ChatCompletionUsage = {};
  const promptTokens: unknown = value.prompt_tokens;
  const completionTokens: unknown = value.completion_tokens;
  const totalTokens: unknown = value.total_tokens;

  if (typeof promptTokens === 'number') {
    usage.promptTokens = promptTokens;
  }
  if (typeof completionTokens === 'number') {
    usage.completionTokens = completionTokens;
  }
  if (typeof totalTokens === 'number') {
    usage.totalTokens = totalTokens;
  }

  return Object.keys(usage).length > 0 ? usage : undefined;
};

const parseResponse = (value: unknown): ChatCompletionResponse => {
  if (!isRecord(value) || !Array.isArray(value.choices)) {
    throw new NonRetryableError('上游响应缺少 choices 字段');
  }

  const firstChoice: unknown = value.choices[0];
  if (!isRecord(firstChoice) || !isRecord(firstChoice.message)) {
    throw new NonRetryableError('上游响应缺少首个消息');
  }

  const content: unknown = firstChoice.message.content;
  if (typeof content !== 'string') {
    throw new NonRetryableError('上游响应 content 不是字符串');
  }

  return {
    content,
    usage: readUsage(value.usage),
  };
};

export class OpenAIChatCompletionsAdapter {
  private readonly logger: Logger = new Logger(
    OpenAIChatCompletionsAdapter.name,
  );

  public constructor(private readonly http: HttpService) {}

  public async complete(
    request: ChatCompletionRequest,
  ): Promise<ChatCompletionResponse> {
    const modelRef: string = `${request.provider.id}/${request.modelId}`;
    const startedAt: number = Date.now();
    let errorCategory: string | null = null;

    try {
      const baseUrl: string = request.provider.baseUrl.replace(/\/+$/u, '');
      const url: string = `${baseUrl}/chat/completions`;
      const body: OpenAiChatCompletionRequestBody = {
        model: request.modelId,
        messages: request.messages,
        max_tokens: request.maxTokens,
        temperature: request.temperature,
        ...(request.jsonMode
          ? { response_format: { type: 'json_object' as const } }
          : {}),
      };
      const apiKey: string = resolveApiKeyValue(request.provider.apiKey);
      const response: AxiosResponse<OpenAiChatCompletionResponseBody> =
        await this.http.axiosRef.post<OpenAiChatCompletionResponseBody>(
          url,
          body,
          {
            timeout: AI_PROVIDER_TIMEOUT_MS,
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
          },
        );

      return parseResponse(response.data);
    } catch (error: unknown) {
      if (error instanceof RetryableError) {
        errorCategory = error.category;
        throw error;
      }
      if (error instanceof NonRetryableError) {
        errorCategory = error.category;
        throw error;
      }

      if (isAxiosError(error)) {
        const statusCode: number | undefined = error.response?.status;
        if (statusCode === 429 || (statusCode !== undefined && statusCode >= 500)) {
          errorCategory = 'retryable';
          throw new RetryableError(
            `上游请求失败（HTTP ${String(statusCode)}）`,
            statusCode,
          );
        }
        if (statusCode !== undefined && statusCode >= 400 && statusCode < 500) {
          const summary: string = responseSummary(error.response?.data);
          errorCategory = 'non_retryable';
          throw new NonRetryableError(
            `上游请求失败（HTTP ${String(statusCode)}）：${summary}`,
            statusCode,
            summary,
          );
        }
        if (error.response === undefined) {
          errorCategory = 'retryable';
          throw new RetryableError('上游网络请求失败或超时');
        }

        errorCategory = 'non_retryable';
        throw new NonRetryableError(
          `上游请求失败（HTTP ${String(statusCode ?? 0)}）`,
          statusCode,
        );
      }

      errorCategory = 'retryable';
      throw new RetryableError('上游请求发生未知网络错误');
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
}
