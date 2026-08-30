/**
 * Normalizes raw tool call arguments to a JSON string.
 * Handles objects, double-encoded strings, and plain strings.
 */
export function normalizeToolArguments(rawArgs: any): string {
  if (!rawArgs) return '{}';
  if (typeof rawArgs === 'object') {
    try { return JSON.stringify(rawArgs); } catch { return '{}'; }
  }
  let currentStr = String(rawArgs).trim();
  for (let i = 0; i < 3; i++) {
    try {
      const parsed = JSON.parse(currentStr);
      if (typeof parsed === 'object' && parsed !== null) {
        return JSON.stringify(parsed);
      }
      if (typeof parsed === 'string') {
        currentStr = parsed.trim();
      } else {
        break;
      }
    } catch {
      break;
    }
  }
  return currentStr;
}

export interface ParsedToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

/**
 * Parses tool calls from streaming API delta chunks.
 * Accumulates partial tool call data across multiple chunks.
 */
export function accumulateNativeToolCalls(
  nativeToolCallsMap: Record<number, any>,
  deltaCalls: any[]
): void {
  for (const callDelta of deltaCalls) {
    const idx = callDelta.index ?? 0;
    if (!nativeToolCallsMap[idx]) {
      nativeToolCallsMap[idx] = {
        id: callDelta.id || `call_native_${Date.now()}_${idx}`,
        type: 'function',
        function: {
          name: callDelta.function?.name || '',
          arguments: callDelta.function?.arguments || ''
        }
      };
    } else {
      if (callDelta.id) nativeToolCallsMap[idx].id = callDelta.id;
      if (callDelta.function?.name) nativeToolCallsMap[idx].function.name += callDelta.function.name;
      if (callDelta.function?.arguments) nativeToolCallsMap[idx].function.arguments += callDelta.function.arguments;
    }
  }
}

/**
 * Extracts tool calls from LLM text output.
 * Tries <tool_call> XML tags first, then falls back to raw JSON matching.
 */
export function parseToolCallsFromText(fullText: string): ParsedToolCall[] {
  const pendingToolCalls: ParsedToolCall[] = [];

  try {
    // 1. Try <tool_call>...</tool_call> XML tags
    const toolCallRegex = /<tool_call>([\s\S]*?)<\/tool_call>/g;
    let match;
    while ((match = toolCallRegex.exec(fullText)) !== null) {
      const parsed = JSON.parse(match[1].trim());
      pendingToolCalls.push({
        id: `call_${Date.now()}_${pendingToolCalls.length}`,
        type: 'function',
        function: {
          name: parsed.name,
          arguments: normalizeToolArguments(parsed.arguments || parsed.parameters)
        }
      });
    }

    // 2. Fallback: detect raw JSON tool call objects
    if (pendingToolCalls.length === 0) {
      const jsonRegex = /\{\s*"name"\s*:\s*"[^"]+"\s*,\s*"(?:arguments|parameters)"\s*:\s*\{[\s\S]*?\}\s*\}/g;
      const matches = fullText.match(jsonRegex);
      if (matches) {
        for (let idx = 0; idx < matches.length; idx++) {
          const parsed = JSON.parse(matches[idx]);
          pendingToolCalls.push({
            id: `call_fallback_${Date.now()}_${idx}`,
            type: 'function',
            function: {
              name: parsed.name,
              arguments: normalizeToolArguments(parsed.arguments || parsed.parameters)
            }
          });
        }
      }
    }
  } catch {
    // Ignore parse errors
  }

  return pendingToolCalls;
}
