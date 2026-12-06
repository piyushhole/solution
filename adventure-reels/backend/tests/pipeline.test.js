import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';
import { getFfmpegStatus, probeMedia } from '../services/ffmpegConfig.js';
import { buildFilterGraph, buildRenderPlan } from '../services/renderPipeline.js';
import { getTemplateById } from '../services/templates.js';

function makeTempWorkspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'adv-reels-test-'));
  return {
    root,
    tempDir: path.join(root, 'temp'),
    outputsDir: path.join(root, 'outputs'),
    audioDir: path.join(root, 'audio'),
    fixturesDir: path.join(root, 'fixtures'),
  };
}

function createSyntheticMedia(fixturesDir, ffmpegPath) {
  fs.mkdirSync(fixturesDir, { recursive: true });
  const landscapeVideo = path.join(fixturesDir, 'gopro_landscape.mp4');
  const landscapePhoto = path.join(fixturesDir, 'cliff_photo.png');

  // Generate 3.2s 16:9 landscape MP4 with testsrc2 + sine audio (simulating GoPro clip)
  execFileSync(
    ffmpegPath,
    [
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=1280x720:rate=30:duration=3.2',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:duration=3.2',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-shortest',
      landscapeVideo,
    ],
    { stdio: 'pipe' }
  );

  // Generate 1600x900 landscape PNG photo
  execFileSync(
    ffmpegPath,
    [
      '-y',
      '-f',
      'lavfi',
      '-i',
      'color=c=orange:size=1600x900:d=1',
      '-frames:v',
      '1',
      landscapePhoto,
    ],
    { stdio: 'pipe' }
  );

  return { landscapeVideo, landscapePhoto };
}

test('buildRenderPlan creates deterministic slow-mo & hook timelines', () => {
  const adrenaline = getTemplateById('beat-drop-adrenaline');
  const singleVideoPlan = buildRenderPlan(
    [{ mediaType: 'video', duration: 4.5 }],
    adrenaline
  );
  assert.equal(singleVideoPlan.length, 3);
  assert.equal(singleVideoPlan[1].isSlowMo, true);
  assert.equal(singleVideoPlan[1].speed, 0.55);

  const story = getTemplateById('before-after-hook');
  const multiClipPlan = buildRenderPlan(
    [
      { mediaType: 'video', duration: 3.0 },
      { mediaType: 'photo', duration: 3.0 },
      { mediaType: 'video', duration: 2.5 },
    ],
    story
  );
  assert.equal(multiClipPlan.length, 3);
  assert.equal(multiClipPlan[0].isHook, true);
  assert.equal(multiClipPlan[1].isActionStart, true);
});

test('buildFilterGraph enforces 1080x1920 center-crop and xfade transitions', () => {
  const flashTemplate = getTemplateById('photo-flash-cut');
  const segments = buildRenderPlan(
    [
      { mediaType: 'photo', duration: 3 },
      { mediaType: 'video', duration: 2.5 },
    ],
    flashTemplate
  );

  const graph = buildFilterGraph({
    segments,
    template: flashTemplate,
    overlays: {
      introInputIndex: 3,
      actionInputIndex: null,
      watermarkInputIndex: 4,
      outroInputIndex: 5,
    },
    musicInputIndex: 2,
    audioMixMode: 'music_only',
    rawAudioSources: [],
  });

  assert.match(graph.filterComplex, /scale=1080:1920:force_original_aspect_ratio=increase/);
  assert.match(graph.filterComplex, /crop=1080:1920/);
  assert.match(graph.filterComplex, /zoompan=/);
  assert.match(graph.filterComplex, /xfade=transition=fadewhite/);
});

