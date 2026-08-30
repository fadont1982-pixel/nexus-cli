import chalk from 'chalk';
import { createTwoFilesPatch } from 'diff';
import { marked } from 'marked';
// @ts-ignore
import { markedTerminal } from 'marked-terminal';
import { select } from '@clack/prompts';
import fs from 'fs/promises';
import path from 'path';

marked.use(
  markedTerminal({
    showSectionPrefix: false,
    firstHeading: chalk.bold.cyan,
    heading: chalk.bold.magenta,
    code: chalk.yellow,
    blockquote: chalk.italic.gray
  }) as any
);

function visibleLength(str: string): number {
  return str.replace(/\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g, '').length;
}

function padEndVisible(str: string, targetWidth: number): string {
  const visLen = visibleLength(str);
  const pad = Math.max(0, targetWidth - visLen);
  return str + ' '.repeat(pad);
}

export class UIRenderer {
  public enableFullScreen() {
    process.stdout.write('\x1b[?1049h\x1b[H');
  }

  public disableFullScreen() {
    process.stdout.write('\x1b[?1049l');
  }

  public renderHeader(model: string, baseUrl: string, usedTokens: number, maxTokens: number = 16384) {
      console.clear(); // Очищаем экран ТОЛЬКО при старте или по команде /clear

    const colWidth = 44;
    const percentage = Math.min(100, Math.round((usedTokens / maxTokens) * 100));
    const barLength = 10;
    const filled = Math.round((percentage / 100) * barLength);
    const progressBar = '█'.repeat(filled) + '░'.repeat(barLength - filled);

    const leftCol = [
      '',
      chalk.bold.white('Welcome back Developer!'),
      '',
      chalk.cyan('        ▀▄▀▄▀        '),
      chalk.cyan('       █ █ █ █       '),
      chalk.cyan('       ███████       '),
      chalk.cyan('        █   █        '),
      '',
      `${chalk.bold.yellow(model)} · ${chalk.gray('OpenAI Spec')}`,
      chalk.dim(process.cwd().length > 35 ? '...' + process.cwd().slice(-32) : process.cwd())
    ];

    const rightCol = [
      chalk.bold.hex('#FF8C00')('Tips for getting started'),
      chalk.gray('Ask NEXUS to write code, refactor files,'),
      chalk.gray('or execute shell commands safely.'),
      '─'.repeat(colWidth),
      chalk.bold.hex('#FF8C00')('Recent activity'),
      `${chalk.green('●')} Model ready · ${usedTokens.toLocaleString()} / ${maxTokens.toLocaleString()} tokens`,
      chalk.gray(`Context limit: [${progressBar}] ${percentage}%`),
      '─'.repeat(colWidth),
      chalk.gray(`Endpoint: ${baseUrl.slice(0, 30)}...`)
    ];

    const maxRows = Math.max(leftCol.length, rightCol.length);

    console.log(chalk.hex('#FF8C00')(`╭─ Claude Code Style NEXUS v6.0 ${'─'.repeat(colWidth - 28)}┬${'─'.repeat(colWidth + 2)}╮`));

    for (let i = 0; i < maxRows; i++) {
      const leftStr = padEndVisible(leftCol[i] || '', colWidth);
      const rightStr = padEndVisible(rightCol[i] || '', colWidth);
      console.log(`${chalk.hex('#FF8C00')('│')}  ${leftStr} ${chalk.hex('#FF8C00')('│')}  ${rightStr} ${chalk.hex('#FF8C00')('│')}`);
    }

    console.log(chalk.hex('#FF8C00')(`╰${'─'.repeat(colWidth + 2)}┴${'─'.repeat(colWidth + 2)}╯\n`));
    console.log(`  ${chalk.gray('Type')} ${chalk.bold.cyan('/')} ${chalk.gray('for interactive commands | Tab to autocomplete')}\n`);
    console.log(chalk.gray('─'.repeat(colWidth * 2 + 5)) + '\n');
  }

