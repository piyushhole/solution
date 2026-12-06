import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { getFfmpegStatus, probeMedia } from '../services/ffmpegConfig.js';
import { AUDIO_TRACKS, TEMPLATES, getAudioTrackById, getTemplateById } from '../services/templates.js';
import { renderReelJob } from '../services/renderPipeline.js';
import { removeFilesSafe } from '../services/cleanup.js';

const PHOTO_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const VIDEO_EXTS = new Set(['.mp4', '.mov', '.m4v', '.webm']);

function detectMediaType(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (PHOTO_EXTS.has(ext) || file.mimetype?.startsWith('image/')) return 'photo';
  if (VIDEO_EXTS.has(ext) || file.mimetype?.startsWith('video/')) return 'video';
  return null;
}

export function createApiRouter({ tempDir, outputsDir, audioDir }) {
  const router = express.Router();
  const jobs = new Map();
  const sessions = new Map();

  const storage = multer.diskStorage({
    destination(req, _file, cb) {
      if (!req.uploadSessionId) {
        const requested = req.headers['x-session-id'] || req.query?.sessionId;
        req.uploadSessionId =
          typeof requested === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(requested)
            ? requested
            : uuidv4();
      }
      const dir = path.join(tempDir, `session_${req.uploadSessionId}`);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename(_req, file, cb) {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.bin';
      cb(null, `${uuidv4()}${ext}`);
    },
  });

  const upload = multer({
    storage,
    limits: {
      files: 15,
      fileSize: 150 * 1024 * 1024, // 150MB per clip
    },
    fileFilter(_req, file, cb) {
      const mediaType = detectMediaType(file);
      if (!mediaType) {
        cb(
          new Error(
            `Unsupported file type: ${file.originalname}. Please upload MP4, MOV, JPG, PNG, or WEBP files.`
          )
        );
        return;
      }
      cb(null, true);
    },
  });

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      ffmpeg: getFfmpegStatus(),
    });
  });

  router.get('/templates', (_req, res) => {
    res.json({
      templates: TEMPLATES,
      audioTracks: AUDIO_TRACKS,
    });
  });

  router.get('/audio/:trackId', (req, res) => {
    const track = getAudioTrackById(req.params.trackId);
    if (!track) {
      res.status(404).json({ error: 'Audio track not found' });
      return;
    }
    const filePath = path.join(audioDir, track.filename);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Audio asset missing on disk' });
      return;
    }
    res.sendFile(filePath);
  });

  router.post('/upload', (req, res) => {
    upload.array('files', 15)(req, res, async (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Upload failed' });
        return;
      }

      const files = req.files || [];
      if (files.length === 0) {
        res.status(400).json({ error: 'Please select at least one video or photo.' });
        return;
      }

      const sessionId = req.uploadSessionId;
      try {
        const clips = await Promise.all(
          files.map(async (file) => {
            const mediaType = detectMediaType(file);
            let duration = mediaType === 'photo' ? 3 : 3;
            let width = 1080;
            let height = 1920;

            if (mediaType === 'video') {
              try {
                const probed = await probeMedia(file.path);
                duration = probed.duration || 3;
                width = probed.width || 1080;
                height = probed.height || 1920;
              } catch {
                // Keep safe defaults if probe encounters unusual metadata
              }
            }

            return {
              id: path.parse(file.filename).name,
              filename: file.filename,
              originalName: file.originalname,
              mimetype: file.mimetype,
              size: file.size,
              mediaType,
              duration: Math.round(duration * 100) / 100,
              width,
              height,
              path: file.path,
              previewUrl: `/api/media/${sessionId}/${encodeURIComponent(file.filename)}`,
            };
          })
        );

        const existing = sessions.get(sessionId) || [];
        const merged = [...existing, ...clips];
        sessions.set(sessionId, merged);

        res.status(201).json({
          sessionId,
          clips: clips.map(({ path: _p, ...publicClip }) => publicClip),
        });
      } catch (probeErr) {
        res.status(500).json({ error: probeErr.message || 'Failed to inspect uploaded files' });
      }
    });
  });

  router.get('/media/:sessionId/:filename', (req, res) => {
    const safeSession = path.basename(req.params.sessionId);
    const safeFile = path.basename(req.params.filename);
    const target = path.join(tempDir, `session_${safeSession}`, safeFile);
    if (!fs.existsSync(target)) {
      res.status(404).json({ error: 'Uploaded clip not found' });
      return;
    }
    res.sendFile(target);
  });

  router.post('/render', (req, res) => {
    const ffmpegStatus = getFfmpegStatus();
    if (!ffmpegStatus.available) {
      res.status(503).json({
        error: `FFmpeg is not available on this machine. Install it via \`${ffmpegStatus.installHint}\`.`,
      });
      return;
    }

    const {
      sessionId,
      clipIds,
      templateId,
      audioId,
      audioMixMode = 'music_only',
      metadata = {},
      cleanupSessionAfterRender = false,
    } = req.body || {};

    if (!sessionId || !sessions.has(sessionId)) {
      res.status(400).json({ error: 'Invalid or expired upload session. Please upload your clips again.' });
      return;
    }

    const template = getTemplateById(templateId);
    if (!template) {
      res.status(400).json({ error: `Invalid templateId: ${templateId}` });
      return;
    }

    const sessionClips = sessions.get(sessionId);
    const orderedClips =
      Array.isArray(clipIds) && clipIds.length > 0
        ? clipIds
            .map((id) => sessionClips.find((c) => c.id === id))
            .filter(Boolean)
        : sessionClips;

    if (orderedClips.length === 0) {
      res.status(400).json({ error: 'No valid clips found to render.' });
      return;
    }

    const missingFiles = orderedClips.filter((c) => !fs.existsSync(c.path));
    if (missingFiles.length > 0) {
      res.status(400).json({ error: 'One or more uploaded clips expired. Please re-upload.' });
      return;
    }

    const jobId = uuidv4();
    const outputFilename = `reel_${jobId}.mp4`;
    const outputPath = path.join(outputsDir, outputFilename);

    const job = {
      jobId,
      status: 'queued',
      progress: 5,
      stage: 'Queued for rendering...',
      templateId: template.id,
      audioId: audioId || template.defaultAudioId,
      metadata,
      outputPath,
      outputUrl: null,
      downloadUrl: null,
      duration: null,
      error: null,
      createdAt: new Date().toISOString(),
    };
    jobs.set(jobId, job);

    res.status(202).json({
      jobId,
      status: job.status,
      progress: job.progress,
      stage: job.stage,
    });

    // Execute render pipeline asynchronously
    setImmediate(async () => {
      job.status = 'processing';
      job.progress = 8;
      job.stage = 'Starting video pipeline...';

      const overlayWorkDir = path.join(tempDir, `overlays_${jobId}`);
      try {
        const result = await renderReelJob({
          jobId,
          clips: orderedClips,
          templateId: template.id,
          audioId: job.audioId,
          audioMixMode,
          metadata,
          audioDir,
          workDir: tempDir,
          outputPath,
          onProgress: (pct, stage) => {
            job.progress = pct;
            job.stage = stage;
          },
        });

        job.status = 'completed';
        job.progress = 100;
        job.stage = 'Ready to watch & download!';
        job.duration = result.duration;
        job.outputUrl = `/outputs/${outputFilename}`;
        job.downloadUrl = `/api/download/${jobId}`;
      } catch (renderErr) {
        job.status = 'failed';
        job.progress = 0;
        job.stage = 'Render failed';
        job.error = renderErr.message || 'Unknown rendering error';
      } finally {
        // Always clean up per-job overlay PNG artifacts immediately
        removeFilesSafe([overlayWorkDir]);
        if (cleanupSessionAfterRender) {
          removeFilesSafe([path.join(tempDir, `session_${sessionId}`)]);
          sessions.delete(sessionId);
        }
      }
    });
  });

  router.get('/status/:jobId', (req, res) => {
    const job = jobs.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Render job not found' });
      return;
    }

    res.json({
      jobId: job.jobId,
      status: job.status,
      progress: job.progress,
      stage: job.stage,
      templateId: job.templateId,
      audioId: job.audioId,
      duration: job.duration,
      outputUrl: job.outputUrl,
      downloadUrl: job.downloadUrl,
      error: job.error,
      createdAt: job.createdAt,
    });
  });

  router.get('/download/:jobId', (req, res) => {
    const job = jobs.get(req.params.jobId);
    if (!job || job.status !== 'completed' || !fs.existsSync(job.outputPath)) {
      res.status(404).json({ error: 'Rendered reel is not available yet' });
      return;
    }

    const safeActivity = (job.metadata?.activity || 'adventure')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const downloadName = `${safeActivity || 'adventure'}-reel-9x16.mp4`;
    res.download(job.outputPath, downloadName);
  });

  router.delete('/session/:sessionId', (req, res) => {
    const safeSession = path.basename(req.params.sessionId);
    removeFilesSafe([path.join(tempDir, `session_${safeSession}`)]);
    sessions.delete(safeSession);
    res.json({ ok: true });
  });

  return router;
}
