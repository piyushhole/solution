import fs from 'node:fs';
import path from 'node:path';
import { ffmpeg, probeMedia } from './ffmpegConfig.js';
import { generateOverlays } from './overlayGenerator.js';
import { getAudioTrackById, getTemplateById } from './templates.js';

function round3(num) {
  return Math.round(num * 1000) / 1000;
}

/**
 * Pure planner that translates uploaded clips + chosen template into deterministic
 * timeline segments. Exported separately so unit tests can verify pacing, slow-mo,
 * and hook rules without spawning FFmpeg.
 */
export function buildRenderPlan(clips, template) {
  if (!Array.isArray(clips) || clips.length === 0) {
    throw new Error('At least one photo or video clip is required to render.');
  }

  const segments = [];

  // Single-clip expansion so 1 upload still feels like a dynamic CapCut edit
  if (clips.length === 1) {
    const only = clips[0];
    if (only.mediaType === 'video') {
      const dur = Math.max(1.5, only.duration || 4.0);
      if (template.id === 'before-after-hook') {
        const hookSrc = Math.min(2.4, Math.max(1.0, dur * 0.45));
        const actionStart = Math.min(hookSrc, Math.max(0, dur - 1.2));
        const actionDur = Math.max(0.9, Math.min(1.8, dur - actionStart));
        segments.push({
          clipIndex: 0,
          mediaType: 'video',
          startSec: 0,
          sourceDuration: round3(hookSrc),
          outputDuration: round3(hookSrc),
          speed: 1,
          isHook: true,
        });
        segments.push({
          clipIndex: 0,
          mediaType: 'video',
          startSec: round3(actionStart),
          sourceDuration: round3(actionDur),
          outputDuration: round3(actionDur),
          speed: 1,
          isHook: false,
          isActionStart: true,
        });
        segments.push({
          clipIndex: 0,
          mediaType: 'video',
          startSec: round3(Math.max(0, dur - 1.3)),
          sourceDuration: round3(Math.min(1.3, dur)),
          outputDuration: round3(Math.min(1.3, dur)),
          speed: 1,
          isHook: false,
        });
      } else if (template.id === 'beat-drop-adrenaline') {
        const part1 = Math.min(1.1, dur * 0.3);
        const midStart = Math.min(dur * 0.35, Math.max(0, dur - 1.4));
        const slowSrc = Math.min(1.25, Math.max(0.7, dur * 0.35));
        const endStart = Math.max(0, dur - 1.2);
        segments.push({
          clipIndex: 0,
          mediaType: 'video',
          startSec: 0,
          sourceDuration: round3(part1),
          outputDuration: round3(Math.max(0.7, part1 / 1.2)),
          speed: 1.2,
          isHook: false,
        });
        segments.push({
          clipIndex: 0,
          mediaType: 'video',
          startSec: round3(midStart),
          sourceDuration: round3(slowSrc),
          outputDuration: round3(slowSrc / 0.55),
          speed: 0.55,
          isHook: false,
          isSlowMo: true,
        });
        segments.push({
          clipIndex: 0,
          mediaType: 'video',
          startSec: round3(endStart),
          sourceDuration: round3(Math.min(1.2, dur - endStart)),
          outputDuration: round3(Math.min(1.2, dur - endStart)),
          speed: 1,
          isHook: false,
        });
      } else if (template.id === 'photo-flash-cut') {
        const sliceCount = 4;
        const step = dur / sliceCount;
        for (let i = 0; i < sliceCount; i++) {
          const s = Math.min(i * step, Math.max(0, dur - 0.75));
          segments.push({
            clipIndex: 0,
            mediaType: 'video',
            startSec: round3(s),
            sourceDuration: round3(Math.min(0.75, dur - s)),
            outputDuration: 0.75,
            speed: 1,
            isHook: false,
          });
        }
      } else {
        // cinematic-travel single video
        const outDur = Math.min(6.0, Math.max(2.0, dur));
        segments.push({
          clipIndex: 0,
          mediaType: 'video',
          startSec: 0,
          sourceDuration: round3(outDur),
          outputDuration: round3(outDur),
          speed: 1,
          isHook: false,
        });
      }
      return segments;
    }

    // Single photo -> 3 or 4 dynamic zoom cuts
    const cuts = template.id === 'cinematic-travel' ? 2 : 4;
    const durPerCut = template.id === 'photo-flash-cut' ? 0.85 : template.id === 'before-after-hook' ? 1.4 : 1.3;
    for (let i = 0; i < cuts; i++) {
      segments.push({
        clipIndex: 0,
        mediaType: 'photo',
        startSec: 0,
        sourceDuration: i === 0 && template.id === 'before-after-hook' ? 2.2 : durPerCut,
        outputDuration: i === 0 && template.id === 'before-after-hook' ? 2.2 : durPerCut,
        speed: 1,
        isHook: i === 0 && template.id === 'before-after-hook',
        isActionStart: i === 1 && template.id === 'before-after-hook',
      });
    }
    return segments;
  }

  // Multi-clip timeline
  const highlightIdx =
    template.slowMoHighlight
      ? Math.max(0, clips.length >= 3 ? clips.length - 2 : clips.length - 1)
      : -1;

  clips.forEach((clip, idx) => {
    if (template.id === 'before-after-hook' && idx === 0) {
      const hookDur =
        clip.mediaType === 'video'
          ? Math.min(template.hookClipDuration || 2.4, Math.max(0.9, clip.duration || 2.4))
          : template.hookClipDuration || 2.4;
      segments.push({
        clipIndex: idx,
        mediaType: clip.mediaType,
        startSec: 0,
        sourceDuration: round3(hookDur),
        outputDuration: round3(hookDur),
        speed: 1,
        isHook: true,
      });
      return;
    }

    if (template.id === 'beat-drop-adrenaline' && idx === highlightIdx && clip.mediaType === 'video') {
      const rawDur = Math.max(0.8, clip.duration || 2.0);
      const srcDur = Math.min(1.3, rawDur);
      const startSec = rawDur > 2.0 ? round3((rawDur - srcDur) * 0.45) : 0;
      segments.push({
        clipIndex: idx,
        mediaType: 'video',
        startSec,
        sourceDuration: round3(srcDur),
        outputDuration: round3(srcDur / 0.55),
        speed: 0.55,
        isHook: false,
        isSlowMo: true,
      });
      return;
    }

    if (clip.mediaType === 'photo') {
      const dur =
        template.id === 'photo-flash-cut'
          ? clips.length <= 3
            ? 0.9
            : 0.65
          : template.baseClipDuration;
      segments.push({
        clipIndex: idx,
        mediaType: 'photo',
        startSec: 0,
        sourceDuration: round3(dur),
        outputDuration: round3(dur),
        speed: 1,
        isHook: false,
        isActionStart: template.id === 'before-after-hook' && idx === 1,
      });
      return;
    }

    // Standard video clip
    const rawDur = Math.max(0.7, clip.duration || template.baseClipDuration);
    const speed =
      template.id === 'beat-drop-adrenaline' && rawDur >= 1.4 ? 1.25 : 1.0;
    const targetOut =
      template.id === 'photo-flash-cut'
        ? Math.min(0.85, rawDur)
        : template.baseClipDuration;
    const srcDur = Math.min(rawDur, targetOut * speed);
    const outDur = Math.max(0.55, srcDur / speed);

    segments.push({
      clipIndex: idx,
      mediaType: 'video',
      startSec: 0,
      sourceDuration: round3(srcDur),
      outputDuration: round3(outDur),
      speed,
      isHook: false,
      isActionStart: template.id === 'before-after-hook' && idx === 1,
    });
  });

  return segments;
}

