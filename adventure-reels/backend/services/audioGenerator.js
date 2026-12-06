import fs from 'node:fs';
import path from 'node:path';
import { AUDIO_TRACKS } from './templates.js';

const SAMPLE_RATE = 44100;

function writeStereoWav(filePath, leftSamples, rightSamples) {
  const numSamples = leftSamples.length;
  const dataSize = numSamples * 4;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM
  buffer.writeUInt16LE(1, 20); // Linear PCM
  buffer.writeUInt16LE(2, 22); // Stereo
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const l = Math.max(-1, Math.min(1, leftSamples[i]));
    const r = Math.max(-1, Math.min(1, rightSamples[i]));
    buffer.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
    buffer.writeInt16LE(Math.round(r * 32767), 44 + i * 4 + 2);
  }

  fs.writeFileSync(filePath, buffer);
}

function pseudoNoise(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

function synthesizeTrack(track) {
  const totalSamples = Math.floor(track.durationSec * SAMPLE_RATE);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const beatDuration = 60 / track.bpm;
  const barDuration = beatDuration * 4;

  // Chord progressions (MIDI root frequencies in Hz)
  const chordSets = {
    'drop-128bpm': [110.0, 130.81, 146.83, 164.81], // A2, C3, D3, E3
    'chill-96bpm': [130.81, 146.83, 164.81, 196.0], // C3, D3, E3, G3
    'hyper-140bpm': [123.47, 146.83, 164.81, 185.0], // B2, D3, E3, F#3
    'story-120bpm': [98.0, 116.54, 130.81, 146.83], // G2, Bb2, C3, D3
  };
  const roots = chordSets[track.id] || [110, 130.81, 146.83, 164.81];

  for (let i = 0; i < totalSamples; i++) {
    const t = i / SAMPLE_RATE;
    const beatPos = t / beatDuration;
    const beatFrac = beatPos - Math.floor(beatPos);
    const beatInBar = Math.floor(beatPos) % 4;
    const barIdx = Math.floor(t / barDuration) % roots.length;
    const root = roots[barIdx];

    // Story hook has a calmer 2.4s buildup before the beat drops
    const isBuildup = track.id === 'story-120bpm' && t < 2.4;
    const isDropIntro = track.id === 'drop-128bpm' && t < 1.8;

    // Kick drum on every quarter note (muted during buildup)
    let kick = 0;
    if (!isBuildup) {
      const kickEnv = Math.exp(-beatFrac * (track.id === 'chill-96bpm' ? 9 : 14));
      const kickFreq = 48 + 95 * Math.exp(-beatFrac * 22);
      kick = Math.sin(2 * Math.PI * kickFreq * (beatFrac * beatDuration)) * kickEnv * (isDropIntro ? 0.25 : 0.62);
    } else {
      // Heartbeat pulse during "3 seconds before..." buildup
      const pulseEnv = Math.exp(-beatFrac * 18);
      kick = Math.sin(2 * Math.PI * 62 * (beatFrac * beatDuration)) * pulseEnv * 0.35;
    }

    // Crisp off-beat hi-hat
    const hatFrac = (beatPos + 0.5) - Math.floor(beatPos + 0.5);
    const hatEnv = Math.exp(-hatFrac * 42);
    const hat =
      track.id === 'chill-96bpm'
        ? pseudoNoise(i) * hatEnv * 0.08
        : pseudoNoise(i) * hatEnv * (isBuildup ? 0.04 : 0.16);

    // Sidechained sub-bass & warm chord pad
    const sidechain = isBuildup ? 1 : Math.min(1, 0.28 + beatFrac * 1.4);
    const bassFreq = root * 0.5;
    const bass =
      (Math.sin(2 * Math.PI * bassFreq * t) * 0.7 +
        Math.sin(2 * Math.PI * bassFreq * 2 * t) * 0.2) *
      (isBuildup ? 0.12 : 0.34) *
      sidechain;

    // Stereo shimmer arpeggio / synth lead
    const eighthStep = Math.floor(beatPos * 2) % 4;
    const arpMult = [1, 1.5, 2, 1.25][eighthStep];
    const leadFreq = root * 2 * arpMult;
    const leadEnv = isBuildup
      ? 0.08 + (t / 2.4) * 0.14
      : track.id === 'chill-96bpm'
      ? 0.16
      : 0.22 * Math.exp(-((beatPos * 2) % 1) * 3.5);

    const padL =
      Math.sin(2 * Math.PI * leadFreq * t) * leadEnv +
      Math.sin(2 * Math.PI * (root * 3) * t + 0.4) * 0.07 * sidechain;
    const padR =
      Math.sin(2 * Math.PI * (leadFreq * 1.003) * t + 0.2) * leadEnv +
      Math.sin(2 * Math.PI * (root * 3 * 0.998) * t + 0.9) * 0.07 * sidechain;

    // Riser sweep right before drop
    let riser = 0;
    if ((track.id === 'story-120bpm' && t >= 1.6 && t < 2.4) || (track.id === 'drop-128bpm' && t >= 1.0 && t < 1.8)) {
      const progress = track.id === 'story-120bpm' ? (t - 1.6) / 0.8 : (t - 1.0) / 0.8;
      riser = Math.sin(2 * Math.PI * (220 + progress * 900) * t) * progress * 0.15;
    }

    // Clap on beats 2 and 4
    let clap = 0;
    if (!isBuildup && (beatInBar === 1 || beatInBar === 3)) {
      clap = pseudoNoise(i * 1.7) * Math.exp(-beatFrac * 24) * 0.2;
    }

    const fadeOut = t > track.durationSec - 1.5 ? Math.max(0, (track.durationSec - t) / 1.5) : 1;
    const sampleL = (kick + hat + bass + padL + riser + clap) * 0.72 * fadeOut;
    const sampleR = (kick + hat + bass + padR + riser + clap) * 0.72 * fadeOut;

    left[i] = Math.tanh(sampleL);
    right[i] = Math.tanh(sampleR);
  }

  return { left, right };
}

export function ensureAudioAssets(audioDir) {
  fs.mkdirSync(audioDir, { recursive: true });
  for (const track of AUDIO_TRACKS) {
    const targetPath = path.join(audioDir, track.filename);
    if (!fs.existsSync(targetPath)) {
      const { left, right } = synthesizeTrack(track);
      writeStereoWav(targetPath, left, right);
    }
  }
}
