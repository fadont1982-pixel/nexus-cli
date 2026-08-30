import chalk from 'chalk';
import path from 'path';
import fs from 'fs';
import { UIRenderer } from '../ui/renderer.js';
import { SkillManager } from '../skills/manager.js';
import { toolRegistry } from '../tools/index.js';
import { addAllowedDirectory } from '../tools/security.js';

export interface SlashCommandContext {
  ui: UIRenderer;
  skillManager?: SkillManager;
  config: { model: string; baseUrl: string; maxTokens: number };
  history: import('../llm/client.js').ChatMessage[];
  calculateUsedTokens: () => number;
  compactHistory: () => Promise<void>;
  loadSession: () => boolean;
  saveSession: () => void;
  runLoop: () => Promise<void>;
  renderHeader: () => void;
}

/**
 * Handles slash commands (/help, /plan, /clear, etc.)
 * Returns true if the command triggered a runLoop (so the caller knows).
 */
export async function handleSlashCommand(cmd: string, ctx: SlashCommandContext): Promise<void> {
  const [command, ...args] = cmd.split(' ');

  switch (command.toLowerCase()) {
    case '/add-path': {
      const targetDir = args.join(' ');
      if (!targetDir.trim()) {
        console.log(chalk.yellow('  ⚠️ Использование: /add-path <путь к папке>\n  Пример: /add-path C:\\Users\\dexlander\\Desktop\\my-other-project\n'));
        break;
      }
      try {
        const resolved = path.resolve(targetDir);
        if (fs.existsSync(resolved)) {
          addAllowedDirectory(resolved);
          console.log(chalk.green(`  ✔ Доступ к папке успешно разрешен: ${chalk.bold(resolved)}\n`));
        } else {
          console.log(chalk.red(`  ❌ Ошибка: Папка "${resolved}" не существует.\n`));
        }
      } catch (e: any) {
        console.log(chalk.red(`  ❌ Ошибка добавления пути: ${e.message}\n`));
      }
      break;
    }

    case '/plan': {
      const planTask = args.join(' ');
      if (!planTask.trim()) {
        console.log(chalk.yellow('  ⚠️ Использование: /plan <описание задачи>\n  Пример: /plan Создать REST API авторизации\n'));
        break;
      }

      console.log(chalk.cyan(`\n  📋 [PLAN MODE] Анализ задачи: "${planTask}"...\n`));

      ctx.history.push({
        role: 'user',
        content: `[PLANNING MODE REQUEST]: ${planTask}\nAnalyze the project codebase first. Draft a step-by-step Implementation Plan with a Checklist. Format your checklist exactly as:\n## PLAN CHECKLIST\n- [ ] Step 1: Description\n- [ ] Step 2: Description\n- [ ] Step 3: Description`
      });

      await ctx.runLoop();

      const lastMsg = ctx.history[ctx.history.length - 1];
      const planText = lastMsg?.content || '';

      const checklistItems: { text: string; done: boolean }[] = [];
      const itemRegex = /- \[( |x)\] (.*)/gi;
      let match;
      while ((match = itemRegex.exec(planText)) !== null) {
        checklistItems.push({ text: match[2].trim(), done: match[1].toLowerCase() === 'x' });
      }

      if (checklistItems.length > 0) {
        ctx.ui.renderPlanBox(planTask, checklistItems);
        const decision = await ctx.ui.askPlanApproval();

        if (decision === 'approve') {
          console.log(chalk.bold.green('\n  🚀 План утвержден! Переход к выполнению...\n'));
          ctx.history.push({
            role: 'user',
            content: '[PLAN APPROVED BY USER]: Proceed with executing the checklist step-by-step now. Update progress after completing each step.'
          });
          await ctx.runLoop();
        } else if (decision === 'modify') {
          console.log(chalk.yellow('\n  💬 Напишите ваши пожелания к плану следующей фразой.\n'));
        } else {
          console.log(chalk.red('\n  ✖ Выполнение плана отменено пользователем.\n'));
        }
      }
      break;
    }

    case '/btw': {
      const btwText = args.join(' ');
      if (!btwText.trim()) {
        console.log(chalk.yellow('  ⚠️ Использование: /btw <заметка или вопрос>\n  Пример: /btw используй TypeScript вместо JS\n'));
        break;
      }
      console.log(chalk.bold.magenta(`\n  📌 [BTW INTERRUPT] Приоритетная заметка: "${btwText}"\n`));
      ctx.history.push({
        role: 'user',
        content: `[PRIORITY INTERRUPT / BTW NOTE]: ${btwText}\nStop what you were doing and answer or address this note/question directly and immediately.`
      });
      await ctx.runLoop();
      ctx.saveSession();
      break;
    }

    case '/help':
      ctx.ui.renderHelp();
      console.log(`  ${chalk.bold.magenta('/plan <задача>'.padEnd(18))} ${chalk.gray('Составить пошаговый план и интерактивный чек-лист')}`);
      console.log(`  ${chalk.bold.magenta('/compact'.padEnd(18))} ${chalk.gray('Принудительно сжать историю диалога для VRAM')}`);
      console.log(`  ${chalk.bold.magenta('/resume'.padEnd(18))} ${chalk.gray('Восстановить последнюю сохраненную сессию')}`);
      console.log(`  ${chalk.bold.magenta('/level <0|1|2>'.padEnd(18))} ${chalk.gray('Установить уровень глубины мыслей (0-быстро, 2-глубоко)')}`);
      console.log(`  ${chalk.gray('💡 Во время генерации можно нажать')} ${chalk.cyan('Ctrl + O')} ${chalk.gray('чтобы скрыть/показать мысли.')}\n`);
      break;

    case '/compact':
      await ctx.compactHistory();
      break;

    case '/resume':
      if (ctx.loadSession()) {
        console.log(`  ✔ Успешно восстановлена последняя сессия! (${ctx.history.length} сообщений)\n`);
      } else {
        console.log('  ❌ Сохраненная сессия не найдена.\n');
      }
      break;

    case '/level': {
      const level = args[0];
      if (level === '0') {
        ctx.history.push({ role: 'system', content: '[SYSTEM NOTIFICATION: User disabled reasoning. Do NOT use <think> tags. Answer instantly and directly without thinking steps.]' });
        console.log(`  ✔ Уровень мышления: ${chalk.bold.green('0 (Быстрые ответы, без мыслей)')}\n`);
      } else if (level === '1') {
        ctx.history.push({ role: 'system', content: '[SYSTEM NOTIFICATION: User set reasoning to normal. Use <think> tags when necessary for logic or planning.]' });
        console.log(`  ✔ Уровень мышления: ${chalk.bold.yellow('1 (Стандартный баланс)')}\n`);
      } else if (level === '2') {
        ctx.history.push({ role: 'system', content: '[SYSTEM NOTIFICATION: User set reasoning to MAX. You MUST use <think> tags to deeply analyze, verify edge cases, and plan step-by-step before EVERY response or tool call.]' });
        console.log(`  ✔ Уровень мышления: ${chalk.bold.red('2 (Глубокий пошаговый анализ)')}\n`);
      } else {
        console.log(`  ⚠️ Использование: /level <0|1|2>\n  0 - Без рассуждений\n  1 - Стандарт\n  2 - Максимальный анализ\n`);
      }
      break;
    }

    case '/clear': {
      const sysMsg = ctx.history[0];
      ctx.history.length = 0;
      ctx.history.push(sysMsg);
      ctx.renderHeader();
      console.log('  ✔ Память диалога очищена!\n');
      ctx.saveSession();
      break;
    }

    case '/skills':
      if (ctx.skillManager) {
        const summary = ctx.skillManager.getAvailableSkillsSummary();
        if (summary.trim()) {
          console.log(`\n  🧩 ${chalk.bold.cyan('ПОДКЛЮЧЕННЫЕ СКИЛЛЫ (SKILLS):')}\n${summary}`);
          console.log(`  ${chalk.gray('Активировать скилл:')} ${chalk.cyan('/skill <имя_скилла>')}\n`);
        } else {
          console.log(`\n  ℹ Скиллы не найдены. Положите .md файлы в ${chalk.yellow('.claude/skills/')} или ${chalk.yellow('.nexus/skills/')}\n`);
        }
      } else {
        console.log('\n  ℹ Менеджер скиллов не инициализирован.\n');
      }
      break;

    case '/plugins':
      console.log(`\n  🧩 ${chalk.bold.cyan('ВСЕ ДОСТУПНЫЕ ИНСТРУМЕНТЫ И ПЛАГИНЫ:')}`);
      Array.from(toolRegistry.values()).forEach(tool => {
        console.log(`  - ${chalk.bold.green(tool.name.padEnd(18))} ${chalk.gray(tool.description)}`);
      });
      console.log(`\n  💡 Чтобы добавить новый плагин, положите .js/.ts файл в ${chalk.yellow('.claude/plugins/')} или ${chalk.yellow('.nexus/plugins/')}\n`);
      break;

    case '/skill': {
      const skillName = args[0];
      if (skillName && ctx.skillManager) {
        const skill = ctx.skillManager.getSkill(skillName);
        if (skill) {
          ctx.history.push({
            role: 'user',
            content: `[SYSTEM: Activated Skill "${skill.name}"]\nInstructions:\n${skill.instructions}`
          });
          console.log(`  ✔ Скилл "${skill.name}" успешно подключен в контекст!\n`);
        } else {
          console.log(`  ❌ Скилл "${skillName}" не найден. Используйте /skills чтобы посмотреть список.\n`);
        }
      } else {
        console.log(ctx.skillManager?.getAvailableSkillsSummary() || '  Скиллы отсутствуют.\n');
      }
      break;
    }

    case '/exit':
      ctx.saveSession();
      ctx.ui.disableFullScreen();
      console.log('\n  Завершение работы NEXUS.');
      process.exit(0);

    default:
      console.log(`  ⚠️ Неизвестная команда: ${command}. Введите /help для справки.\n`);
  }
}