export function buildFilterGraph({
  segments,
  template,
  overlays,
  musicInputIndex,
  audioMixMode,
  rawAudioSources,
}) {
  const filters = [];
  const segLabels = [];

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const inRef = `[${seg.clipIndex}:v]`;
    const outLabel = `seg_${i}`;
    segLabels.push(`[${outLabel}]`);

    const colorFilter =
      seg.isHook && template.hookColorFilter
        ? template.hookColorFilter
        : template.colorFilter;

    if (seg.mediaType === 'photo') {
      const frames = Math.max(15, Math.round(seg.outputDuration * 30));
      const zoomStep = template.id === 'photo-flash-cut' ? '0.0032' : '0.0018';
      const maxZoom = template.id === 'photo-flash-cut' ? '1.18' : '1.12';
      filters.push(
        `${inRef}scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920:(iw-1080)/2:(ih-1920)/2,setsar=1,format=rgb24,zoompan=z='min(zoom+${zoomStep},${maxZoom})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=30,format=yuv420p,${colorFilter},settb=AVTB,trim=duration=${seg.outputDuration},setpts=PTS-STARTPTS[${outLabel}]`
      );
    } else {
      const ptsExpr =
        seg.speed === 1 ? 'PTS-STARTPTS' : `(PTS-STARTPTS)/${seg.speed}`;
      filters.push(
        `${inRef}trim=start=${seg.startSec}:duration=${seg.sourceDuration},setpts=${ptsExpr},scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920:(iw-1080)/2:(ih-1920)/2,setsar=1,fps=30,format=yuv420p,${colorFilter},settb=AVTB,trim=duration=${seg.outputDuration},setpts=PTS-STARTPTS[${outLabel}]`
      );
    }
  }

  let baseVideoLabel = segLabels[0].slice(1, -1);
  let totalDuration = segments[0].outputDuration;

  if (segments.length > 1) {
    if (template.transitionType === 'none') {
      filters.push(`${segLabels.join('')}concat=n=${segments.length}:v=1:a=0[base_v]`);
      baseVideoLabel = 'base_v';
      totalDuration = segments.reduce((acc, s) => acc + s.outputDuration, 0);
    } else {
      let currentLabel = segLabels[0];
      totalDuration = segments[0].outputDuration;

      for (let i = 1; i < segments.length; i++) {
        const nextSeg = segments[i];
        const prevDur = i === 1 ? segments[0].outputDuration : totalDuration;
        const maxSafeTd = Math.min(
          segments[i - 1].outputDuration * 0.4,
          nextSeg.outputDuration * 0.4
        );
        const td = round3(Math.max(0.08, Math.min(template.transitionDuration || 0.35, maxSafeTd)));
        const offset = round3(Math.max(0.05, totalDuration - td));
        const xfadeType =
          template.id === 'before-after-hook' && i === 1
            ? 'fadewhite'
            : template.transitionType;
        const outXf = i === segments.length - 1 ? 'base_v' : `xf_${i}`;

        filters.push(
          `${currentLabel}${segLabels[i]}xfade=transition=${xfadeType}:duration=${td}:offset=${offset}[${outXf}]`
        );
        currentLabel = `[${outXf}]`;
        totalDuration = round3(totalDuration + nextSeg.outputDuration - td);
        void prevDur;
      }
      baseVideoLabel = 'base_v';
    }
  }

  totalDuration = round3(Math.max(1.5, totalDuration));

  // Overlay sequence (PNGs appended right after clips and music)
  const introEnd = round3(
    template.id === 'before-after-hook'
      ? Math.min(segments[0].outputDuration, totalDuration - 0.5)
      : Math.min(2.3, totalDuration * 0.55)
  );
  const outroStart = round3(Math.max(introEnd + 0.2, totalDuration - 1.35));

  let currentOverlayStream = `[${baseVideoLabel}]`;
  const introInputIdx = overlays.introInputIndex;
  filters.push(
    `${currentOverlayStream}[${introInputIdx}:v]overlay=0:0:enable='between(t,0,${introEnd})'[ov_intro]`
  );
  currentOverlayStream = '[ov_intro]';

  if (overlays.actionInputIndex !== null) {
    const actionStart = round3(
      template.id === 'before-after-hook'
        ? Math.max(0.4, segments[0].outputDuration - 0.05)
        : Math.min(introEnd + 0.1, totalDuration * 0.45)
    );
    const actionEnd = round3(Math.min(outroStart - 0.1, actionStart + 1.5));
    if (actionEnd > actionStart + 0.15) {
      filters.push(
        `${currentOverlayStream}[${overlays.actionInputIndex}:v]overlay=0:0:enable='between(t,${actionStart},${actionEnd})'[ov_action]`
      );
      currentOverlayStream = '[ov_action]';
    }
  }

  filters.push(
    `${currentOverlayStream}[${overlays.watermarkInputIndex}:v]overlay=0:0:enable='between(t,0,${outroStart})'[ov_wm]`
  );
  filters.push(
    `[ov_wm][${overlays.outroInputIndex}:v]overlay=0:0:enable='between(t,${outroStart},${totalDuration})'[v_final]`
  );

  // Audio graph: BPM-matched track with clean fade in/out + optional ducked raw audio
  const fadeOutStart = round3(Math.max(0.2, totalDuration - 0.75));
  const fadeDur = round3(Math.min(0.75, totalDuration * 0.3));
  filters.push(
    `[${musicInputIndex}:a]atrim=0:${totalDuration},asetpts=PTS-STARTPTS,volume=0.92,afade=t=in:st=0:d=0.2,afade=t=out:st=${fadeOutStart}:d=${fadeDur}[a_music]`
  );

  let finalAudioLabel = 'a_music';
  if (audioMixMode === 'duck_raw' && rawAudioSources.length > 0) {
    const rawInputs = [];
    rawAudioSources.forEach((src, idx) => {
      filters.push(
        `[${src.clipIndex}:a]atrim=start=${src.startSec}:duration=${src.sourceDuration},asetpts=PTS-STARTPTS,highpass=f=240,volume=0.18[a_raw_${idx}]`
      );
      rawInputs.push(`[a_raw_${idx}]`);
    });
    if (rawInputs.length === 1) {
      filters.push(`${rawInputs[0]}apad=whole_dur=${totalDuration},atrim=0:${totalDuration}[a_raw_bed]`);
    } else {
      filters.push(
        `${rawInputs.join('')}concat=n=${rawInputs.length}:v=0:a=1,apad=whole_dur=${totalDuration},atrim=0:${totalDuration}[a_raw_bed]`
      );
    }
    filters.push(`[a_music][a_raw_bed]amix=inputs=2:duration=first:dropout_transition=2[a_final]`);
    finalAudioLabel = 'a_final';
  }

  return {
    filterComplex: filters.join(';'),
    totalDuration,
    finalVideoLabel: 'v_final',
    finalAudioLabel,
  };
}

