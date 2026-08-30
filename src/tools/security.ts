import path from 'path';

const allowedDirectories: Set<string> = new Set([path.resolve(process.cwd())]);

export function addAllowedDirectory(dirPath: string) {
  const resolved = path.resolve(dirPath);
  allowedDirectories.add(resolved);
}

export function getAllowedDirectories(): string[] {
  return Array.from(allowedDirectories);
}

export function assertSafePath(targetPath: string, rootDir: string = process.cwd()): string {
  const absolutePath = path.resolve(rootDir, targetPath);

  if (process.env.NEXUS_ALLOW_ALL_PATHS === 'true') {
    return absolutePath;
  }

  for (const allowedDir of allowedDirectories) {
    const relative = path.relative(allowedDir, absolutePath);
    if (!relative.startsWith('..') && !path.isAbsolute(relative)) {
      return absolutePath;
    }
  }

  const normalizedRoot = path.resolve(rootDir);
  const relRoot = path.relative(normalizedRoot, absolutePath);
  if (!relRoot.startsWith('..') && !path.isAbsolute(relRoot)) {
    return absolutePath;
  }

  throw new Error(`[Security Policy] Access Denied: ${targetPath} is outside allowed directories. Use /add-path <folder> to grant access.`);
}
