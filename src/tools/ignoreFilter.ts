import fs from 'fs';
import path from 'path';
import ignore from 'ignore';

const DEFAULT_IGNORE_PATTERNS = ['node_modules', '.git', 'dist', 'build', 'coverage', '.nexus'];

/**
 * Creates an ignore filter that respects .gitignore and .nexusignore rules.
 * Shared across all file-scanning tools to avoid duplication.
 */
export function createIgnoreFilter(rootDir: string = process.cwd()) {
  const ignoreFactory = typeof ignore === 'function' ? ignore : (ignore as any).default;
  const ig = ignoreFactory();
  ig.add(DEFAULT_IGNORE_PATTERNS);

  const gitignorePath = path.join(rootDir, '.gitignore');
  if (fs.existsSync(gitignorePath)) {
    ig.add(fs.readFileSync(gitignorePath, 'utf-8'));
  }

  const nexusignorePath = path.join(rootDir, '.nexusignore');
  if (fs.existsSync(nexusignorePath)) {
    ig.add(fs.readFileSync(nexusignorePath, 'utf-8'));
  }

  return ig;
}
