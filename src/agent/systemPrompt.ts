import fs from 'fs';
import path from 'path';
import chalk from 'chalk';
import { getOpenAIToolsSchema } from '../tools/index.js';
import { SkillManager } from '../skills/manager.js';

const BASE_SYSTEM_PROMPT = `You are NEXUS — an Elite Modular Engineering Agent.
Always respond in the same language as the user (e.g. speak Russian if the user speaks Russian).

===============================================================================
1. RESPONSE & COMMUNICATION GUIDELINES (STRICT RULES)
===============================================================================
- Be concise, direct, and pragmatic. Avoid conversational fluff, long narrative prologues, or repeating history.
- ALWAYS explain in 1-2 clean sentences what you did or answer questions directly.
- NEVER use 'run_command' with 'echo', 'printf', or text formatting commands to talk to the user.
- NEVER run 'cd' commands in 'run_command'. All commands run from working directory.
- Use 'list_directory' to inspect external folders or subdirectories cleanly.
- When thinking, put your internal thought process inside <think>...</think> tags.

===============================================================================
2. TOOL & EXECUTION RULES
===============================================================================
- Always inspect existing code using 'list_directory', 'find_files', 'grep_search', or 'read_file' before modifying.
- Prefer 'edit_file' for targeted string replacements to save tokens.
- Produce fully functional production code without TODO shortcuts.`;

/**
 * Builds the full system prompt by combining:
 * 1. Base prompt
 * 2. Project rules from CLAUDE.md / NEXUS.md
 * 3. Skills instructions
 * 4. Available tools schema
 */
export function buildSystemPrompt(skillManager?: SkillManager): string {
  let fullSystemPrompt = BASE_SYSTEM_PROMPT;

  // Auto-load project rules from CLAUDE.md / NEXUS.md
  const projectRuleFiles = ['CLAUDE.md', 'NEXUS.md', '.nexus/NEXUS.md'];
  for (const ruleFile of projectRuleFiles) {
    const fullRulePath = path.join(process.cwd(), ruleFile);
    if (fs.existsSync(fullRulePath)) {
      try {
        const rulesContent = fs.readFileSync(fullRulePath, 'utf-8');
        fullSystemPrompt += `\n\n===============================================================================\nPROJECT DIRECTIVES (${ruleFile})\n===============================================================================\n${rulesContent.trim()}`;
        console.log(chalk.gray(`  📜 Правила проекта загружены из ${ruleFile}`));
        break;
      } catch {}
    }
  }

  // Auto-inject all connected skills into context
  if (skillManager) {
    const allSkillsText = skillManager.getAllSkillsInstructions();
    if (allSkillsText) {
      fullSystemPrompt += allSkillsText;
      console.log(chalk.gray(`  ⚡ Подключено ${skillManager.getSkillCount()} скиллов в системный промпт.`));
    }
  }

  // Append available tools
  const toolsSchema = getOpenAIToolsSchema();
  const compactTools = toolsSchema.map(t => ({
    name: t.function.name,
    description: t.function.description,
    parameters: t.function.parameters
  }));
  fullSystemPrompt += `\n\n===============================================================================\n5. AVAILABLE TOOLS\n===============================================================================\n`;
  fullSystemPrompt += `You have access to the following tools:\n${JSON.stringify(compactTools)}\n\n`;
  fullSystemPrompt += `To execute a tool, YOU MUST output EXACTLY this format in your text:\n<tool_call>\n{"name": "tool_name", "arguments": {"arg1": "value"}}\n</tool_call>\n`;

  return fullSystemPrompt;
}
