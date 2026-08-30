import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { toolRegistry } from '../tools/index.js';

export interface MCPServerConfig {
  command: string;
  args?: string[];
  env?: Record<string, string>;
}

export class MCPManager {
  private clients: Client[] = [];

  public async loadServers(servers: Record<string, MCPServerConfig>) {
    for (const [name, config] of Object.entries(servers)) {
      try {
        const cleanEnv: Record<string, string> = {};
        const rawEnv = { ...process.env, ...config.env };
        for (const [k, v] of Object.entries(rawEnv)) {
          if (v !== undefined) cleanEnv[k] = v;
        }

        const transport = new StdioClientTransport({
          command: config.command,
          args: config.args || [],
          env: cleanEnv
        });

        const client = new Client(
          { name: `nexus-${name}`, version: '1.0.0' },
          { capabilities: {} }
        );

        await client.connect(transport);
        this.clients.push(client);

        const { tools } = await client.listTools();

        for (const mcpTool of tools) {
          const registeredName = `mcp_${name}_${mcpTool.name}`;

          toolRegistry.set(registeredName, {
            name: registeredName,
            description: `[MCP: ${name}] ${mcpTool.description || ''}`,
            parameters: mcpTool.inputSchema as any,
            execute: async (args: any) => {
              const result = await client.callTool({
                name: mcpTool.name,
                arguments: args
              });
              return JSON.stringify(result.content);
            }
          } as any);
        }

        console.log(`  ✔ MCP Сервер [${name}] подключен (${tools.length} тулов)`);
      } catch (err: any) {
        console.error(`  ❌ Ошибка подключения MCP [${name}]:`, err.message);
      }
    }
  }

  /**
   * Gracefully disconnects all MCP clients.
   * Should be called on process exit.
   */
  public async disconnect() {
    for (const client of this.clients) {
      try {
        await client.close();
      } catch {
        // Ignore errors during cleanup
      }
    }
    this.clients = [];
  }
}