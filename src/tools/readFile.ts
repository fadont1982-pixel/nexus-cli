import fs from 'fs/promises';
import { z } from 'zod';
import { ToolDefinition } from './types.js';
import { assertSafePath } from './security.js';

const schema = z.object({
  path: z.string().describe('Relative path to the file to read')
});

export const readFileTool: ToolDefinition<typeof schema> = {
  name: 'read_file',
  description: 'Reads the complete UTF-8 content of a file.',
  schema,
  async execute({ path: filePath }) {
    const safePath = assertSafePath(filePath);
    const content = await fs.readFile(safePath, 'utf-8');
    return content;
  }
};
