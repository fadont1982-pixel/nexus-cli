import dotenv from 'dotenv';

dotenv.config();

export interface Config {
  baseUrl: string;
  apiKey: string;
  model: string;
  maxTokens: number;
  cwd: string;
}

export function loadConfig(customUrl?: string): Config {
  let baseUrl = customUrl || process.env.NEXUS_BASE_URL || 'http://localhost:11434/v1';
  const apiKey = process.env.NEXUS_API_KEY || 'ollama';
  const model = process.env.NEXUS_MODEL || 'qwen-uncensored';
  const maxTokens = parseInt(process.env.NEXUS_MAX_TOKENS || '16384', 10);

  baseUrl = baseUrl.trim().replace(/\/$/, '');
  if (!baseUrl.endsWith('/v1')) {
    baseUrl += '/v1';
  }

  return {
    baseUrl,
    apiKey,
    model,
    maxTokens: isNaN(maxTokens) ? 16384 : maxTokens,
    cwd: process.cwd()
  };
}