export async function renderReelJob({
  jobId,
  clips,
  templateId,
  audioId,
  audioMixMode = 'music_only',
  metadata = {},
  audioDir,
  workDir,
  outputPath,
  onProgress,
}) {
  const template = getTemplateById(templateId);
  if (!template) {
    throw new Error(`Unknown template: ${templateId}`);
  }

  const audioTrack =
    getAudioTrackById(audioId) || getAudioTrackById(template.defaultAudioId);
  const audioPath = path.join(audioDir, audioTrack.filename);
  if (!fs.existsSync(audioPath)) {
    throw new Error(`Audio track asset missing: ${audioTrack.filename}`);
  }

  onProgress?.(10, 'Analyzing uploaded clips...');

  const enrichedClips = await Promise.all(
    clips.map(async (clip) => {
      if (clip.mediaType === 'photo') {
        return { ...clip, duration: 3, hasAudio: false };
      }
      const info = await probeMedia(clip.path);
      return {
        ...clip,
        duration: info.duration > 0 ? info.duration : 3.0,
        hasAudio: info.hasAudio,
        width: info.width,
        height: info.height,
      };
    })
  );

  onProgress?.(25, 'Generating kinetic titles & overlays...');
  const overlayDir = path.join(workDir, `overlays_${jobId}`);
  const overlayPaths = generateOverlays({
    workDir: overlayDir,
    templateId: template.id,
    activity: metadata.activity || 'Adventure',
    customerName: metadata.customerName || '',
    location: metadata.location || '',
    brandName: metadata.brandName || 'APEX ADVENTURES',
  });

  const segments = buildRenderPlan(enrichedClips, template);

  // Collect raw audio sources if user opted to keep subtle ambient audio
  const rawAudioSources = [];
  if (audioMixMode === 'duck_raw') {
    for (const seg of segments) {
      const clip = enrichedClips[seg.clipIndex];
      if (seg.mediaType === 'video' && clip.hasAudio) {
        rawAudioSources.push({
          clipIndex: seg.clipIndex,
          startSec: seg.startSec,
          sourceDuration: seg.sourceDuration,
        });
      }
    }
  }

  const cmd = ffmpeg();

  // Inputs 0..N-1: uploaded clips
  for (const clip of enrichedClips) {
    cmd.input(clip.path);
  }

  // Input N: BPM-matched background music (looped infinitely, trimmed in graph)
  const musicInputIndex = enrichedClips.length;
  cmd.input(audioPath).inputOptions(['-stream_loop', '-1']);

  // Overlay PNG inputs
  let nextInputIdx = musicInputIndex + 1;
  const introInputIndex = nextInputIdx++;
  cmd.input(overlayPaths.introPath).inputOptions(['-loop', '1']);

  let actionInputIndex = null;
  if (overlayPaths.actionPath) {
    actionInputIndex = nextInputIdx++;
    cmd.input(overlayPaths.actionPath).inputOptions(['-loop', '1']);
  }

  const watermarkInputIndex = nextInputIdx++;
  cmd.input(overlayPaths.watermarkPath).inputOptions(['-loop', '1']);

  const outroInputIndex = nextInputIdx++;
  cmd.input(overlayPaths.outroPath).inputOptions(['-loop', '1']);

  const graph = buildFilterGraph({
    segments,
    template,
    overlays: {
      introInputIndex,
      actionInputIndex,
      watermarkInputIndex,
      outroInputIndex,
    },
    musicInputIndex,
    audioMixMode,
    rawAudioSources,
  });

  onProgress?.(40, 'Rendering 9:16 vertical reel...');

  return new Promise((resolve, reject) => {
    cmd
      .complexFilter(graph.filterComplex)
      .outputOptions([
        `-map [${graph.finalVideoLabel}]`,
        `-map [${graph.finalAudioLabel}]`,
        '-c:v libx264',
        '-preset fast',
        '-crf 21',
        '-pix_fmt yuv420p',
        '-r 30',
        '-c:a aac',
        '-b:a 192k',
        '-ar 44100',
        '-movflags +faststart',
        `-t ${graph.totalDuration}`,
      ])
      .on('progress', (prog) => {
        const pct = typeof prog.percent === 'number' ? prog.percent : 0;
        const mapped = Math.min(95, Math.max(42, Math.round(42 + pct * 0.53)));
        onProgress?.(mapped, 'Encoding 1080x1920 MP4...');
      })
      .on('end', () => {
        onProgress?.(100, 'Reel ready!');
        resolve({
          outputPath,
          duration: graph.totalDuration,
          templateId: template.id,
          audioTrackId: audioTrack.id,
        });
      })
      .on('error', (err, stdout, stderr) => {
        const detail = stderr ? `${err.message}\n${stderr.slice(-500)}` : err.message;
        reject(new Error(`FFmpeg render failed: ${detail}`));
      })
      .save(outputPath);
  });
}
