export interface ProviderConfig {
  id: string;
  baseUrl: string;
  api: 'openai-completions';
  apiKey: string;
  models: ModelConfig[];
}

export interface ModelConfig {
  id: string;
  input: Array<'text' | 'image'>;
  maxTokens: number;
  temperature?: number;
  jsonMode: boolean;
}

export const AI_PROVIDER_DEFAULT_MAX_TOKENS: number = 4096;
export const AI_PROVIDER_DEFAULT_TEMPERATURE: number = 0.3;
export const AI_PROVIDER_CONNECT_TIMEOUT_MS: number = 10_000;
export const AI_PROVIDER_TIMEOUT_MS: number = 120_000;
export const AI_PROVIDER_RETRY_COUNT: number = 3;
export const AI_PROVIDER_RETRY_BACKOFF_MS: number[] = [1_000, 2_000, 4_000];
