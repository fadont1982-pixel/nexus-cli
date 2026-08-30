import fs from 'fs';
import path from 'path';
import { toolRegistry } from '../tools/index.js';

/**
 * Loads plugins from multiple search directories.
 * Each plugin file should export a default array of tool definitions.
 */
export async function loadPlugins() {
  const cwd = process.cwd();
  const searchDirs = new Set([
    path.join(cwd, '.nexus', 'plugins'),
    path.join(cwd, '.claude', 'plugins'),
    path.join(cwd, 'plugins'),
  ]);

  for (const dir of searchDirs) {
    if (!fs.existsSync(dir)) continue;

    const files = fs.readdirSync(dir).filter(f => f.endsWith('.js') || f.endsWith('.ts'));

    for (const file of files) {
      try {
        const pluginPath = path.resolve(dir, file);
        const pluginModule = await import(`file://${pluginPath}`);

        if (pluginModule.default && Array.isArray(pluginModule.default)) {
          for (const tool of pluginModule.default) {
            if (tool.name && tool.execute) {
              toolRegistry.set(tool.name, tool);
              console.log(`  🧩 Плагин загружен: ${tool.name}`);
            }
          }
        }
      } catch (err: any) {
        console.error(`  ❌ Ошибка загрузки плагина ${file}:`, err.message);
      }
    }
  }
}