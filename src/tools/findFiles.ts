import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { ToolDefinition } from './types.js';
import { createIgnoreFilter } from './ignoreFilter.js';

const schema = z.object({
  pattern: z.string().describe('File name pattern or substring to search for (e.g. "client" or ".ts")'),
  dir: z.string().optional().describe('Subdirectory to start searching from (defaults to root)')
});

export const findFilesTool: ToolDefinition<typeof schema> = {
  name: 'find_files',
  description: 'Searches for files matching a pattern or substring in their filename.',
  schema,
  async execute({ pattern, dir = '.' }) {
    const rootDir = process.cwd();
    const targetDir = path.resolve(rootDir, dir);
    const ig = createIgnoreFilter(rootDir);

    const matchedFiles: string[] = [];
    const lowerPattern = pattern.toLowerCase();

    function walk(currentDir: string) {
      if (matchedFiles.length >= 100) return;

      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(currentDir, { withFileTypes: true });
      } catch {
        return;
      }

      for (const entry of entries) {
        if (matchedFiles.length >= 100) break;

        const fullPath = path.join(currentDir, entry.name);
        const relativePath = path.relative(rootDir, fullPath);

        if (relativePath && ig.ignores(relativePath)) continue;

        if (entry.isDirectory()) {
          walk(fullPath);
        } else if (entry.isFile()) {
          if (entry.name.toLowerCase().includes(lowerPattern)) {
            matchedFiles.push(relativePath);
          }
        }
      }
    }

    walk(targetDir);

    if (matchedFiles.length === 0) {
      return `No files found matching "${pattern}".`;
    }

    return `Found ${matchedFiles.length} file(s):\n${matchedFiles.join('\n')}`;
  }
};
