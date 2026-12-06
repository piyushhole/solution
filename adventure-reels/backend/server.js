import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiRouter } from './routes/api.js';
import { ensureAudioAssets } from './services/audioGenerator.js';
import { startAutoCleanup } from './services/cleanup.js';
import { getFfmpegStatus } from './services/ffmpegConfig.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp(options = {}) {
  const tempDir = options.tempDir || path.join(__dirname, 'temp');
  const outputsDir = options.outputsDir || path.join(__dirname, 'outputs');
  const audioDir = options.audioDir || path.join(__dirname, 'assets', 'audio');

  fs.mkdirSync(tempDir, { recursive: true });
  fs.mkdirSync(outputsDir, { recursive: true });
  ensureAudioAssets(audioDir);

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  app.use('/outputs', express.static(outputsDir));
  app.use('/api', createApiRouter({ tempDir, outputsDir, audioDir }));

  const frontendDist =
    options.frontendDist || path.resolve(__dirname, '..', 'frontend', 'dist');
  const indexHtml = path.join(frontendDist, 'index.html');
  if (fs.existsSync(indexHtml)) {
    app.use(express.static(frontendDist));
    app.get(/^(?!\/api(?:\/|$)|\/outputs(?:\/|$)).*/, (_req, res) => {
      res.sendFile(indexHtml);
    });
  }

  if (!options.disableCleanupTimer) {
    startAutoCleanup({ tempDir, outputsDir });
  }

  return app;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const PORT = Number(process.env.PORT || 4000);
  const app = createApp();
  const ffmpegStatus = getFfmpegStatus();

  app.listen(PORT, () => {
    console.log(`Adventure Reels API listening on http://localhost:${PORT}`);
    console.log(
      `FFmpeg status: ${ffmpegStatus.available ? `ready (${ffmpegStatus.ffmpegSource})` : `missing — run \`${ffmpegStatus.installHint}\``}`
    );
  });
}
