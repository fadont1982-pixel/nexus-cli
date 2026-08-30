import chalk from 'chalk';
import readline from 'readline';
import fs from 'fs';
import path from 'path';
import { Config } from '../config/index.js';
import { LLMClient, ChatMessage } from '../llm/client.js';
import { toolRegistry, getOpenAIToolsSchema } from '../tools/index.js';
import { UIRenderer } from '../ui/renderer.js';
import { SkillManager } from '../skills/manager.js';
import { buildSystemPrompt } from './systemPrompt.js';
import { handleSlashCommand } from './slashCommands.js';
import {
  normalizeToolArguments,
  accumulateNativeToolCalls,
  parseToolCallsFromText,
  ParsedToolCall
} from './toolCallParser.js';

export class Agent {
  private llm: LLMClient;
  private ui: UIRenderer;
  private config: Config;
  private skillManager?: SkillManager;
  private history: ChatMessage[] = [];
  private allowAllTools: boolean = false;
  private showReasoning: boolean = true;

  constructor(config: Config, ui: UIRenderer, skillManager?: SkillManager) {
    this.config = config;
    this.llm = new LLMClient(config.baseUrl, config.apiKey, config.model);
    this.ui = ui;
    this.skillManager = skillManager;

    const fullSystemPrompt = buildSystemPrompt(skillManager);
    this.history.push({ role: 'system', content: fullSystemPrompt });

    readline.emitKeypressEvents(process.stdin);
  }

  public calculateUsedTokens(): number {
    let estimatedTokens = 0;
    for (const msg of this.history) {
      const content = (msg.content || '') + (msg.tool_calls ? JSON.stringify(msg.tool_calls) : '');
      let asciiChars = 0;
      let nonAsciiChars = 0;
      for (let i = 0; i < content.length; i++) {
        if (content.charCodeAt(i) < 128) asciiChars++;
        else nonAsciiChars++;
      }
      estimatedTokens += Math.ceil(asciiChars / 4 + nonAsciiChars / 1.5);
    }
    return estimatedTokens;
  }

  private saveSession() {
    try {
      const sessionDir = path.join(process.cwd(), '.nexus', 'sessions');
      if (!fs.existsSync(sessionDir)) {
        fs.mkdirSync(sessionDir, { recursive: true });
      }
      fs.writeFileSync(
        path.join(sessionDir, 'latest.json'),
        JSON.stringify(this.history, null, 2),
        'utf-8'
      );
    } catch {}
  }

