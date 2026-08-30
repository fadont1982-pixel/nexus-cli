import fs from 'fs/promises';
import path from 'path';
import { z } from 'zod';
import { ToolDefinition } from './types.js';
import { assertSafePath } from './security.js';

const schema = z.object({
  path: z.string().optional().describe('Target directory path to inspect (absolute or relative, default ".")'),
  depth: z.number().optional().describe('Max recursion depth (default 2)')
});

export const listDirectoryTool: ToolDefinition<typeof schema> = {
  name: 'list_directory',
  description: 'Inspects any target directory and lists subdirectories [DIR] and files [FILE] with file sizes.',
  schema,
  async execute({ path: targetPath = '.', depth = 2 }) {
    const safeDir = assertSafePath(targetPath);
    const resolvedDir = path.resolve(safeDir);

    async function scan(currentDir: string, currentDepth: number): Promise<string[]> {
      if (currentDepth > depth) return [];
      const lines: string[] = [];

      try {
        const entries = await fs.readdir(currentDir, { withFileTypes: true });

        for (const entry of entries) {
          const fullPath = path.join(currentDir, entry.name);
          const relPath = path.relative(resolvedDir, fullPath);
          const indent = '  '.repeat(currentDepth - 1);

          if (entry.isDirectory()) {
            lines.push(`${indent}📁 [DIR]  ${relPath}`);
            if (currentDepth < depth && !['node_modules', '.git', 'dist', 'build', '.nexus'].includes(entry.name)) {
              const subLines = await scan(fullPath, currentDepth + 1);
              lines.push(...subLines);
            }
          } else {
            try {
              const stat = await fs.stat(fullPath);
              lines.push(`${indent}📄 [FILE] ${relPath} (${stat.size.toLocaleString()} bytes)`);
            } catch {
              lines.push(`${indent}📄 [FILE] ${relPath}`);
            }
          }
        }
      } catch (e: any) {
        lines.push(`❌ Cannot read directory: ${e.message}`);
      }

      return lines;
    }

    const results = await scan(resolvedDir, 1);
    return `Directory Listing for: ${resolvedDir}\n` + (results.length > 0 ? results.join('\n') : '(empty directory)');
  }
};
