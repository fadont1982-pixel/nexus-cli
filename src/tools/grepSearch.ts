import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { ToolDefinition } from './types.js';
import { createIgnoreFilter } from './ignoreFilter.js';

const schema = z.object({
  query: z.string().describe('Text or pattern to search for in files'),
  dir: z.string().optional().describe('Subdirectory to search in (defaults to project root)')
});

export const grepSearchTool: ToolDefinition<typeof schema> = {
  name: 'grep_search',
  description: 'Searches for text pattern inside files across the workspace (respects ignore files).',
  schema,
  async execute({ query, dir = '.' }) {
    const rootDir = process.cwd();
    const targetDir = path.resolve(rootDir, dir);
    const ig = createIgnoreFilter(rootDir);

    const matches: string[] = [];
    const maxMatches = 50;
    const lowerQuery = query.toLowerCase();

    function walk(currentDir: string) {
      if (matches.length >= maxMatches) return;

      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(currentDir, { withFileTypes: true });
      } catch {
        return;
      }

      for (const entry of entries) {
        if (matches.length >= maxMatches) break;

        const fullPath = path.join(currentDir, entry.name);
        const relativePath = path.relative(rootDir, fullPath);

        if (relativePath && ig.ignores(relativePath)) continue;

        if (entry.isDirectory()) {
          walk(fullPath);
        } else if (entry.isFile()) {
          try {
            const content = fs.readFileSync(fullPath, 'utf-8');
            const lines = content.split('\n');
            lines.forEach((line, idx) => {
              if (matches.length >= maxMatches) return;
              if (line.toLowerCase().includes(lowerQuery)) {
                matches.push(`${relativePath}:${idx + 1}: ${line.trim()}`);
              }
            });
          } catch {
            // Skip binary or inaccessible files
          }
        }
      }
    }

    walk(targetDir);

    if (matches.length === 0) {
      return `No matches found for "${query}".`;
    }

    return `Found ${matches.length} match(es):\n${matches.join('\n')}`;
  }
};
