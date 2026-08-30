import fs from 'fs/promises';
import { z } from 'zod';
import { ToolDefinition } from './types.js';
import { assertSafePath } from './security.js';

const schema = z.object({
  path: z.string().describe('Relative path to target file to edit'),
  target_content: z.string().describe('Exact code snippet or text block to replace'),
  replacement_content: z.string().describe('New code snippet or text block to insert')
});

export const editFileTool: ToolDefinition<typeof schema> = {
  name: 'edit_file',
  description: 'Edits a file by replacing an exact string or block of text with new content. Saves tokens compared to re-writing the full file.',
  schema,
  async execute({ path: targetPath, target_content, replacement_content }) {
    const safePath = assertSafePath(targetPath);

    let content = '';
    try {
      content = await fs.readFile(safePath, 'utf-8');
    } catch {
      throw new Error(`File not found: ${targetPath}`);
    }

    if (!content.includes(target_content)) {
      throw new Error(`Target content block was not found in ${targetPath}. Make sure the target text matches exact whitespace and characters.`);
    }

    const updatedContent = content.replace(target_content, replacement_content);
    await fs.writeFile(safePath, updatedContent, 'utf-8');

    return `Successfully updated ${targetPath}.`;
  }
};
