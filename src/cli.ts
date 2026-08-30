#!/usr/bin/env node

import { Command } from 'commander';
import { execSync } from 'child_process';
import fs from 'fs';
import { loadConfig } from './config/index.js';
import { UIRenderer } from './ui/renderer.js';
import { Agent } from './agent/index.js';
import { promptWithAutocomplete } from './ui/prompt.js';
import { SkillManager } from './skills/manager.js';
import { MCPManager } from './mcp/manager.js';
import { loadPlugins } from './plugins/loader.js';
import { addAllowedDirectory } from './tools/security.js';

if (process.platform === 'win32') {
  try {
    execSync('chcp 65001', { stdio: 'ignore' });
  } catch (e) {}
}

// Global terminal recovery — ensures terminal is restored even on unexpected crashes
function restoreTerminal() {
  try {
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(false);
    }
    process.stdout.write('\x1b[?1049l'); // Disable alternate screen buffer
  } catch {}
}

process.on('uncaughtException', (err) => {
  restoreTerminal();
  console.error('\n  ❌ Фатальная ошибка:', err.message);
  process.exit(1);
});

process.on('unhandledRejection', (reason: any) => {
  restoreTerminal();
  console.error('\n  ❌ Необработанная ошибка:', reason?.message || reason);
  process.exit(1);
});

const program = new Command();

program
  .name('nexus')
  .description('Autonomous AI Software Engineering Agent CLI')
  .version('6.0.0')
  .option('-u, --url <url>', 'Override LLM Endpoint Base URL')
  .option('-r, --root <path>', 'Set primary allowed root directory')
  .option('-a, --allowed-paths <paths>', 'Comma-separated allowed directories')
  .action(async (options) => {
    if (options.root) {
      addAllowedDirectory(options.root);
    }
    if (options.allowedPaths) {
      options.allowedPaths.split(',').forEach((p: string) => addAllowedDirectory(p.trim()));
    }
    const config = loadConfig(options.url);
    const ui = new UIRenderer();

    // 1. Load local plugins
    await loadPlugins();

    // 2. Load MCP Servers from nexus.config.json
    let mcpManager: MCPManager | null = null;
    if (fs.existsSync('nexus.config.json')) {
      try {
        const rawConfig = JSON.parse(fs.readFileSync('nexus.config.json', 'utf-8'));
        if (rawConfig.mcpServers) {
          mcpManager = new MCPManager();
          await mcpManager.loadServers(rawConfig.mcpServers);
        }
      } catch (e: any) {
        console.error('❌ Ошибка чтения nexus.config.json:', e.message);
      }
    }

    // 3. Initialize skills
    const skillManager = new SkillManager();
    skillManager.loadSkills();

    const agent = new Agent(config, ui, skillManager);

    ui.enableFullScreen();

    // Graceful shutdown
    const shutdown = async () => {
      ui.disableFullScreen();
      if (mcpManager) {
        await mcpManager.disconnect();
      }
      process.exit(0);
    };

    process.on('exit', () => restoreTerminal());
    process.on('SIGINT', () => shutdown());

    ui.renderHeader(config.model, config.baseUrl, agent.calculateUsedTokens());

    const startPromptLoop = async () => {
      while (true) {
        ui.renderStatusBar(config.model, agent.calculateUsedTokens(), config.maxTokens);
        const input = await promptWithAutocomplete('Try "write a simple script" or ask a question');
        if (input.trim()) {
          await agent.handleUserInput(input);
        }
      }
    };

    startPromptLoop();
  });

program.parse(process.argv);