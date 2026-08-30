# NEXUS CLI

> Modular & Safe Autonomous AI Engineering Agent — работает с любой OpenAI-совместимой моделью (Ollama, vLLM, LM Studio, OpenAI, etc.)

## ✨ Возможности

- 🛠 **8+ встроенных инструментов** — чтение, запись, редактирование файлов, grep, find, выполнение команд
- 🔒 **Безопасность** — sandbox для файловых операций, подтверждение опасных действий, чёрный список команд
- 🧩 **Плагины** — расширяйте агента своими инструментами через `.nexus/plugins/`
- 📚 **Скиллы** — загружайте инструкции и контекст через `.nexus/skills/`
- 🔌 **MCP** — подключайте внешние MCP-серверы через `nexus.config.json`
- 📋 **Plan Mode** — пошаговое планирование с интерактивным чек-листом
- 🧠 **Умное сжатие** — автоматическая компактификация контекста для экономии VRAM
- 💬 **Автокомплит** — Tab-completion для slash-команд
- 🎨 **Красивый UI** — цветной терминальный интерфейс с diff-просмотром

## 📦 Установка

```bash
git clone https://github.com/<your-username>/nexus-cli.git
cd nexus-cli
npm install
```

## ⚙️ Настройка

Создайте `.env` файл (или скопируйте из `.env.example`):

```env
NEXUS_BASE_URL=http://localhost:11434/v1
NEXUS_API_KEY=ollama
NEXUS_MODEL=qwen-uncensored
NEXUS_MAX_TOKENS=16384
```

## 🚀 Запуск

```bash
# Development (TypeScript напрямую)
npm run dev

# Production
npm run build
npm start

# С кастомным endpoint
npx nexus -u https://your-server.com/v1

# С доступом к внешним папкам
npx nexus -r /path/to/project -a /other/path,/another/path
```

## 📝 Slash-команды

| Команда | Описание |
|---------|----------|
| `/plan <задача>` | Составить пошаговый план с интерактивным чек-листом |
| `/btw <заметка>` | Приоритетная заметка — прервать и ответить немедленно |
| `/add-path <путь>` | Разрешить доступ к внешней директории |
| `/skills` | Показать подключенные скиллы |
| `/plugins` | Показать все инструменты и плагины |
| `/skill <имя>` | Активировать конкретный скилл |
| `/compact` | Принудительно сжать историю диалога |
| `/resume` | Восстановить последнюю сессию |
| `/level <0\|1\|2>` | Уровень глубины рассуждений |
| `/clear` | Очистить историю и экран |
| `/help` | Справка |
| `/exit` | Выход |

## 🔧 Встроенные инструменты

| Инструмент | Описание |
|-----------|----------|
| `read_file` | Чтение файлов |
| `write_file` | Запись/создание файлов с интерактивным Diff |
| `edit_file` | Точечная замена участков кода |
| `list_files` | Список файлов проекта (с учётом .gitignore) |
| `list_directory` | Рекурсивный обзор директории |
| `find_files` | Поиск файлов по паттерну |
| `grep_search` | Поиск текста внутри файлов |
| `run_command` | Выполнение shell-команд (с подтверждением) |

## 🧩 Плагины

Положите `.js` или `.ts` файлы в `.nexus/plugins/`:

```typescript
// .nexus/plugins/my-tool.ts
export default [
  {
    name: 'my_custom_tool',
    description: 'Does something cool',
    schema: z.object({ input: z.string() }),
    async execute({ input }) {
      return `Result: ${input}`;
    }
  }
];
```

## 📚 Скиллы

Создайте `.md` файлы в `.nexus/skills/`:

```markdown
---
name: my-skill
description: Guidelines for my project
---
Always use TypeScript strict mode.
Follow the project naming conventions.
```

## 🔌 MCP серверы

Настройте `nexus.config.json`:

```json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "/home/user/projects"]
    }
  }
}
```

## 🏗 Архитектура

```
src/
├── cli.ts              # Точка входа (Commander)
├── agent/
│   ├── index.ts        # Оркестратор агента
│   ├── systemPrompt.ts # Построение системного промпта
│   ├── slashCommands.ts# Обработка / команд
│   └── toolCallParser.ts # Парсинг tool calls
├── config/             # Конфигурация и .env
├── llm/                # OpenAI-совместимый клиент (streaming)
├── mcp/                # MCP серверов менеджер
├── plugins/            # Загрузчик плагинов
├── skills/             # Менеджер скиллов
├── tools/              # Встроенные инструменты
│   ├── ignoreFilter.ts # Общий ignore-фильтр
│   ├── readFile.ts
│   ├── writeFile.ts
│   ├── editFile.ts
│   ├── runCommand.ts
│   ├── findFiles.ts
│   ├── grepSearch.ts
│   ├── listFiles.ts
│   ├── listDirectory.ts
│   └── security.ts
└── ui/
    ├── renderer.ts     # Терминальный UI
    └── prompt.ts       # Автокомплит ввода
```

## 📄 Лицензия

MIT — см. [LICENSE](./LICENSE)
