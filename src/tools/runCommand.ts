import { exec } from 'child_process';
import { promisify } from 'util';
import { z } from 'zod';
import { ToolDefinition } from './types.js';

const execAsync = promisify(exec);

/**
 * Patterns that indicate potentially destructive or dangerous commands.
 * The agent will refuse to execute commands matching these patterns.
 */
const DANGEROUS_PATTERNS = [
  /\brm\s+(-[a-zA-Z]*f|-[a-zA-Z]*r|--force|--recursive)\b/i,
  /\bmkfs\b/i,
  /\bdd\s+if=/i,
  /\b(shutdown|reboot|halt|poweroff)\b/i,
  /\bformat\s+[a-zA-Z]:/i,
  />\s*\/dev\/sd[a-z]/i,
  /\bcurl\b.*\|\s*(ba)?sh/i,
  /\bwget\b.*\|\s*(ba)?sh/i,
  /\b:(){ :\|:& };:/,
  /\breg\s+delete\b/i,
];

const schema = z.object({
  command: z.string().describe('Terminal shell command to run')
});

export const runCommandTool: ToolDefinition<typeof schema> = {
  name: 'run_command',
  description: 'Executes a system shell command safely within the working directory.',
  schema,
  async execute({ command }) {
    // Block dangerous commands
    for (const pattern of DANGEROUS_PATTERNS) {
      if (pattern.test(command)) {
        throw new Error(
          `[Security Policy] Blocked dangerous command: "${command}". ` +
          `This pattern is on the blacklist. If you need to run this, ask the user to execute it manually.`
        );
      }
    }

    const { stdout, stderr } = await execAsync(command, {
      cwd: process.cwd(),
      timeout: 60_000,
      maxBuffer: 10 * 1024 * 1024, // 10 MB
    });
    return (stdout + (stderr ? `\nSTDERR:\n${stderr}` : '')).trim();
  }
};
