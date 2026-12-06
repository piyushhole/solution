import fs from 'node:fs';
import path from 'node:path';

export function removeFilesSafe(paths) {
  for (const p of paths) {
    if (!p) continue;
    try {
      fs.rmSync(p, { recursive: true, force: true });
    } catch {
      // Best-effort cleanup
    }
  }
}

export function sweepExpiredDirectory(dirPath, maxAgeMs) {
  if (!fs.existsSync(dirPath)) return 0;
  const now = Date.now();
  let removed = 0;

  for (const entry of fs.readdirSync(dirPath)) {
    if (entry === '.gitkeep') continue;
    const fullPath = path.join(dirPath, entry);
    try {
      const stat = fs.statSync(fullPath);
      if (now - stat.mtimeMs > maxAgeMs) {
        fs.rmSync(fullPath, { recursive: true, force: true });
        removed += 1;
      }
    } catch {
      // Ignore files deleted concurrently
    }
  }
  return removed;
}

export function startAutoCleanup({ tempDir, outputsDir, maxTempAgeMs = 30 * 60 * 1000, maxOutputAgeMs = 2 * 60 * 60 * 1000 }) {
  const timer = setInterval(() => {
    sweepExpiredDirectory(tempDir, maxTempAgeMs);
    sweepExpiredDirectory(outputsDir, maxOutputAgeMs);
  }, 5 * 60 * 1000);

  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  return timer;
}