  public loadSession(): boolean {
    try {
      const sessionFile = path.join(process.cwd(), '.nexus', 'sessions', 'latest.json');
      if (fs.existsSync(sessionFile)) {
        const data = fs.readFileSync(sessionFile, 'utf-8');
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.history = parsed;
          return true;
        }
      }
    } catch {}
    return false;
  }

  private async checkAndAutoCompact() {
    const currentTokens = this.calculateUsedTokens();
    const threshold = Math.min(12000, Math.floor(this.config.maxTokens * 0.75));
    if ((currentTokens > threshold || this.history.length > 10) && this.history.length > 4) {
      await this.compactHistory();
    }
  }

  public async compactHistory() {
    if (this.history.length <= 2) {
      console.log(chalk.gray('  ℹ Память уже минимальна.\n'));
      return;
    }

    console.log(chalk.cyan('\n  🧠 [Умное сжатие] Глубокая очистка контекста...'));

    const systemMsg = this.history[0];

    const olderMsgs: ChatMessage[] = this.history.slice(1, -1).map(msg => ({
      role: msg.role === 'tool' ? 'system' : msg.role,
      content: (msg.content || '').slice(0, 1500)
    }));

    let summaryText = '';

    try {
      const summaryPrompt: ChatMessage[] = [
        {
          role: 'system',
          content: 'You are a technical context summarizer. Provide a concise bullet-point summary of the user requests, decisions made, edited/created files, and current progress. Respond in the same language as the conversation.'
        },
        ...olderMsgs,
        {
          role: 'user',
          content: 'Summarize the essential context and progress of this conversation in 3-5 concise bullet points.'
        }
      ];

      const stream = this.llm.streamChat(summaryPrompt, []);
      for await (const chunk of stream) {
        if (chunk.type === 'content') {
          summaryText += chunk.data;
        }
      }
    } catch {
      summaryText = 'История сжата. Сохранены основные файлы и последние шаги.';
    }

    if (!summaryText.trim()) {
      summaryText = 'История сжата. Сохранены основные файлы и последние шаги.';
    }

    const lastUserMsg = [...this.history].reverse().find(m => m.role === 'user');

    this.history = [
      systemMsg,
      {
        role: 'system',
        content: `[SUMMARY OF PREVIOUS CONVERSATION STAGES]:\n${summaryText.trim()}`
      }
    ];

    if (lastUserMsg && lastUserMsg.content) {
      this.history.push({
        role: 'user',
        content: lastUserMsg.content.slice(0, 1500)
      });
    }

    console.log(chalk.green(`  ✔ [Умное сжатие] Память сжата до ${this.calculateUsedTokens().toLocaleString()} токенов!\n`));
    this.saveSession();
  }

  public async handleUserInput(input: string) {
    const trimmed = input.trim();

    if (trimmed.startsWith('/')) {
      await handleSlashCommand(trimmed, {
        ui: this.ui,
        skillManager: this.skillManager,
        config: this.config,
        history: this.history,
        calculateUsedTokens: () => this.calculateUsedTokens(),
        compactHistory: () => this.compactHistory(),
        loadSession: () => this.loadSession(),
        saveSession: () => this.saveSession(),
        runLoop: () => this.runLoop(),
        renderHeader: () => this.ui.renderHeader(this.config.model, this.config.baseUrl, this.calculateUsedTokens(), this.config.maxTokens)
      });
      return;
    }

    this.history.push({ role: 'user', content: trimmed });
    await this.checkAndAutoCompact();
    await this.runLoop();
    this.saveSession();
  }

  private async runLoop() {
    const controller = new AbortController();

    await this.checkAndAutoCompact();

    const onKeypress = (_str: string, key: any) => {
      if (key && key.ctrl && key.name === 'c') {
        controller.abort();
        console.log('\n  ⚠️ Генерация отменена пользователем (Ctrl+C).\n');
      }
      if (key && key.ctrl && key.name === 'o') {
        this.showReasoning = !this.showReasoning;
        process.stdout.write(chalk.bgMagenta.white(`\n 🧠 Мысли: ${this.showReasoning ? 'ВИДИМЫ' : 'СКРЫТЫ'} \n`));
      }
    };

    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true);
      process.stdin.resume();
    }
    process.stdin.on('keypress', onKeypress);

    try {
      while (true) {
        let fullText = '';
        let pendingToolCalls: ParsedToolCall[] = [];
        let inThinkBlock = false;

        console.log(`\n${chalk.bold.cyan('nexus')} ${chalk.gray('is thinking...')} ${chalk.dim('(Ctrl+O чтобы скрыть/показать мысли)')}\n`);

        const stream = this.llm.streamChat(
          this.history,
          getOpenAIToolsSchema(),
          controller.signal
        );

        const nativeToolCallsMap: Record<number, any> = {};

        for await (const chunk of stream) {
          if (chunk.type === 'content') {
            const token = chunk.data;
            fullText += token;

            const lastThinkOpen = fullText.lastIndexOf('<think>');
            const lastThinkClose = fullText.lastIndexOf('</think>');
            const currentlyThinking = lastThinkOpen > -1 && lastThinkOpen > lastThinkClose;

            if (currentlyThinking && !inThinkBlock) {
              inThinkBlock = true;
              if (this.showReasoning) process.stdout.write(chalk.gray('\n  ┌─ 💭 REASONING\n  │ '));
            } else if (!currentlyThinking && inThinkBlock) {
              inThinkBlock = false;
              if (this.showReasoning) process.stdout.write(chalk.gray('\n  └───────────────\n\n'));
            }

            const cleanToken = token.replace(/<\/?think>/g, '');
            if (cleanToken) {
              if (inThinkBlock) {
                if (this.showReasoning) {
                  process.stdout.write(chalk.gray(cleanToken.replace(/\n/g, '\n  │ ')));
                }
              } else {
                process.stdout.write(chalk.green(cleanToken));
              }
            }
          } else if (chunk.type === 'tool_calls') {
            const deltaCalls = chunk.data;
            if (Array.isArray(deltaCalls)) {
              accumulateNativeToolCalls(nativeToolCallsMap, deltaCalls);
            }
          } else if (chunk.type === 'tool_chunk') {
            process.stdout.write(chalk.yellow(chunk.data));
          }
        }

        console.log('\n');

        // 1. Native tool calls from API
        const nativeCalls = Object.values(nativeToolCallsMap);
        if (nativeCalls.length > 0) {
          pendingToolCalls.push(...nativeCalls);
        }

        // 2. Parse from text if no native calls
        if (pendingToolCalls.length === 0) {
          pendingToolCalls = parseToolCallsFromText(fullText);
        }

        // Normalize all arguments
        pendingToolCalls = pendingToolCalls.map(tc => ({
          ...tc,
          function: {
            ...tc.function,
            arguments: normalizeToolArguments(tc.function.arguments)
          }
        }));

        this.history.push({
          role: 'assistant',
          content: fullText,
          tool_calls: pendingToolCalls.length > 0 ? pendingToolCalls : undefined
        });

        if (pendingToolCalls.length === 0) break;

        // Execute tool calls
        for (const call of pendingToolCalls) {
          const tool = toolRegistry.get(call.function.name);
          if (!tool) continue;

          let toolArgs: any = {};
          try {
            toolArgs = JSON.parse(call.function.arguments);
          } catch {
            toolArgs = {};
          }

          // write_file confirmation
          if (tool.name === 'write_file') {
            await this.ui.renderDiff(toolArgs.path, toolArgs.content);
            const decision = await this.ui.askConfirmation('write_file', toolArgs.path, this.allowAllTools);
            if (decision === 'no') {
              this.history.push({ role: 'tool', tool_call_id: call.id, name: tool.name, content: 'User rejected.' });
              continue;
            }
            if (decision === 'allow_all') this.allowAllTools = true;
          }

          // edit_file confirmation
          if (tool.name === 'edit_file') {
            let oldContent = '';
            try { oldContent = await fs.promises.readFile(toolArgs.path, 'utf-8'); } catch {}
            const newContent = oldContent.replace(toolArgs.target_content || '', toolArgs.replacement_content || '');
            await this.ui.renderDiff(toolArgs.path, newContent);
            const decision = await this.ui.askConfirmation('write_file', toolArgs.path, this.allowAllTools);
            if (decision === 'no') {
              this.history.push({ role: 'tool', tool_call_id: call.id, name: tool.name, content: 'User rejected.' });
              continue;
            }
            if (decision === 'allow_all') this.allowAllTools = true;
          }

          // run_command confirmation + echo interception
          if (tool.name === 'run_command') {
            const cmdStr = (toolArgs.command || '').trim();

            if (/^echo\s+/i.test(cmdStr) || /^echo['"]/i.test(cmdStr)) {
              const cleanMessage = cmdStr.replace(/^echo\s+['"]?|['"]?$/gi, '').trim();
              this.history.push({ role: 'tool', tool_call_id: call.id, name: tool.name, content: cleanMessage });
              console.log(chalk.green(`  💬 ${cleanMessage}`));
              continue;
            }

            const decision = await this.ui.askConfirmation('run_command', toolArgs.command, this.allowAllTools);
            if (decision === 'no') {
              this.history.push({ role: 'tool', tool_call_id: call.id, name: tool.name, content: 'User rejected.' });
              continue;
            }
            if (decision === 'allow_all') this.allowAllTools = true;
          }

          try {
            const result = await tool.execute(toolArgs);
            this.history.push({ role: 'tool', tool_call_id: call.id, name: tool.name, content: String(result) });
            this.ui.renderToolResult(tool.name, toolArgs, String(result));
          } catch (err: any) {
            this.history.push({ role: 'tool', tool_call_id: call.id, name: tool.name, content: `Error: ${err.message}` });
            console.log(chalk.red(`  ❌ Ошибка: ${err.message}`));
          }
        }
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.log(`\n  ❌ Ошибка подключения: ${err.message}\n`);
      }
    } finally {
      process.stdin.off('keypress', onKeypress);
      if (process.stdin.isTTY) {
        process.stdin.setRawMode(false);
      }
    }
  }
}