  public renderStatusBar(model: string, usedTokens: number, maxTokens: number = 16384) {
    const percentage = Math.min(100, Math.round((usedTokens / maxTokens) * 100));
    const barLength = 10;
    const filled = Math.round((percentage / 100) * barLength);
    const progressBar = '█'.repeat(filled) + '░'.repeat(barLength - filled);
    const statusLine = `${chalk.bold.yellow(model)} · ${chalk.green('● Active')} · ${usedTokens.toLocaleString()} / ${maxTokens.toLocaleString()} tokens [${progressBar}] ${percentage}%`;
    console.log(chalk.gray(`─`.repeat(70)));
    console.log(`  ${statusLine}`);
    console.log(chalk.gray(`─`.repeat(70)));
  }

  public renderToolResult(toolName: string, toolArgs: any, resultText: string) {
    switch (toolName) {
      case 'write_file':
        console.log(chalk.green(`  📝 [write_file] Создан/обновлен файл: ${chalk.bold(toolArgs.path || '')}`));
        break;
      case 'edit_file':
        console.log(chalk.green(`  ✏️ [edit_file] Участок кода изменен в файле: ${chalk.bold(toolArgs.path || '')}`));
        break;
      case 'read_file':
        const len = (resultText || '').length;
        console.log(chalk.cyan(`  📖 [read_file] Прочитан файл ${chalk.bold(toolArgs.path || '')} (${len.toLocaleString()} симв.)`));
        break;
      case 'list_files':
        console.log(chalk.cyan(`  📂 [list_files] Структура проекта изучена`));
        break;
      case 'list_directory':
        console.log(chalk.cyan(`  📁 [list_directory] Изучена директория: ${chalk.bold(toolArgs.path || '.')}`));
        break;
      case 'grep_search':
        console.log(chalk.cyan(`  🔍 [grep_search] Выполнен поиск "${toolArgs.query || ''}"`));
        break;
      case 'find_files':
        console.log(chalk.cyan(`  🔎 [find_files] Поиск файлов по маске "${toolArgs.pattern || ''}"`));
        break;
      case 'run_command':
        console.log(chalk.magenta(`  ⚡ [run_command] Выполнена команда: ${chalk.bold(toolArgs.command || '')}`));
        break;
      default:
        console.log(chalk.gray(`  ✔ Инструмент [${toolName}] успешно отработал.`));
    }
  }

  public renderHelp() {
    console.log(`\n  ${chalk.bgCyan.black.bold(' 📖 СПРАВКА ПО КОМАНДАМ И ИНСТРУМЕНТАМ ')}\n`);

    const commands = [
      { cmd: '/plan <задача>', desc: 'Составить пошаговый план и интерактивный чек-лист' },
      { cmd: '/btw <текст>', desc: 'Занести заметку/контекст без запуска генерации' },
      { cmd: '/compact', desc: 'Принудительно сжать историю диалога' },
      { cmd: '/resume', desc: 'Восстановить последнюю сохраненную сессию' },
      { cmd: '/skills', desc: 'Просмотреть список доступных скиллов' },
      { cmd: '/plugins', desc: 'Просмотреть список доступных плагинов' },
      { cmd: '/clear', desc: 'Очистить историю сообщений и экран' },
      { cmd: '/help', desc: 'Показать справочное меню' },
      { cmd: '/exit', desc: 'Завершить работу CLI' }
    ];

    console.log(chalk.cyan(`╭─ СЛЕШ-КОМАНДЫ ${'─'.repeat(50)}╮`));
    commands.forEach(({ cmd, desc }) => {
      console.log(`  ${chalk.bold.magenta(cmd.padEnd(18))} ${chalk.gray(desc)}`);
    });
    console.log(chalk.cyan(`╰${'─'.repeat(68)}╯\n`));

    const tools = [
      { name: 'read_file', desc: 'Чтение файлов в рабочей директории' },
      { name: 'write_file', desc: 'Запись/создание файлов с интерактивным Diff' },
      { name: 'edit_file', desc: 'Точечная замена участков кода в файле' },
      { name: 'grep_search', desc: 'Поиск текста/регулярок внутри файлов' },
      { name: 'find_files', desc: 'Поиск файлов по маске/имени' },
      { name: 'list_files', desc: 'Просмотр файлов проекта с исключением .gitignore / .nexusignore' },
      { name: 'run_command', desc: 'Безопасное выполнение системных команд' }
    ];

    console.log(chalk.cyan(`╭─ ДОСТУПНЫЕ ИНСТРУМЕНТЫ (TOOLS) ${'─'.repeat(35)}╮`));
    tools.forEach(({ name, desc }) => {
      console.log(`  ${chalk.bold.green(name.padEnd(18))} ${chalk.gray(desc)}`);
    });
    console.log(chalk.cyan(`╰${'─'.repeat(68)}╯\n`));
  }

