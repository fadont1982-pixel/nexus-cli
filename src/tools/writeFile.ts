import fs from 'fs/promises';
import path from 'path';
import { z } from 'zod';
import { ToolDefinition } from './types.js';
import { assertSafePath } from './security.js';

const schema = z.object({
  path: z.string().describe('Relative path to the target file'),
  content: z.string().describe('Complete code or text content to write')
});

export const writeFileTool: ToolDefinition<typeof schema> = {
  name: 'write_file',
  description: 'Creates or overwrites a file with full specified content.',
  schema,
  async execute({ path: filePath, content }) {
    const safePath = assertSafePath(filePath);
    await fs.mkdir(path.dirname(safePath), { recursive: true });
    await fs.writeFile(safePath, content, 'utf-8');
    return `File written successfully to ${filePath}`;
  }
};
