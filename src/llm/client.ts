import { OpenAIToolSchema } from '../tools/types.js';
import chalk from 'chalk';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content?: string;
  tool_calls?: any[];
  tool_call_id?: string;
  name?: string;
}

export class LLMClient {
  private baseUrl: string;
  private apiKey: string;
  private model: string;

  constructor(baseUrl: string, apiKey: string, model: string) {
    this.baseUrl = baseUrl;
    this.apiKey = apiKey;
    this.model = model;
  }

  public async *streamChat(
    messages: ChatMessage[],
    tools: OpenAIToolSchema[],
    signal?: AbortSignal
  ): AsyncGenerator<{ type: 'content' | 'tool_calls' | 'tool_chunk'; data: any }> {
    let response: Response | null = null;
    let retries = 3;
    let delayMs = 1000;

    try {
      while (retries > 0) {
        try {
          response = await fetch(`${this.baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${this.apiKey}`,
              'User-Agent': 'NexusCLI/6.0',
              'Accept': 'text/event-stream',
              'Cache-Control': 'no-cache',
              'Connection': 'keep-alive',
              'bypass-tunnel-reminder': 'true',
              'ngrok-skip-browser-warning': 'true'
            },
            body: JSON.stringify({
              model: this.model,
              messages,
              tools: tools && tools.length > 0 ? tools : undefined,
              stream: true,
              max_tokens: 4096,
              temperature: 0.7
            }),
            signal
          });
          if (response.ok) break;
          const errText = await response.text();
          throw new Error(`LLM Error ${response.status}: ${errText}`);
        } catch (err: any) {
          retries--;
          if (retries === 0 || signal?.aborted) throw err;
          console.log(chalk.yellow(`  ⚠️ Повторное подключение к локальной модели (${3 - retries}/3)...`));
          await new Promise((res) => setTimeout(res, delayMs));
          delayMs *= 2;
        }
      }

      if (!response || !response.ok || !response.body) {
        throw new Error(`LLM Error: Failed to connect to ${this.baseUrl}`);
      }

      const decoder = new TextDecoder();
      let buffer = '';

      for await (const chunk of response.body as any) {
        buffer += decoder.decode(chunk, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed === 'data: [DONE]') continue;
          if (trimmed.startsWith('data: ')) {
            try {
              const json = JSON.parse(trimmed.slice(6));
              const delta = json.choices[0]?.delta;

              if (delta?.content) {
                yield { type: 'content', data: delta.content };
              }
              if (delta?.tool_calls) {
                yield { type: 'tool_calls', data: delta.tool_calls };
              }
            } catch {
              // Игнорируем неполные куски JSON
            }
          }
        }
      }

      // Сброс остатка буфера в конце потока
      const finalTrimmed = buffer.trim();
      if (finalTrimmed && finalTrimmed !== 'data: [DONE]' && finalTrimmed.startsWith('data: ')) {
        try {
          const json = JSON.parse(finalTrimmed.slice(6));
          const delta = json.choices[0]?.delta;
          if (delta?.content) yield { type: 'content', data: delta.content };
          if (delta?.tool_calls) yield { type: 'tool_calls', data: delta.tool_calls };
        } catch {}
      }
    } catch (err: any) {
      const errorMsg = String(err?.message || err?.cause?.message || '');
      if (errorMsg.includes('terminated') || errorMsg.includes('fetch failed')) {
        // Если Ngrok все-таки разорвет связь, мы выведем это серым текстом, чтобы ты знал!
        console.log(chalk.gray(`\n  [Уведомление: Поток завершен сервером]`));
        return;
      }
      throw err;
    }
  }
}