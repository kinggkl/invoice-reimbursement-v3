import type { ModelConfig, ProviderConfig } from './ai-provider.config';

interface ConfigObject {
  [key: string]: unknown;
}

const API_KEY_REFERENCE_PATTERN: RegExp =
  /^\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))$/u;

const isConfigObject = (value: unknown): value is ConfigObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const missingFieldError = (context: string, field: string): Error =>
  new Error(`${context} 缺少字段 ${field}`);

const readRequiredString = (
  value: ConfigObject,
  field: string,
  context: string,
): string => {
  const fieldValue: unknown = value[field];
  if (typeof fieldValue !== 'string' || fieldValue.trim() === '') {
    throw missingFieldError(context, field);
  }
  return fieldValue;
};

const readModel = (value: unknown, providerId: string): ModelConfig => {
  const context: string = `provider ${providerId} 的 model`;
  if (!isConfigObject(value)) {
    throw new Error(`${context} 必须是对象`);
  }

  const id: string = readRequiredString(value, 'id', context);
  const inputValue: unknown = value.input;
  if (
    !Array.isArray(inputValue) ||
    inputValue.some(
      (item: unknown): boolean => item !== 'text' && item !== 'image',
    )
  ) {
    throw missingFieldError(context, 'input');
  }

  const maxTokensValue: unknown = value.maxTokens;
  if (
    typeof maxTokensValue !== 'number' ||
    !Number.isFinite(maxTokensValue) ||
    maxTokensValue <= 0
  ) {
    throw missingFieldError(context, 'maxTokens');
  }

  const temperatureValue: unknown = value.temperature;
  let temperature: number | undefined;
  if (temperatureValue !== undefined) {
    if (
      typeof temperatureValue !== 'number' ||
      !Number.isFinite(temperatureValue)
    ) {
      throw new Error(`${context} 字段 temperature 必须是数字`);
    }
    temperature = temperatureValue;
  }

  const jsonModeValue: unknown = value.jsonMode;
  if (typeof jsonModeValue !== 'boolean') {
    throw missingFieldError(context, 'jsonMode');
  }

  const input: Array<'text' | 'image'> = inputValue.filter(
    (item: unknown): item is 'text' | 'image' =>
      item === 'text' || item === 'image',
  );
  return {
    id,
    input,
    maxTokens: maxTokensValue,
    ...(temperature === undefined ? {} : { temperature }),
    jsonMode: jsonModeValue,
  };
};

const validateApiKeyReference = (apiKey: string, providerId: string): string => {
  if (apiKey === '') {
    return apiKey;
  }

  const match: RegExpMatchArray | null = apiKey.match(
    API_KEY_REFERENCE_PATTERN,
  );
  if (match === null) {
    throw new Error(
      `provider ${providerId} 的 apiKey 必须是 $VAR 或 \${VAR} 引用或空字符串`,
    );
  }

  const variableName: string | undefined = match[1] ?? match[2];
  if (variableName === undefined) {
    throw new Error(`provider ${providerId} 的 apiKey 环境变量名无效`);
  }

  return apiKey;
};

const readProvider = (value: unknown, index: number): ProviderConfig => {
  if (!isConfigObject(value)) {
    throw new Error(`provider[${index}] 必须是对象`);
  }

  const idValue: unknown = value.id;
  const context: string =
    typeof idValue === 'string' && idValue.trim() !== ''
      ? `provider ${idValue}`
      : `provider[${index}]`;
  const id: string = readRequiredString(value, 'id', context);
  const baseUrl: string = readRequiredString(value, 'baseUrl', context);
  const apiValue: unknown = value.api;
  if (apiValue !== 'openai-completions') {
    throw missingFieldError(context, 'api');
  }

  const apiKeyValue: unknown = value.apiKey;
  if (typeof apiKeyValue !== 'string') {
    throw missingFieldError(context, 'apiKey');
  }

  const modelsValue: unknown = value.models;
  if (!Array.isArray(modelsValue) || modelsValue.length === 0) {
    throw missingFieldError(context, 'models');
  }

  const models: ModelConfig[] = modelsValue.map(
    (model: unknown): ModelConfig => readModel(model, id),
  );
  return {
    id,
    baseUrl,
    api: 'openai-completions',
    apiKey: validateApiKeyReference(apiKeyValue, id),
    models,
  };
};

export const loadAiProviders = (): ProviderConfig[] => {
  const rawConfig: string | undefined = process.env.AI_PROVIDERS_CONFIG;
  if (rawConfig === undefined || rawConfig.trim() === '') {
    return [];
  }

  let parsedConfig: unknown;
  try {
    parsedConfig = JSON.parse(rawConfig);
  } catch (error: unknown) {
    const message: string =
      error instanceof Error ? error.message : '未知 JSON 解析错误';
    throw new Error(`AI_PROVIDERS_CONFIG JSON 解析失败: ${message}`);
  }

  if (!isConfigObject(parsedConfig)) {
    throw new Error('AI_PROVIDERS_CONFIG 必须是包含 providers 的对象');
  }

  const providersValue: unknown = parsedConfig.providers;
  if (!Array.isArray(providersValue)) {
    throw missingFieldError('AI_PROVIDERS_CONFIG', 'providers');
  }

  return providersValue.map(
    (provider: unknown, index: number): ProviderConfig =>
      readProvider(provider, index),
  );
};
