import readline from 'readline';
import chalk from 'chalk';

export interface CommandInfo {
  name: string;
  description: string;
}

export const COMMANDS_LIST: CommandInfo[] = [
  { name: '/add-path', description: 'Разрешить доступ к внешней папке (/add-path <путь>)' },
  { name: '/plan', description: 'Составить пошаговый план и интерактивный чек-лист' },
  { name: '/btw', description: 'Занести контекст/заметку без запуска генерации' },
  { name: '/skills', description: 'Посмотреть список всех подключенных скиллов' },
  { name: '/plugins', description: 'Посмотреть список всех подключенных плагинов/инструментов' },
  { name: '/skill', description: 'Активировать конкретный скилл (/skill <имя>)' },
  { name: '/compact', description: 'Сжать историю диалога для экономии токенов VRAM' },
  { name: '/resume', description: 'Восстановить последнюю сохраненную сессию' },
  { name: '/level', description: 'Уровень глубины мыслей (0-быстро, 1-стандарт, 2-макс)' },
  { name: '/clear', description: 'Очистить историю сообщений и экран' },
  { name: '/help', description: 'Показать руководство по CLI и доступным инструментам' },
  { name: '/exit', description: 'Выйти из агента NEXUS' }
];

export async function promptWithAutocomplete(placeholder: string = 'Try "fix typecheck errors or refactor"'): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true
    });

    readline.emitKeypressEvents(process.stdin);
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true);
    }

    let currentInput = '';
    let renderedRowsCount = 0;

    const cleanup = () => {
      process.stdin.removeListener('keypress', onKeypress);
      if (process.stdin.isTTY) {
        process.stdin.setRawMode(false);
      }
      rl.close();
    };

    const clearPreviousMenu = () => {
      if (renderedRowsCount > 0) {
        for (let i = 0; i < renderedRowsCount; i++) {
          process.stdout.write('\x1b[1B\x1b[2K');
        }
        process.stdout.write(`\x1b[${renderedRowsCount}A`);
        renderedRowsCount = 0;
      }
    };

    const redrawPromptAndMenu = () => {
      readline.clearLine(process.stdout, 0);
      readline.cursorTo(process.stdout, 0);

      const promptText = `${chalk.bold.green('> ')}`;
      if (currentInput.length === 0) {
        process.stdout.write(`${promptText}${chalk.gray(placeholder)}`);
        readline.cursorTo(process.stdout, 2);
      } else {
        const termWidth = process.stdout.columns || 80;
        const maxDisplay = termWidth - 12;
        if (currentInput.length > maxDisplay) {
          const displayStr = currentInput.slice(0, maxDisplay - 20) + `... ${chalk.dim(`[${currentInput.length} chars]`)}`;
          process.stdout.write(`${promptText}${displayStr}`);
        } else {
          process.stdout.write(`${promptText}${currentInput}`);
        }
      }

      clearPreviousMenu();

      if (currentInput.startsWith('/')) {
        const matches = COMMANDS_LIST.filter(c => c.name.startsWith(currentInput.toLowerCase()));

        if (matches.length > 0) {
          console.log('');
          matches.forEach((cmd, idx) => {
            const cmdName = idx === 0 ? chalk.bold.cyan(cmd.name.padEnd(12)) : chalk.magenta(cmd.name.padEnd(12));
            console.log(`  ${cmdName} ${chalk.gray(cmd.description)}`);
          });

          renderedRowsCount = matches.length + 1;
          process.stdout.write(`\x1b[${renderedRowsCount}A`);
          readline.cursorTo(process.stdout, 2 + currentInput.length);
        }
      }
    };

    const onKeypress = (str: string, key: readline.Key) => {
      if (key && key.ctrl && key.name === 'c') {
        clearPreviousMenu();
        cleanup();
        process.exit(0);
      }

      if (key && (key.name === 'return' || key.name === 'enter')) {
        clearPreviousMenu();
        process.stdout.write('\n');
        cleanup();
        resolve(currentInput);
        return;
      }

      if (key && key.name === 'backspace') {
        if (currentInput.length > 0) {
          currentInput = currentInput.slice(0, -1);
        }
      } else if (key && key.name === 'tab') {
        if (currentInput.startsWith('/')) {
          const matches = COMMANDS_LIST.filter(c => c.name.startsWith(currentInput.toLowerCase()));
          if (matches.length > 0) {
            currentInput = matches[0].name;
          }
        }
      } else if (str) {
        const cleanStr = str.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '').replace(/[\r\n]+/g, ' ');
        if (cleanStr && !cleanStr.startsWith('\x1b')) {
          currentInput += cleanStr;
        }
      }

      redrawPromptAndMenu();
    };

    process.stdin.on('keypress', onKeypress);
    redrawPromptAndMenu();
  });
}