  public renderPlanBox(title: string, checklist: { text: string; done: boolean }[]) {
    console.log(`\n  ${chalk.bgCyan.black.bold(' 📋 ПЛАН РЕАЛИЗАЦИИ И ЧЕК-ЛИСТ ')} ${chalk.bold.white(title)}`);
    console.log(chalk.cyan(`╭${'─'.repeat(68)}╮`));
    checklist.forEach((item, idx) => {
      const statusIcon = item.done ? chalk.green('✔ [x]') : chalk.yellow('  [ ]');
      const text = item.done ? chalk.strikethrough.gray(item.text) : chalk.white(item.text);
      console.log(`  ${statusIcon} ${chalk.bold(`${idx + 1}.`)} ${text}`);
    });
    console.log(chalk.cyan(`╰${'─'.repeat(68)}╯\n`));
  }

  public async askPlanApproval(): Promise<'approve' | 'modify' | 'cancel'> {
    console.log(`\n  ${chalk.bgCyan.black.bold(' PLAN APPROVAL REQUIRED ')} ${chalk.gray('Требуется подтверждение плана')}\n`);

    const result = await select({
      message: 'Утвердить предложенный план выполнения?',
      options: [
        { value: 'approve', label: '✔ Подтвердить и начать выполнение (Approve & Run)' },
        { value: 'modify', label: '💬 Внести изменения в план (Modify Plan)' },
        { value: 'cancel', label: '✖ Отменить (Cancel)' }
      ]
    });

    if (typeof result === 'symbol') return 'cancel';
    return result as 'approve' | 'modify' | 'cancel';
  }

  public async renderDiff(filePath: string, newContent: string): Promise<string> {
    let oldContent = '';
    try {
      oldContent = await fs.readFile(path.resolve(filePath), 'utf-8');
    } catch {
      oldContent = '';
    }

    const patch = createTwoFilesPatch(
      filePath,
      filePath,
      oldContent,
      newContent,
      'Original',
      'Modified'
    );

    console.log(`\n  ${chalk.bgGreen.black.bold(' 📝 PROPOSED CHANGES ')} ${chalk.bold.white(filePath)}`);
    patch.split('\n').slice(4).forEach((line) => {
      if (line.startsWith('+')) console.log(chalk.green(`    ${line}`));
      else if (line.startsWith('-')) console.log(chalk.red(`    ${line}`));
      else console.log(chalk.gray(`    ${line}`));
    });
    console.log('');
    return patch;
  }

  public async askConfirmation(
    actionType: 'write_file' | 'run_command',
    detail: string,
    allowAllState: boolean
  ): Promise<'yes' | 'no' | 'allow_all'> {
    if (allowAllState) return 'yes';

    console.log(`\n  ${chalk.bgYellow.black.bold(' SECURITY CHECK ')} ${chalk.bold.white(actionType)}`);
    console.log(`  ${chalk.gray('Details:')} ${chalk.bold.cyan(detail)}\n`);

    const result = await select({
      message: 'Разрешить выполнение этой операции?',
      options: [
        { value: 'yes', label: '✔ Разрешить (Yes)' },
        { value: 'no', label: '✖ Пропустить (No)' },
        { value: 'allow_all', label: '🚀 Разрешить всё в этой сессии (Allow All)' }
      ]
    });

    if (typeof result === 'symbol') return 'no';
    return result as 'yes' | 'no' | 'allow_all';
  }
}