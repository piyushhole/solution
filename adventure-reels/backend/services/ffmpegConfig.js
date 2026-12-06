import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';

function resolveBinary(envVar, systemCandidates, fallbackPath) {
  if (envVar && fs.existsSync(envVar)) {
    return { path: envVar, source: 'env' };
  }

  for (const cmd of systemCandidates) {
    try {
      const resolved = execFileSync('which', [cmd], { encoding: 'utf8' }).trim();
      if (resolved && fs.existsSync(resolved)) {
        return { path: resolved, source: 'system' };
      }
    } catch {
      // Binary not on PATH; check fallback locations
    }
  }

  const macCommon = systemCandidates.flatMap((cmd) => [
    `/opt/homebrew/bin/${cmd}`,
    `/usr/local/bin/${cmd}`,
  ]);
  for (const candidate of macCommon) {
    if (fs.existsSync(candidate)) {
      return { path: candidate, source: 'system' };
    }
  }

  if (fallbackPath && fs.existsSync(fallbackPath)) {
    return { path: fallbackPath, source: 'bundled-static' };
  }

  return { path: null, source: 'missing' };
}

const resolvedFfmpeg = resolveBinary(
  process.env.FFMPEG_PATH,
  ['ffmpeg'],
  ffmpegStatic
);
const resolvedFfprobe = resolveBinary(
  process.env.FFPROBE_PATH,
  ['ffprobe'],
  ffprobeStatic?.path
);

if (resolvedFfmpeg.path) {
  ffmpeg.setFfmpegPath(resolvedFfmpeg.path);
}
if (resolvedFfprobe.path) {
  ffmpeg.setFfprobePath(resolvedFfprobe.path);
}

export function getFfmpegStatus() {
  return {
    available: Boolean(resolvedFfmpeg.path && resolvedFfprobe.path),
    ffmpegPath: resolvedFfmpeg.path,
    ffmpegSource: resolvedFfmpeg.source,
    ffprobePath: resolvedFfprobe.path,
    ffprobeSource: resolvedFfprobe.source,
    installHint: 'brew install ffmpeg',
  };
}

export function probeMedia(filePath) {
  return new Promise((resolve, reject) => {
    if (!resolvedFfprobe.path) {
      reject(
        new Error(
          'FFprobe binary not found. Install FFmpeg via `brew install ffmpeg`.'
        )
      );
      return;
    }

    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) {
        reject(err);
        return;
      }
      const videoStream = metadata.streams?.find((s) => s.codec_type === 'video');
      const audioStream = metadata.streams?.find((s) => s.codec_type === 'audio');
      const rawDuration = Number(metadata.format?.duration || videoStream?.duration || 0);
      resolve({
        duration: Number.isFinite(rawDuration) ? rawDuration : 0,
        width: videoStream?.width || 1080,
        height: videoStream?.height || 1920,
        hasAudio: Boolean(audioStream),
        codec: videoStream?.codec_name || 'unknown',
      });
    });
  });
}

export { ffmpeg };
