import fs from 'fs/promises';
import path from 'path';
import { z } from 'zod';
import { ToolDefinition } from './types.js';
import { assertSafePath } from './security.js';
import { createIgnoreFilter } from './ignoreFilter.js';

const schema = z.object({
  dir: z.string().optional().describe('Relative directory path to list (default ".")')
});

export const listFilesTool: ToolDefinition<typeof schema> = {
  name: 'list_files',
  description: 'Lists project files respecting .gitignore and .nexusignore rules.',
  schema,
  async execute({ dir = '.' }) {
    const safeDir = assertSafePath(dir);
    const ig = createIgnoreFilter(process.cwd());

    async function walk(currentDir: string): Promise<string[]> {
      const entries = await fs.readdir(currentDir, { withFileTypes: true });
      const files: string[] = [];

      for (const entry of entries) {
        const fullPath = path.join(currentDir, entry.name);
        const relPath = path.relative(safeDir, fullPath);

        if (ig.ignores(relPath)) continue;

        if (entry.isDirectory()) {
          files.push(...(await walk(fullPath)));
        } else {
          files.push(relPath);
        }
      }
      return files;
    }

    const allFiles = await walk(safeDir);
    return allFiles.slice(0, 200).join('\n');
  }
};