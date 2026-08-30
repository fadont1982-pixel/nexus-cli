import { z } from 'zod';
import { ToolDefinition, OpenAIToolSchema } from './types.js';
import { readFileTool } from './readFile.js';
import { writeFileTool } from './writeFile.js';
import { listFilesTool } from './listFiles.js';
import { runCommandTool } from './runCommand.js';
import { grepSearchTool } from './grepSearch.js';
import { findFilesTool } from './findFiles.js';
import { editFileTool } from './editFile.js';
import { listDirectoryTool } from './listDirectory.js';

export const toolRegistry: Map<string, ToolDefinition<any>> = new Map<string, ToolDefinition<any>>([
  [readFileTool.name, readFileTool],
  [writeFileTool.name, writeFileTool],
  [listFilesTool.name, listFilesTool],
  [listDirectoryTool.name, listDirectoryTool],
  [runCommandTool.name, runCommandTool],
  [grepSearchTool.name, grepSearchTool],
  [findFilesTool.name, findFilesTool],
  [editFileTool.name, editFileTool]
]);

/**
 * Maps a Zod type to a JSON Schema type string.
 * Properly handles string, number, boolean, array, and falls back to string for unknown types.
 */
function zodTypeToJsonSchema(zodType: z.ZodTypeAny): Record<string, unknown> {
  // Unwrap optionals and defaults
  let inner = zodType;
  while (inner instanceof z.ZodOptional || inner instanceof z.ZodDefault) {
    inner = (inner as any)._def.innerType;
  }

  const description = zodType.description || '';
  const base: Record<string, unknown> = {};
  if (description) base.description = description;

  if (inner instanceof z.ZodString) {
    return { ...base, type: 'string' };
  }
  if (inner instanceof z.ZodNumber) {
    return { ...base, type: 'number' };
  }
  if (inner instanceof z.ZodBoolean) {
    return { ...base, type: 'boolean' };
  }
  if (inner instanceof z.ZodArray) {
    return { ...base, type: 'array', items: zodTypeToJsonSchema((inner as any)._def.type) };
  }
  if (inner instanceof z.ZodEnum) {
    return { ...base, type: 'string', enum: (inner as any)._def.values };
  }

  // Fallback — treat as string
  return { ...base, type: 'string' };
}

export function getOpenAIToolsSchema(): OpenAIToolSchema[] {
  return Array.from(toolRegistry.values()).map((tool) => {
    const shape = (tool.schema as any).shape || {};
    const properties: Record<string, unknown> = {};
    const required: string[] = [];

    for (const key in shape) {
      properties[key] = zodTypeToJsonSchema(shape[key]);
      if (!(shape[key] instanceof z.ZodOptional)) {
        required.push(key);
      }
    }

    return {
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: {
          type: 'object',
          properties,
          required
        }
      }
    };
  });
}