test('E2E API upload, render, 9:16 verification, download, and temp cleanup', async () => {
  const status = getFfmpegStatus();
  assert.equal(status.available, true, 'FFmpeg must be available for E2E render test');

  const ws = makeTempWorkspace();
  const { landscapeVideo, landscapePhoto } = createSyntheticMedia(
    ws.fixturesDir,
    status.ffmpegPath
  );

  const app = createApp({
    tempDir: ws.tempDir,
    outputsDir: ws.outputsDir,
    audioDir: ws.audioDir,
    disableCleanupTimer: true,
  });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });

  try {
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    // 1. Check /api/templates
    const tplRes = await fetch(`${baseUrl}/api/templates`);
    assert.equal(tplRes.status, 200);
    const tplJson = await tplRes.json();
    assert.equal(tplJson.templates.length, 4);
    assert.equal(tplJson.audioTracks.length, 4);

    // 2. Upload mixed landscape video + landscape photo
    const form = new FormData();
    form.append(
      'files',
      new Blob([fs.readFileSync(landscapeVideo)], { type: 'video/mp4' }),
      'gopro_landscape.mp4'
    );
    form.append(
      'files',
      new Blob([fs.readFileSync(landscapePhoto)], { type: 'image/png' }),
      'cliff_photo.png'
    );

    const upRes = await fetch(`${baseUrl}/api/upload`, {
      method: 'POST',
      body: form,
    });
    assert.equal(upRes.status, 201);
    const upJson = await upRes.json();
    assert.ok(upJson.sessionId);
    assert.equal(upJson.clips.length, 2);
    assert.equal(upJson.clips[0].mediaType, 'video');
    assert.equal(upJson.clips[1].mediaType, 'photo');

    // 3. Render mixed clips with Photo Flash Cut (tests zoompan + xfade + fadewhite + auto-crop)
    const renderRes = await fetch(`${baseUrl}/api/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: upJson.sessionId,
        clipIds: [upJson.clips[1].id, upJson.clips[0].id], // Reordered: photo first, then video
        templateId: 'photo-flash-cut',
        audioId: 'hyper-140bpm',
        audioMixMode: 'music_only',
        metadata: {
          activity: 'Bungee Jumping',
          customerName: 'Aarav',
          location: 'Rishikesh',
        },
        cleanupSessionAfterRender: true,
      }),
    });
    assert.equal(renderRes.status, 202);
    const { jobId } = await renderRes.json();

    // 4. Poll until completed
    let jobStatus = null;
    for (let attempt = 0; attempt < 60; attempt++) {
      const stRes = await fetch(`${baseUrl}/api/status/${jobId}`);
      assert.equal(stRes.status, 200);
      jobStatus = await stRes.json();
      if (jobStatus.status === 'completed' || jobStatus.status === 'failed') {
        break;
      }
      await new Promise((r) => setTimeout(r, 400));
    }

    assert.equal(jobStatus.status, 'completed', `Render failed: ${jobStatus?.error}`);
    assert.equal(jobStatus.progress, 100);

    // 5. Probe generated MP4 file for exact 1080x1920 H.264 + AAC
    const outputFile = path.join(ws.outputsDir, `reel_${jobId}.mp4`);
    assert.equal(fs.existsSync(outputFile), true);
    const probed = await probeMedia(outputFile);
    assert.equal(probed.width, 1080);
    assert.equal(probed.height, 1920);
    assert.equal(probed.codec, 'h264');
    assert.equal(probed.hasAudio, true);
    assert.ok(probed.duration > 1.2);

    // 6. Verify Download endpoint
    const dlRes = await fetch(`${baseUrl}${jobStatus.downloadUrl}`);
    assert.equal(dlRes.status, 200);
    const bytes = new Uint8Array(await dlRes.arrayBuffer());
    assert.ok(bytes.length > 5000);

    // 7. Verify temporary uploads & overlay PNGs were cleaned up
    const remainingTemp = fs.readdirSync(ws.tempDir);
    assert.equal(remainingTemp.length, 0);

    // 8. Also verify Beat-Drop Adrenaline with duck_raw audio mixing & slow-mo
    const form2 = new FormData();
    form2.append(
      'files',
      new Blob([fs.readFileSync(landscapeVideo)], { type: 'video/mp4' }),
      'jump.mp4'
    );
    const upRes2 = await fetch(`${baseUrl}/api/upload`, {
      method: 'POST',
      body: form2,
    });
    assert.equal(upRes2.status, 201);
    const upJson2 = await upRes2.json();

    const renderRes2 = await fetch(`${baseUrl}/api/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: upJson2.sessionId,
        clipIds: [upJson2.clips[0].id],
        templateId: 'beat-drop-adrenaline',
        audioId: 'drop-128bpm',
        audioMixMode: 'duck_raw',
        metadata: {
          activity: 'Paragliding',
          customerName: 'Maya',
          location: 'Bir Billing',
        },
        cleanupSessionAfterRender: true,
      }),
    });
    assert.equal(renderRes2.status, 202);
    const { jobId: jobId2 } = await renderRes2.json();

    let jobStatus2 = null;
    for (let attempt = 0; attempt < 60; attempt++) {
      const stRes2 = await fetch(`${baseUrl}/api/status/${jobId2}`);
      jobStatus2 = await stRes2.json();
      if (jobStatus2.status === 'completed' || jobStatus2.status === 'failed') {
        break;
      }
      await new Promise((r) => setTimeout(r, 400));
    }
    assert.equal(jobStatus2.status, 'completed', `Adrenaline render failed: ${jobStatus2?.error}`);
    const probed2 = await probeMedia(path.join(ws.outputsDir, `reel_${jobId2}.mp4`));
    assert.equal(probed2.width, 1080);
    assert.equal(probed2.height, 1920);
    assert.equal(probed2.hasAudio, true);
  } finally {
    server.close();
    fs.rmSync(ws.root, { recursive: true, force: true });
  }
});
